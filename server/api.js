import { MENU } from '../src/menu.js';
import { createOrder, recentOrders } from './db.js';

const MENU_BY_ID = new Map(MENU.map((m) => [m.id, m]));
const MAX_QTY_PER_ITEM = 50;
const MAX_BODY = 16 * 1024;

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('bad json'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

// 주문 내용을 검사하고, 가격은 서버 메뉴 기준으로 다시 매긴다
function validateItems(body) {
  if (!body || !Array.isArray(body.items) || body.items.length === 0) {
    return { error: '주문할 음료가 없습니다. 음료를 하나 이상 담아 주세요.' };
  }
  const merged = new Map();
  for (const raw of body.items) {
    const item = MENU_BY_ID.get(raw?.id);
    const qty = Number(raw?.quantity);
    if (!item) return { error: '메뉴에 없는 음료가 들어 있습니다.' };
    if (!Number.isInteger(qty) || qty < 1) return { error: '수량은 1잔 이상이어야 합니다.' };
    merged.set(item.id, (merged.get(item.id) ?? 0) + qty);
  }
  const lines = [];
  for (const [id, quantity] of merged) {
    if (quantity > MAX_QTY_PER_ITEM) {
      return { error: `한 음료는 한 번에 ${MAX_QTY_PER_ITEM}잔까지 주문할 수 있습니다.` };
    }
    const m = MENU_BY_ID.get(id);
    lines.push({ id, name: m.name, unitPrice: m.price, quantity });
  }
  return { lines };
}

function dbError(res, err) {
  console.error('[api] database error:', err.code || '', err.message);
  send(res, 503, {
    error: '주문 저장소에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  });
}

// /api 요청을 처리했으면 true
export async function handleApi(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return false;

  if (url.pathname === '/api/orders') {
    if (req.method === 'POST') {
      let body;
      try {
        body = await readJson(req);
      } catch (err) {
        send(res, err.status || 400, { error: '주문 내용을 읽지 못했습니다.' });
        return true;
      }
      const { lines, error } = validateItems(body);
      if (error) {
        send(res, 400, { error });
        return true;
      }
      try {
        const order = await createOrder(lines);
        send(res, 201, { order });
      } catch (err) {
        dbError(res, err);
      }
      return true;
    }

    if (req.method === 'GET') {
      const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit'), 10) || 10, 1), 50);
      try {
        const orders = await recentOrders(limit);
        send(res, 200, { orders });
      } catch (err) {
        dbError(res, err);
      }
      return true;
    }

    res.setHeader('Allow', 'GET, POST');
    send(res, 405, { error: '지원하지 않는 요청입니다.' });
    return true;
  }

  send(res, 404, { error: '없는 주소입니다.' });
  return true;
}

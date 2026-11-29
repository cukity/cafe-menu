// 화면과 주문 API를 한 주소에서 함께 제공하는 서버.
// 개발: Vite를 미들웨어로 붙여 화면을 바로 고쳐 볼 수 있다.
// 운영(NODE_ENV=production): `vite build`로 만든 dist 폴더를 내보낸다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile?.();
} catch {
  // .env 파일이 없으면 환경 변수만 쓴다
}

const { handleApi } = await import('./server/api.js');

const root = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || (isProd ? 3000 : 5173);
const host = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res) {
  const dist = path.join(root, 'dist');
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let file = path.normalize(path.join(dist, pathname));
  if (!file.startsWith(dist)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(dist, 'index.html');
  }
  if (!fs.existsSync(file)) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('화면 파일이 없습니다. 먼저 npm run build를 실행하세요.');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': file.includes(`${path.sep}assets${path.sep}`)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer();
let vite = null;

if (!isProd) {
  const { createServer } = await import('vite');
  vite = await createServer({
    root,
    appType: 'spa',
    server: { middlewareMode: true, hmr: { server } },
  });
}

server.on('request', async (req, res) => {
  try {
    if (await handleApi(req, res)) return;
  } catch (err) {
    console.error('[server]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '서버에서 문제가 생겼습니다.' }));
    }
    return;
  }
  if (vite) {
    vite.middlewares(req, res, () => {
      res.writeHead(404).end();
    });
  } else {
    serveStatic(req, res);
  }
});

server.listen(port, host, () => {
  console.log(`오늘의 커피: http://localhost:${port} (${isProd ? 'production' : 'development'})`);
});

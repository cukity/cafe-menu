import mysql from 'mysql2/promise';

// 접속 정보: DATABASE_URL(또는 MYSQL_URL) 하나로 주거나, MYSQL_* / DB_* 값으로 나눠 준다.
function connectionConfig() {
  const url = process.env.DATABASE_URL || process.env.MYSQL_URL;
  const base = {
    waitForConnections: true,
    connectionLimit: 10,
    timezone: 'Z',
    charset: 'utf8mb4',
  };
  if (url) return { url, database: null, base };

  const env = (a, b, fallback) => process.env[a] ?? process.env[b] ?? fallback;
  return {
    url: null,
    database: env('MYSQL_DATABASE', 'DB_NAME', 'today_coffee'),
    base: {
      ...base,
      host: env('MYSQL_HOST', 'DB_HOST', '127.0.0.1'),
      port: Number(env('MYSQL_PORT', 'DB_PORT', 3306)),
      user: env('MYSQL_USER', 'DB_USER', 'root'),
      password: env('MYSQL_PASSWORD', 'DB_PASSWORD', ''),
    },
  };
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS orders (
     id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
     total_price INT UNSIGNED NOT NULL,
     item_count INT UNSIGNED NOT NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     INDEX idx_orders_created (created_at)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS order_items (
     id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
     order_id INT UNSIGNED NOT NULL,
     menu_id VARCHAR(40) NOT NULL,
     name VARCHAR(100) NOT NULL,
     unit_price INT UNSIGNED NOT NULL,
     quantity INT UNSIGNED NOT NULL,
     CONSTRAINT fk_order_items_order FOREIGN KEY (order_id)
       REFERENCES orders(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

let poolPromise = null;

async function init() {
  const { url, database, base } = connectionConfig();
  let pool;
  if (url) {
    pool = mysql.createPool({ uri: url, ...base });
  } else {
    // 데이터베이스가 없으면 만들어 둔다(권한이 없으면 이미 있다고 보고 넘어감)
    try {
      const conn = await mysql.createConnection(base);
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, '')}\` CHARACTER SET utf8mb4`
      );
      await conn.end();
    } catch (err) {
      if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND' || err.code === 'ETIMEDOUT') {
        throw err;
      }
    }
    pool = mysql.createPool({ ...base, database });
  }
  for (const sql of SCHEMA) await pool.query(sql);
  return pool;
}

export function getPool() {
  if (!poolPromise) {
    poolPromise = init().catch((err) => {
      poolPromise = null; // 다음 요청에서 다시 시도
      throw err;
    });
  }
  return poolPromise;
}

export async function createOrder(lines) {
  const pool = await getPool();
  const total = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO orders (total_price, item_count) VALUES (?, ?)',
      [total, count]
    );
    const orderId = result.insertId;
    await conn.query(
      'INSERT INTO order_items (order_id, menu_id, name, unit_price, quantity) VALUES ?',
      [lines.map((l) => [orderId, l.id, l.name, l.unitPrice, l.quantity])]
    );
    await conn.commit();
    const [[row]] = await conn.query('SELECT created_at FROM orders WHERE id = ?', [orderId]);
    return {
      id: orderId,
      total,
      count,
      createdAt: new Date(row.created_at).toISOString(),
      items: lines.map((l) => ({
        id: l.id,
        name: l.name,
        unitPrice: l.unitPrice,
        quantity: l.quantity,
      })),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function recentOrders(limit) {
  const pool = await getPool();
  const [orders] = await pool.query(
    'SELECT id, total_price, item_count, created_at FROM orders ORDER BY id DESC LIMIT ?',
    [limit]
  );
  if (orders.length === 0) return [];

  const ids = orders.map((o) => o.id);
  const [items] = await pool.query(
    'SELECT order_id, menu_id, name, unit_price, quantity FROM order_items WHERE order_id IN (?) ORDER BY id',
    [ids]
  );
  const byOrder = new Map(ids.map((id) => [id, []]));
  for (const it of items) {
    byOrder.get(it.order_id)?.push({
      id: it.menu_id,
      name: it.name,
      unitPrice: it.unit_price,
      quantity: it.quantity,
    });
  }
  return orders.map((o) => ({
    id: o.id,
    total: o.total_price,
    count: o.item_count,
    createdAt: new Date(o.created_at).toISOString(),
    items: byOrder.get(o.id),
  }));
}

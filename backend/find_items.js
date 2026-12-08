
const mysql = require('mysql2/promise');
require('dotenv').config();

async function check() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mrp_db'
  });

  const [rows] = await connection.execute('SELECT id, itemName FROM items WHERE itemName LIKE \'%button%\' OR itemName LIKE \'%Capacitor%\'');
  console.log(rows);
  await connection.end();
}
check().catch(console.error);


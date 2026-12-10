const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mrp_db',
  });

  const [rows] = await connection.execute('DESCRIBE vendors');
  console.log(JSON.stringify(rows, null, 2));
  await connection.end();
}

run().catch(console.error);

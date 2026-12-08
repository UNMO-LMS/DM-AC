/**
 * Run machines.category migration (030_add_machines_category.sql) on local DB.
 * Usage: node scripts/run-machines-category-migration.js
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env.local') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function run() {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASS || '',
      database: process.env.DB_NAME || 'mrp_db',
    });
    const db = process.env.DB_NAME || 'mrp_db';
    console.log('Connected to database:', db);

    const sqlPath = path.join(__dirname, '../database/migrations/030_add_machines_category.sql');
    if (!fs.existsSync(sqlPath)) {
      throw new Error('SQL file not found: ' + sqlPath);
    }
    let sql = fs.readFileSync(sqlPath, 'utf8');
    sql = sql.replace(/--[^\r\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    sql = sql.split('\n').map((l) => l.trim()).filter(Boolean).join('\n').trim();
    if (!sql.endsWith(';')) sql += ';';

    await connection.query(sql);
    console.log('Migration 030_add_machines_category.sql executed successfully.');
  } catch (err) {
    if (err.message && err.message.includes('Duplicate column')) {
      console.log('Column machines.category already exists; migration skipped.');
      process.exit(0);
      return;
    }
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

run();

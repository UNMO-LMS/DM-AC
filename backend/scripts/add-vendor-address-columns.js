/**
 * Add shippingAddress and billingAddress columns to vendors table.
 * Fixes: Unknown column 'vendor.shippingAddress' in 'field list'
 *
 * Usage: node scripts/add-vendor-address-columns.js
 * Or: npm run db:add-vendor-address
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

async function runMigration() {
  let connection;

  try {
    console.log('Adding vendor address columns (shippingAddress, billingAddress)...\n');

    connection = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASS || '',
      database: process.env.DB_NAME || 'mrp_db',
    });

    const dbName = process.env.DB_NAME || 'mrp_db';
    console.log('Connected to database:', dbName);

    // Check which columns already exist
    const [columns] = await connection.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'vendors' 
       AND COLUMN_NAME IN ('shippingAddress', 'billingAddress')`,
      [dbName]
    );
    const existing = columns.map((r) => r.COLUMN_NAME);

    if (existing.includes('shippingAddress') && existing.includes('billingAddress')) {
      console.log('Both columns already exist. Nothing to do.');
      return;
    }

    if (!existing.includes('shippingAddress')) {
      await connection.query(`ALTER TABLE vendors ADD COLUMN shippingAddress text NULL`);
      console.log('Added column: shippingAddress');
    }
    if (!existing.includes('billingAddress')) {
      await connection.query(`ALTER TABLE vendors ADD COLUMN billingAddress text NULL`);
      console.log('Added column: billingAddress');
    }

    console.log('\nDone. Purchase orders and vendors should load correctly now.');
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

runMigration();

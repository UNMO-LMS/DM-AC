const mysql = require('mysql2/promise');
require('dotenv').config();

async function checkMigrations() {
    let connection;

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            port: Number(process.env.DB_PORT) || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASS || '',
            database: process.env.DB_NAME || 'mrp_db',
        });

        console.log('📋 Checking migration status...\n');

        // Check migration 008
        try {
            const [cols008] = await connection.query(
                "SHOW COLUMNS FROM quotation_items LIKE 'item_id'"
            );
            console.log(`Migration 008: ${cols008.length > 0 ? '✅ APPLIED' : '❌ NOT APPLIED'} (quotation_items.item_id)`);
        } catch (err) {
            console.log(`Migration 008: ❌ NOT APPLIED (Error: ${err.message})`);
        }

        // Check migration 009
        try {
            const [tables009] = await connection.query(
                "SHOW TABLES LIKE 'goods_receipts'"
            );
            console.log(`Migration 009: ${tables009.length > 0 ? '✅ APPLIED' : '❌ NOT APPLIED'} (goods_receipts table)`);
        } catch (err) {
            console.log(`Migration 009: ❌ NOT APPLIED (Error: ${err.message})`);
        }

        // Check migration 010
        try {
            const [cols010] = await connection.query(
                "SHOW COLUMNS FROM items LIKE 'item_category'"
            );
            console.log(`Migration 010: ${cols010.length > 0 ? '✅ APPLIED' : '❌ NOT APPLIED'} (items.item_category)`);
        } catch (err) {
            console.log(`Migration 010: ❌ NOT APPLIED (Error: ${err.message})`);
        }

        console.log('\n');

    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

checkMigrations();

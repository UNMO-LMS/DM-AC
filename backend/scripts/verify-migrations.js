const mysql = require('mysql2/promise');
require('dotenv').config();

async function verifyMigrations() {
    let connection;

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            port: Number(process.env.DB_PORT) || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASS || '',
            database: process.env.DB_NAME || 'mrp_db',
        });

        console.log('✅ Verifying migration results...\n');

        // Verify goods_receipts table
        const [grTables] = await connection.query("SHOW TABLES LIKE 'goods_receipts'");
        console.log(`goods_receipts table: ${grTables.length > 0 ? '✅ EXISTS' : '❌ MISSING'}`);

        if (grTables.length > 0) {
            const [grColumns] = await connection.query("DESCRIBE goods_receipts");
            console.log(`  Columns: ${grColumns.map(c => c.Field).join(', ')}`);
        }

        // Verify goods_receipt_items table
        const [griTables] = await connection.query("SHOW TABLES LIKE 'goods_receipt_items'");
        console.log(`\ngoods_receipt_items table: ${griTables.length > 0 ? '✅ EXISTS' : '❌ MISSING'}`);

        if (griTables.length > 0) {
            const [griColumns] = await connection.query("DESCRIBE goods_receipt_items");
            console.log(`  Columns: ${griColumns.map(c => c.Field).join(', ')}`);
        }

        // Verify items table new columns
        console.log('\nitems table new columns:');
        const newItemColumns = ['item_category', 'material_grade_spec', 'shelf_life_days',
            'hazardous_flag', 'storage_temperature', 'material_notes', 'supplier_notes'];

        for (const col of newItemColumns) {
            const [result] = await connection.query(`SHOW COLUMNS FROM items LIKE '${col}'`);
            console.log(`  ${col}: ${result.length > 0 ? '✅' : '❌'}`);
        }

        // Verify bom table new columns
        console.log('\nbom table new columns:');
        const newBomColumns = ['raw_shelf_life_days', 'raw_hazardous_flag',
            'raw_storage_temperature', 'raw_material_grade_spec', 'raw_material_notes'];

        for (const col of newBomColumns) {
            const [result] = await connection.query(`SHOW COLUMNS FROM bom LIKE '${col}'`);
            console.log(`  ${col}: ${result.length > 0 ? '✅' : '❌'}`);
        }

        console.log('\n✅ All migration verifications complete!\n');

    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

verifyMigrations();

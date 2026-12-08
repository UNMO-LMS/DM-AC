const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runMigration(migrationFile) {
    let connection;

    try {
        console.log(`\n🚀 Running migration: ${migrationFile}\n`);

        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            port: Number(process.env.DB_PORT) || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASS || '',
            database: process.env.DB_NAME || 'mrp_db',
            multipleStatements: true,
        });

        console.log('✅ Connected to database:', process.env.DB_NAME || 'mrp_db');

        // Smart path handling - check if user provided full path or just filename
        let sqlFile;
        if (migrationFile.includes('database/migrations') || migrationFile.includes('database\\migrations')) {
            // User provided full path from project root
            sqlFile = path.join(__dirname, '..', migrationFile);
        } else {
            // User provided just the filename
            sqlFile = path.join(__dirname, '../database/migrations', migrationFile);
        }

        if (!fs.existsSync(sqlFile)) {
            throw new Error(`SQL file not found: ${sqlFile}`);
        }

        const sql = fs.readFileSync(sqlFile, 'utf8');
        console.log('📄 SQL file loaded');
        console.log(`   SQL length: ${sql.length} characters\n`);

        console.log('🔄 Executing migration...\n');

        try {
            await connection.query(sql);
            console.log('✅ Migration executed successfully!\n');
            return true;
        } catch (err) {
            if (err.message && (
                err.message.includes('already exists') ||
                err.message.includes('Duplicate column')
            )) {
                console.log('⚠️  Migration already applied (table/column exists)\n');
                return true;
            } else {
                console.error('❌ SQL Execution Error:');
                console.error('   Message:', err.message);
                console.error('   Code:', err.code);
                throw err;
            }
        }

    } catch (error) {
        console.error('\n❌ Migration failed!');
        console.error('Error:', error.message);
        throw error;
    } finally {
        if (connection) {
            await connection.end();
            console.log('✅ Database connection closed\n');
        }
    }
}

async function runAllMigrations() {
    const migrations = process.argv.slice(2);

    if (migrations.length === 0) {
        console.log('Usage: node run-migration.js <migration-file-1> [migration-file-2] ...');
        process.exit(1);
    }

    console.log('📋 Running migrations...');
    console.log('Migrations to run:', migrations.join(', '));

    for (const migration of migrations) {
        try {
            await runMigration(migration);
        } catch (err) {
            console.error(`\n❌ Failed to run migration ${migration}`);
            process.exit(1);
        }
    }

    console.log('\n✅ All migrations completed successfully!\n');
}

runAllMigrations();

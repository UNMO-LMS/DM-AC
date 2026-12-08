/**
 * Quality Control Tables Migration Runner
 * 
 * This script runs the SQL migration to create Quality Control tables.
 * Usage: node scripts/run-quality-migration.js
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runMigration() {
  let connection;

  try {
    console.log('🚀 Starting Quality Control Migration...\n');

    // Create connection
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASS || '',
      database: process.env.DB_NAME || 'mrp_db',
      multipleStatements: true,
    });

    console.log('✅ Connected to database:', process.env.DB_NAME || 'mrp_db');

    // Read SQL file
    const sqlFile = path.join(__dirname, '../database/migrations/001_create_quality_control_tables.sql');

    if (!fs.existsSync(sqlFile)) {
      throw new Error(`SQL file not found: ${sqlFile}`);
    }

    let sql = fs.readFileSync(sqlFile, 'utf8');
    console.log('📄 SQL file loaded\n');
    
    // Remove SQL comments: single-line comments (-- ...)
    sql = sql.replace(/--[^\r\n]*/g, '');
    
    // Remove multi-line comments (/* ... */)
    sql = sql.replace(/\/\*[\s\S]*?\*\//g, '');
    
    // Remove empty lines and extra whitespace
    sql = sql
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n');
    
    // Ensure each statement ends with semicolon
    if (!sql.trim().endsWith(';')) {
      sql = sql.trim() + ';';
    }

    console.log('🔄 Executing migration...\n');
    console.log(`   SQL length: ${sql.length} characters\n`);

    // Execute the entire SQL as one multi-statement query
    try {
      const [results] = await connection.query(sql);
      console.log('✅ All SQL statements executed successfully!\n');
    } catch (err) {
      // Check if it's just a "table already exists" warning
      if (err.message && (
        err.message.includes('already exists') ||
        err.message.includes('Duplicate')
      )) {
        console.log('⚠️  Some tables may already exist (continuing verification)...\n');
      } else {
        // Log detailed error
        console.error('❌ SQL Execution Error:');
        console.error('   Message:', err.message);
        console.error('   Code:', err.code);
        console.error('\n   First 500 chars of cleaned SQL:');
        console.error('   ' + sql.substring(0, 500).replace(/\n/g, '\n   '));
        throw err;
      }
    }

    console.log('✅ Migration executed successfully!\n');

    // Verify tables
    console.log('🔍 Verifying tables...\n');
    const [tables] = await connection.query(
      `SELECT TABLE_NAME 
       FROM information_schema.TABLES 
       WHERE TABLE_SCHEMA = ? 
         AND TABLE_NAME LIKE 'quality_%'
       ORDER BY TABLE_NAME`,
      [process.env.DB_NAME || 'mrp_db']
    );

    const expectedTables = [
      'quality_inspections',
      'quality_inspection_checklist',
      'quality_inspection_tests',
      'quality_non_conformances',
    ];

    console.log('📊 Created Tables:');
    tables.forEach((table) => {
      const exists = expectedTables.includes(table.TABLE_NAME);
      console.log(`   ${exists ? '✅' : '⚠️ '} ${table.TABLE_NAME}`);
    });

    // Check for missing tables
    const createdTableNames = tables.map((t) => t.TABLE_NAME);
    const missingTables = expectedTables.filter((t) => !createdTableNames.includes(t));

    if (missingTables.length > 0) {
      console.log('\n⚠️  Missing Tables:');
      missingTables.forEach((table) => {
        console.log(`   ❌ ${table}`);
      });
    }

    // Check table row counts
    console.log('\n📈 Table Statistics:');
    for (const table of expectedTables) {
      try {
        const [rows] = await connection.query(`SELECT COUNT(*) as count FROM ??`, [table]);
        console.log(`   ${table}: ${rows[0].count} rows`);
      } catch (err) {
        console.log(`   ${table}: ❌ Error - ${err.message}`);
      }
    }

    console.log('\n✅ Migration verification complete!');
    console.log('\n📝 Next Steps:');
    console.log('   1. Test creating an inspection via the UI');
    console.log('   2. Verify all functionality works');
    console.log('   3. Check application logs for any errors\n');
  } catch (error) {
    console.error('\n❌ Migration failed!');
    console.error('Error:', error.message);
    console.error('\nStack trace:');
    console.error(error.stack);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('✅ Database connection closed\n');
    }
  }
}

// Run migration
runMigration().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});


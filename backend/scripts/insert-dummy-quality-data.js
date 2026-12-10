const mysql = require("mysql2/promise");
const fs = require("fs").promises;
const path = require("path");
require("dotenv").config();

async function insertDummyData() {
  let connection;

  try {
    console.log("🚀 Starting Dummy Quality Inspection Data Insertion...\n");

    // Connect to database
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "mrp_db",
      multipleStatements: true,
    });

    console.log(`✅ Connected to database: ${process.env.DB_NAME || "mrp_db"}`);

    // Read SQL file
    const sqlFilePath = path.join(__dirname, "..", "database", "migrations", "004_insert_dummy_quality_inspections.sql");
    const sqlContent = await fs.readFile(sqlFilePath, "utf8");
    console.log("📄 SQL file loaded\n");

    // Remove comments and clean up
    const cleanedSQL = sqlContent
      .split("\n")
      .filter((line) => !line.trim().startsWith("--") || line.trim().startsWith("-- Insert") || line.trim().startsWith("-- Display"))
      .join("\n");

    // Execute SQL
    console.log("🔄 Executing dummy data insertion...\n");
    await connection.query(cleanedSQL);

    console.log("✅ Dummy data insertion executed successfully!\n");

    // Verify insertion
    console.log("🔍 Verifying inserted data...\n");

    const [inspections] = await connection.query(
      "SELECT COUNT(*) as count, status FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%' GROUP BY status"
    );

    const [total] = await connection.query(
      "SELECT COUNT(*) as total FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%'"
    );

    console.log("📊 Inspection Summary:");
    console.log(`   Total Inspections: ${total[0].total}`);
    inspections.forEach((row) => {
      console.log(`   ${row.status}: ${row.count}`);
    });

    const [ncrCount] = await connection.query(
      "SELECT COUNT(*) as count FROM quality_non_conformances WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%')"
    );

    const [testCount] = await connection.query(
      "SELECT COUNT(*) as count FROM quality_inspection_tests WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%')"
    );

    const [checklistCount] = await connection.query(
      "SELECT COUNT(*) as count FROM quality_inspection_checklist WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%')"
    );

    console.log(`\n📈 Related Records:`);
    console.log(`   Non-Conformance Records: ${ncrCount[0].count}`);
    console.log(`   Test Results: ${testCount[0].count}`);
    console.log(`   Checklist Items: ${checklistCount[0].count}`);

    console.log("\n✅ Dummy data insertion verification complete!\n");
  } catch (err) {
    console.error("❌ Error inserting dummy data:", err.message);
    if (err.sql) {
      console.error("SQL Error:", err.sql);
    }
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log("✅ Database connection closed\n");
    }
  }
}

insertDummyData();



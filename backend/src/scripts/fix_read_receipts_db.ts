
import { AppDataSource } from "../config/data-source";

async function fixDatabase() {
    try {
        if (!AppDataSource.isInitialized) {
            await AppDataSource.initialize();
        }

        console.log("Checking internal_note_reads table...");

        // Create table if not exists
        await AppDataSource.query(`
      CREATE TABLE IF NOT EXISTS internal_note_reads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        note_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        read_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        note_type TEXT DEFAULT 'quotation'
      )
    `);

        // Check if note_type column exists
        const columns = await AppDataSource.query("PRAGMA table_info(internal_note_reads)");
        const hasNoteType = columns.some(col => col.name === 'note_type');

        if (!hasNoteType) {
            console.log("Adding note_type column to internal_note_reads...");
            await AppDataSource.query("ALTER TABLE internal_note_reads ADD COLUMN note_type TEXT DEFAULT 'quotation'");
        }

        console.log("Database fix completed successfully.");
        process.exit(0);
    } catch (err) {
        console.error("Error fixing database:", err);
        process.exit(1);
    }
}

fixDatabase();

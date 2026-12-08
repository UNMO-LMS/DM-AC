
import { AppDataSource } from "../config/data-source";

async function fixDb() {
    try {
        if (!AppDataSource.isInitialized) {
            await AppDataSource.initialize();
        }

        console.log("Adding note_type column to internal_note_reads...");

        // Check if column exists first to avoid error
        const [columns]: any[] = await AppDataSource.query("SHOW COLUMNS FROM internal_note_reads LIKE 'note_type'");

        if (!columns || columns.length === 0) {
            await AppDataSource.query("ALTER TABLE internal_note_reads ADD COLUMN note_type VARCHAR(50) DEFAULT 'quotation'");
            console.log("Column note_type added.");
        } else {
            console.log("Column note_type already exists.");
        }

        // Also let's check if we need to add any other columns or indexes
        // The current table has: id, note_id, user_id, read_at, created_at

        process.exit(0);
    } catch (err) {
        console.error("Error fixing database:", err);
        process.exit(1);
    }
}

fixDb();

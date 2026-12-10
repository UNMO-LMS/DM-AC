
import { AppDataSource } from "../config/data-source";

async function finalDbFix() {
    try {
        if (!AppDataSource.isInitialized) {
            await AppDataSource.initialize();
        }

        console.log("--- Starting Final Database Fix for Read Receipts ---");

        // 0. Check if table exists, create if missing
        const tables: any[] = await AppDataSource.query("SHOW TABLES LIKE 'internal_note_reads'");
        if (tables.length === 0) {
            console.log("Table internal_note_reads does not exist. Creating it...");
            await AppDataSource.query(`
                CREATE TABLE internal_note_reads (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    note_id INT NOT NULL,
                    user_id INT NOT NULL,
                    read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    note_type VARCHAR(50) DEFAULT 'quotation',
                    UNIQUE INDEX IDX_internal_note_reads_composite_unique (note_id, user_id, note_type)
                )
            `);
            console.log("Table created successfully.");
            console.log("--- Database Fix Completed ---");
            process.exit(0);
        }

        // 1. Add note_type if missing
        const [columns]: any[] = await AppDataSource.query("SHOW COLUMNS FROM internal_note_reads LIKE 'note_type'");
        if (!columns || columns.length === 0) {
            console.log("Adding note_type column...");
            await AppDataSource.query("ALTER TABLE internal_note_reads ADD COLUMN note_type VARCHAR(50) DEFAULT 'quotation'");
        } else {
            console.log("note_type column already exists.");
        }

        // 2. Fix constraints
        const indexes: any[] = await AppDataSource.query("SHOW INDEX FROM internal_note_reads");
        const uniqueIndex = indexes.find(idx => idx.Key_name === 'IDX_internal_note_reads_note_user_unique');

        if (uniqueIndex) {
            console.log("Dropping old unique index...");
            await AppDataSource.query("ALTER TABLE internal_note_reads DROP INDEX IDX_internal_note_reads_note_user_unique");
        }

        // Check if new index already exists
        const newUniqueIndex = indexes.find(idx => idx.Key_name === 'IDX_internal_note_reads_composite_unique');
        if (!newUniqueIndex) {
            console.log("Creating new composite unique index (note_id, user_id, note_type)...");
            await AppDataSource.query("ALTER TABLE internal_note_reads ADD UNIQUE INDEX IDX_internal_note_reads_composite_unique (note_id, user_id, note_type)");
        } else {
            console.log("Composite unique index already exists.");
        }

        console.log("--- Database Fix Completed ---");
        process.exit(0);
    } catch (err) {
        console.error("Error during database fix:", err);
        process.exit(1);
    }
}

finalDbFix();

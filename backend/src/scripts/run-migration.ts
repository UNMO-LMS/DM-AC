import { AppDataSource } from '../config/data-source';

async function run() {
  await AppDataSource.initialize();
  await AppDataSource.query('ALTER TABLE users ADD COLUMN deleted_at DATETIME NULL, ADD COLUMN deletion_requested_at DATETIME NULL, ADD COLUMN deletion_requested_by INT NULL');
  console.log('Columns added successfully');
  process.exit(0);
}

run().catch(console.error);

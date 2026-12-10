const mysql2 = require('mysql2/promise');

async function main() {
    const conn = await mysql2.createConnection({
        host: 'localhost',
        user: 'root',
        password: '',
        database: 'mrp_db',
    });

    const [rows] = await conn.query(
        `SELECT name, code, machine_type, category, status, capacity_per_hour, setup_time_minutes, description, location, is_active
     FROM machines WHERE category IN ('process','subcontractor') ORDER BY category, id`
    );

    await conn.end();

    if (!rows.length) {
        console.log('No process/subcontractor machines found in local DB.');
        return;
    }

    console.log(`Found ${rows.length} process/subcontractor machines:\n`);

    // Print SQL INSERT statements for live DB
    const inserts = rows.map(r => {
        const name = r.name?.replace(/'/g, "\\'") || '';
        const code = r.code?.replace(/'/g, "\\'") || '';
        const machineType = r.machine_type ? `'${r.machine_type.replace(/'/g, "\\'")}'` : 'NULL';
        const category = r.category || 'process';
        const status = r.status || 'active';
        const capacity = r.capacity_per_hour != null ? r.capacity_per_hour : 'NULL';
        const setup = r.setup_time_minutes ?? 0;
        const desc = r.description ? `'${r.description.replace(/'/g, "\\'")}'` : 'NULL';
        const location = r.location ? `'${r.location.replace(/'/g, "\\'")}'` : 'NULL';
        const isActive = r.is_active ? 1 : 0;
        return `INSERT INTO machines (name, code, machine_type, category, status, capacity_per_hour, setup_time_minutes, description, location, is_active) VALUES ('${name}', '${code}', ${machineType}, '${category}', '${status}', ${capacity}, ${setup}, ${desc}, ${location}, ${isActive});`;
    });

    console.log('=== RUN THESE ON LIVE SERVER ===\n');
    inserts.forEach(sql => console.log(sql));
}

main().catch(console.error);

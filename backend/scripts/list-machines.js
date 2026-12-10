const mysql2 = require('mysql2/promise');
mysql2.createConnection({ host: 'localhost', user: 'root', password: '', database: 'mrp_db' })
    .then(c => c.query('SELECT id, name, code, machine_type, category, status FROM machines ORDER BY category, name').then(([r]) => {
        console.log(JSON.stringify(r, null, 2));
        c.end();
    }))
    .catch(console.error);

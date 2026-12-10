const path = require("path");

module.exports = {
    apps: [
        {
            name: "mrp-system",
            // The "start" script lives in backend/package.json (node -r dotenv/config dist/server.js),
            // so PM2 must run npm from the backend workspace, not the repo root.
            script: "npm",
            args: "start",
            cwd: path.join(__dirname, "backend"),
            env: {
                NODE_ENV: "production",
            },
            env_production: {
                NODE_ENV: "production",
            },
            watch: false,
            max_restarts: 5,
            min_uptime: 5000,
            time: true,
        },
    ],
};

const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");

function loadEnv() {
  const candidates = [".env.local", ".env"];
  for (const file of candidates) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      dotenv.config({ path: fullPath });
      return;
    }
  }
  dotenv.config();
}

function slugToCode(name) {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function inferMachineType(name) {
  const lower = name.toLowerCase();
  if (lower.includes("edm machine")) return "EDM Machine";
  if (lower.includes("sliding head")) return "Sliding Head";
  if (lower.includes("milling")) return "Milling";
  return null;
}

async function main() {
  loadEnv();

  const dbHost = process.env.DB_HOST || "localhost";
  const dbPort = Number(process.env.DB_PORT) || 3306;
  const dbUser = process.env.DB_USER || "root";
  const dbPass = process.env.DB_PASS || "";
  const dbName = process.env.DB_NAME || "mrp_db";

  const desiredMachines = [
    {
      name: "AZ-400A EDM Machine",
      specifications: [
        {
          title: "Specifications",
          blocks: [
            {
              type: "table",
              rows: [
                { label: "Max. Work Piece Size L x W x H (mm)", value: "800 x 600 x 265" },
                { label: "Maximum height of cutting workpiece", value: "270" },
                { label: "Max. Work Piece Weight (kg)", value: "400" },
                { label: "X x Y stroke (mm)", value: "400 x 300" },
                { label: "U x V Stroke (mm)", value: "160 x 160" },
                { label: "Z Stroke (mm)", value: "270" },
                { label: "Max. Cutting Taper (mm)", value: "±32˚ / H100mm" },
                { label: "Max. Wire Spool Weight (kg)", value: "16" },
                { label: "Foot Print W x D x H (mm)", value: "2250 x 2600 x 2280" },
                { label: "Water System Capacity (L)", value: "730" },
                { label: "Machine Weight (kg)", value: "3500" },
              ],
            },
          ],
        },
        {
          title: "Controller Specifications",
          blocks: [
            {
              type: "table",
              rows: [
                { label: "Controller System", value: "Windows" },
                { label: "Control Device", value: "64 - bit Industrial PC" },
                { label: "Storage Device", value: "≥ 30GB SSD" },
                { label: "Screen Display", value: "21.5\" Color TFT Touch Screen" },
                { label: "Data Input", value: "Keyboard, Mouse, USB, Ethernet, FTP" },
                { label: "Servo control method", value: "Full closed loop (Linear scale)" },
                { label: "No. of Control Axes", value: "5 Axes/ 6 Axes (Opt.W Axis)" },
                { label: "Simultaneous Axes", value: "4 Axes/ 5 Axes (Opt.W Axis)" },
                { label: "Min. Command Unit", value: "0.0001mm/ 0.00001 inch" },
                { label: "Max. Command Range", value: "±9999.9999mm" },
                { label: "Command Type", value: "mm/ inch" },
                { label: "Cutting data Memory", value: "99999 Sets" },
                { label: "Power type", value: "MOSFET Non-electrolysis power" },
                { label: "Ignition Power Supply", value: "32 Steps, 53V ~ 138V" },
                { label: "On time", value: "24 Steps" },
                { label: "Off time", value: "43 Steps" },
                { label: "Discharge Mode", value: "Rough Cut/ Skim Cut/ S Power/ MST Power available for AP/AZ series only" },
              ],
            },
          ],
        },
        {
          title: "Controller Functions",
          blocks: [
            {
              type: "table",
              columns: 4,
              boldColumns: [false, false, false, false],
              rows: [
                { cells: ["Backlash compensation", "Pitch compensation", "Program management", "Program edit\nProgram simulation"] },
                { cells: ["Anti- collision", "Cutting path display", "Linear/Circular interpolation", "Auto corner"] },
                { cells: ["N code move", "Sub program", "Multi-blocks skip", "Corner control function"] },
                { cells: ["MDI function", "Taper setting", "4 axes cutting", "M01 stop"] },
                { cells: ["Single block", "Mirror", "program rotation", "Axis exchange"] },
                { cells: ["Short back", "Constant feed/ Servo feed", "2nd software limit", "Axis Rotation"] },
                { cells: ["Auto alignment (edge, center)", "Dry run", "Single block stop", "Reference point setting"] },
                { cells: ["Reference point return", "Retrace to start point/ Start point return", "Auto Power recovery (Option)", "Diagnosis"] },
                { cells: ["Cutting log", "Maintenance dashboard", "Auto compensation for wire consumption", "Lead-in/ Lead-Out Control"] },
              ],
            },
          ],
        },
      ],
      characteristics: [],
    },
    {
      name: "GA-43SAL EDM Machine",
      specifications: [
        { label: "Work Piece Size", value: "TBD" },
        { label: "X x Y Stroke", value: "TBD" },
      ],
      characteristics: [
        { label: "Machine Series", value: "GA Series" },
        { label: "Notes", value: "Specifications to be updated" },
      ],
    },
    {
      name: "ONA AD35 EDM Machine",
      specifications: [
        { label: "Work Piece Size", value: "TBD" },
        { label: "X x Y Stroke", value: "TBD" },
      ],
      characteristics: [
        { label: "Machine Series", value: "ONA AD Series" },
        { label: "Notes", value: "Specifications to be updated" },
      ],
    },
    {
      name: "XD38 Sliding Head",
      specifications: [
        { label: "Max Bar Diameter", value: "38 mm" },
        { label: "Axis Count", value: "TBD" },
      ],
      characteristics: [
        { label: "Machine Type", value: "Sliding Head" },
        { label: "Notes", value: "Specifications to be updated" },
      ],
    },
    {
      name: "XP26 Sliding Head",
      specifications: [
        { label: "Max Bar Diameter", value: "26 mm" },
        { label: "Axis Count", value: "TBD" },
      ],
      characteristics: [
        { label: "Machine Type", value: "Sliding Head" },
        { label: "Notes", value: "Specifications to be updated" },
      ],
    },
    {
      name: "Milling",
      specifications: [
        { label: "Machine Type", value: "Milling" },
      ],
      characteristics: [
        { label: "Machine Type", value: "Milling" },
        { label: "Notes", value: "Specifications to be updated" },
      ],
    },
  ].map((m) => ({
    ...m,
    code: slugToCode(m.name),
    machineType: inferMachineType(m.name),
  }));

  const connection = await mysql.createConnection({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPass,
    database: dbName,
    multipleStatements: true,
  });

  try {
    await connection.beginTransaction();

    const desiredNames = desiredMachines.map((m) => m.name);
    const [existingRows] = await connection.query(
      "SELECT id, name, code FROM machines WHERE name IN (?)",
      [desiredNames]
    );

    const existingByName = new Map(
      existingRows.map((row) => [row.name, row])
    );

    for (const machine of desiredMachines) {
      const existing = existingByName.get(machine.name);
      if (existing) {
        await connection.query(
          "UPDATE machines SET status = 'active', is_active = 1, machine_type = COALESCE(?, machine_type), category = 'machine', specifications = ?, characteristics = ? WHERE id = ?",
          [
            machine.machineType,
            JSON.stringify(machine.specifications || []),
            JSON.stringify(machine.characteristics || []),
            existing.id,
          ]
        );
        continue;
      }

      await connection.query(
        `INSERT INTO machines
          (name, code, machine_type, category, status, is_active, setup_time_minutes, specifications, characteristics)
         VALUES (?, ?, ?, 'machine', 'active', 1, 0, ?, ?)`,
        [
          machine.name,
          machine.code,
          machine.machineType,
          JSON.stringify(machine.specifications || []),
          JSON.stringify(machine.characteristics || []),
        ]
      );
    }

    const [allowedRows] = await connection.query(
      "SELECT id FROM machines WHERE name IN (?)",
      [desiredNames]
    );
    const allowedIds = allowedRows.map((row) => row.id);

    if (allowedIds.length === 0) {
      throw new Error("No machines matched the desired list. Aborting cleanup.");
    }

    const placeholders = allowedIds.map(() => "?").join(", ");
    const idParams = [...allowedIds];

    await connection.query(
      `DELETE FROM job_schedule_assignments WHERE machine_id NOT IN (${placeholders})`,
      idParams
    );
    await connection.query(
      `DELETE FROM machine_shifts WHERE machine_id NOT IN (${placeholders})`,
      idParams
    );
    await connection.query(
      `DELETE FROM machine_maintenance WHERE machine_id NOT IN (${placeholders})`,
      idParams
    );
    await connection.query(
      `DELETE FROM machines WHERE id NOT IN (${placeholders})`,
      idParams
    );

    await connection.commit();
    console.log("Machines synced successfully.");
  } catch (err) {
    await connection.rollback();
    console.error("Failed to sync machines:", err);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exitCode = 1;
});

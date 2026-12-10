# Items migration audit

Generated: 2026-10-15T10:44:10.733Z
Database: `ampracore_staging`
CSV: `/Users/prom2/Downloads/SI_Invoice_Register_clean.csv`

## Result: **PASS** _(warnings: extra SO lines — see below)_

| Check | Count |
|-------|------:|
| Register rows used | 193 |
| Register rows skipped (bad qty/price) | 6 |
| SO line field mismatches | 0 |
| SO line count mismatches | 5 |
| Catalog mismatches (CSV parts) | 0 |
| SO status not pending | 0 |
| Extra DB lines (orphans) | 6 |
| CSV SO missing in DB | 0 |
| Catalog itemName still contains REV | 0 |

### Skipped CSV rows (not applied by script)

- excel 127 SO-11053: missing qty or unit price — PLUG, JAM NUT 0.250 OD 2.500 O AL
- excel 158 SO-2012: missing qty or unit price — Tube, ballize LG 1.750in ID 0.2440/0.2447in
- excel 160 SO-11061: missing qty or unit price — Adapter Extension - 24
- excel 186 SO-11030: missing qty or unit price — 
- excel 206 SO-2012: missing qty or unit price — WEA-01373893 Rev M
- excel 207 SO-2016: missing qty or unit price — WEA-01622521 Rev B

### Line count mismatches

- SO-11031: CSV 24 lines, DB 25 lines
- SO-11041: CSV 1 lines, DB 2 lines
- SO-11065: CSV 4 lines, DB 6 lines
- SO-11072: CSV 1 lines, DB 2 lines
- SO-11048: CSV 2 lines, DB 3 lines

### Line mismatches (first 50)

_none_

### Catalog mismatches (first 30)

_none_

### SO status not pending

_none_

### Orphan lines (manual review)

- SO-11031 line 376: ACC-352-70520-02 qty 30
- SO-11041 line 377: HDS-423-30453 qty 2
- SO-11065 line 348: HEE-A110765-744 qty 4
- SO-11065 line 349: HEE-A110765-764 qty 4
- SO-11072 line 375: RUB-9701059115 qty 490
- SO-11048 line 303: SCO-KNO0013 qty 100

### itemName contains REV (global)

_none_

Ready for live after you backup and run `apply_items_from_register.js --apply`.

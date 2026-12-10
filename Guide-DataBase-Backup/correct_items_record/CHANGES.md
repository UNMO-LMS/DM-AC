# Items + sales order lines (from invoice register)

Generated: 2026-10-15T10:44:10.299Z
Mode: **applied**
Database: `ampracore_staging` on `127.0.0.1`
CSV: `/Users/prom2/Downloads/SI_Invoice_Register_clean.csv`

Rules: one **sales_order_items** row per CSV register row (order = excel_row). Line No. N/A is ignored.
Catalog: `itemName` = part code (no REV text); `revision` column = Item/Drawing Rev; `itemSubtitle` = Part Description.
SO lines: `item_title` = part code; `item_subtitle` = Part Description.
Service / blank part rows: no catalog `item_id`; title = Part Description.
Shipped date → ordered, production, ship-by, and delivery due on each line.
Sales orders touched → `status = pending` (not completed).

## Catalog item updates (84)

| itemId | itemName | itemSubtitle | revision |
|--------|----------|--------------|----------|
| WEA-02113031 | WEA-02113031 | PLUG, JAM NUT 0.250 OD 2.500 O AL | D |
| WEA-1373893 | WEA-1373893 | Tube, Ballize LG 1.750in ID 0.2440/0.244 | L |
| OEL-001504-00V0K | OEL-001504-00V0K | ROVSWITCH_0102 BODY, FITTED WITH 2x ROVS | K |
| OEL-001507-00V0D | OEL-001507-00V0D | ROVSWITCH_0105 HANDLE | D |
| OEL-001508-00V0B | OEL-001508-00V0B | ROVSWITCH_0106 SHAFT | B |
| OEL-001509-00V0B | OEL-001509-00V0B | ROVSWITCH_0107 WASHER | B |
| OEL-002264-00V0A | OEL-002264-00V0A | EMTx20_0121 PS04 BODY | A |
| OEL-002274-00V0B | OEL-002274-00V0B | EMTx20_0146 PS09 CONTACT PILLAR | B |
| OEL-002275-00V0A | OEL-002275-00V0A | EMTx20_0147 PS10 GROUND PIN MOUNT | A |
| WEA-1830829 | WEA-1830829 | WEB, LEVER F/6.125 CSI OHP | B |
| FOP-007/A | FOP-007/A | Single Mode Fibre Optic Insert Assembly | 3 |
| EHP-FOP-03/ASSY | EHP-FOP-03/ASSY | Fiber Optic Assembly |  |
| EHP-FOP-04/ASSY | EHP-FOP-04/ASSY | Fiber Optic Assembly |  |
| WEA-1620506 | WEA-1620506 | WEB, LEVER 8.500 SZI PACKER | D |
| WEA-1622521 | WEA-1622521 | Valve, poppet ASSY 4.850 ID |  |
| HEX800DP20108 | HEX800DP20108 | Slips Chain |  |
| HEX800DP20110 | HEX800DP20110 | Bolt Slips |  |
| WEA-18986 | WEA-18986 | Poppet Pin |  |
| WEA-17635 | WEA-17635 | Stem Pin (32mm) |  |
| FOP-006/A | FOP-006/A | Single Mode Fibre Optic Insert Assembly |  |
| EHP-FOP-01/A | EHP-FOP-01/A | ST FIBRE OPTIC MALE INSERT ASSEMBLY |  |
| WEA-1373942 | WEA-1373942 | Web, Lever |  |
| 1373893*OP35 | 1373893*OP35 | Tube, ballize LG 1.750in ID 0.2440/0.244 |  |
| THEX400DP20106 | THEX400DP20106 | Slips Chain |  |
| 200-69620-06 | 200-69620-06 | Platform Buffer |  |
| 200-70694-00 | 200-70694-00 | WEAR PAD END |  |
| 204-70497-00 | 204-70497-00 | Boss Flanged Bush |  |
| ACC-2169 | ACC-2169 | Runner Bearing Spindle |  |
| 204-70669-00 | 204-70669-00 | Roller Pin Boss |  |
| 2177/002 | 2177/002 | Ram Head Box Boss |  |
| WEA-14027 | WEA-14027 | PULLEY SPACER - 12.5mm |  |
| WEA-14026 | WEA-14026 | PULLEY SPACER - 7.5mm |  |
| 2170A | 2170A | RNR BEARING HOUSING |  |
| 204-70480-06 | 204-70480-06 | ROLLER PIN |  |
| 204-70665-01 | 204-70665-01 | ROLLER SLEEVE BIN SIDE LIFT |  |
| 204-70665-00 | 204-70665-00 | ROLLER SLEEVE BIN SIDE LIFT |  |
| 204-70481-00 | 204-70481-00 | KEEPER PLATE ROLLER PIN OUTER |  |
| 204-70480-05 | 204-70480-05 | ROLLER PIN BIN SIDE LIFT |  |
| 204-70665-02 | 204-70665-02 | ROLLER SLEEVE BIN SIDE LIFT |  |
| 200-69621-01A | 200-69621-01A | PULLEY AXE BOLT - 20mm XLDD1500 |  |
| 9269-003 | 9269-003 | PULLEY SLEEVE |  |
| 2818/010 | 2818/010 | Spacer 6mm |  |
| 200-66197-00 | 200-66197-00 | BEAM PULLEY PIN N/S |  |
| 423-30453 | 423-30453 | Pipe Earth Clamp |  |
| SCO-KNO0022 | SCO-KNO0022 | Banjo |  |
| HYD-FOP-012 | HYD-FOP-012 | Fibre Optic insert body |  |
| SPA-BCA-004-17-V1A | SPA-BCA-004-17-V1A | 004 - Sliding Door Upper Mag Catch Mount |  |
| Cement Blanking Plugs - AST-009-0479 | Cement Blanking Plugs - AST-009-0479 | Cement Blanking Plugs - AST-009-0479 REV |  |
| HDS-423-30453 | HDS-423-30453 | St Series Stabplate Pipe Earth Clamp Mac |  |
| HYD-EHP-FOP-01/ASSY | HYD-EHP-FOP-01/ASSY | ST FIBRE OPTIC MALE INSERT ASSEMBLY |  |
| ABG165 | ABG165 | ABG165 SOLID TINE |  |
| AST-009-0457 | AST-009-0457 | NOSE PROTECTOR. SPECIAL |  |
| HEE-A110920-543-ITEM-2 | HEE-A110920-543-ITEM-2 | HEE-A110920-543-ITEM-2 |  |
| HEE-A110920-543-ITEM-6 | HEE-A110920-543-ITEM-6 | HEE-A110920-543-ITEM-6 |  |
| WEA-2169 | WEA-2169 | RNR BEARING SPINDLE |  |
| 9266/005 | 9266/005 | ROPE PULLEY 149mm DIA |  |
| 203-70473-00 | 203-70473-00 | TOP CLAMP PIVOT PLATE |  |
| 203-70477-00 | 203-70477-00 | TOP CLAMP SIDE ARM |  |
| 203-70464-02 | 203-70464-02 | SIDE LIFT WEAR PADS |  |
| 203-70468-01 | 203-70468-01 | CARRIAGE SIDE PLATE |  |
| 204-70482-00 | 204-70482-00 | KEEPER PLATE ROLLER PIN INNER |  |
| 204-70533-00 | 204-70533-00 | CHAIN ANCHOR FIXED BOLT |  |
| 204-70532-00 | 204-70532-00 | CHAIN ANCHOR ADJUSTABLE BOLT |  |
| 204-70480-02 | 204-70480-02 | ROLLER PIN - BIN SIDE LIFT |  |
| 204-70480-03 | 204-70480-03 | ROLLER PIN - BIN SIDE LIFT |  |
| 200-53764-00 | 200-53764-00 | PIVOT BOLT |  |
| 200-53764-01 | 200-53764-01 | PIVOT BOLT |  |
| 200-53764-03 | 200-53764-03 | PIVOT BOLT |  |
| 200-51240-00 | 200-51240-00 | PLAT PIVOT ROLLER SHAFT - AMB |  |
| A110920-599 Rev A | A110920-599 | A110920-599 Rev A |  |
| A113293-6 Rev NC | A113293-6 | A113293-6 Rev NC |  |
| HEE-A110920-763 Rev000 | HEE-A110920-763 Rev000 | Profiled Plate |  |
| HEE- A110920-764 Rev000 | HEE- A110920-764 Rev000 | Profiled Plate |  |
| HEE- A110920-781 Rev000 | HEE- A110920-781 Rev000 | Profiled Plate |  |
| WEA-9701059115 | WEA-9701059115 | ANTI-EXTRUDE INSERTS |  |
| ETL-LNC-ADP-F2727-REV-A | ETL-LNC-ADP-F2727-REV-A | LANCE PICK UP GUIDE ADAPTOR (LIFT1381) |  |
| ETL-LNC-ADP-F2727-REV-B | ETL-LNC-ADP-F2727-REV-B | LANCE PICK UP GUIDE ADAPTOR (LIFT1381) |  |
| OCL-24590 | OCL-24590 | Mandrel Cap |  |
| OCL-24595 | OCL-24595 | Snap Ring |  |
| OCL-24592 | OCL-24592 | Bottom Sub |  |
| OCL-24586 | OCL-24586 | Valve Seat |  |
| SCO-KNO0014 | SCO-KNO0014 | BANJO BOLT |  |
| SCO-KNO0013 | SCO-KNO0013 | SECONDARY UNION WASHER DUAL FUEL BURNER |  |
| WEA-2106067 | WEA-2106067 | Line, injection ASV |  |

## Catalog item creates (0)

_none_

## Sales order status → pending (27)

- SO-2006 (id 73): `In Progress` → `pending`
- SO-2010 (id 68): `In Progress` → `pending`
- SO-2009 (id 69): `In Progress` → `pending`
- SO-1294 (id 38): `Completed` → `pending`
- SO-2020 (id 41): `In Progress` → `pending`
- SO-11023 (id 86): `In Progress` → `pending`
- SO-11025 (id 88): `Completed` → `pending`
- SO-11032 (id 103): `Completed` → `pending`
- SO-11033 (id 104): `In Progress` → `pending`
- SO-11029 (id 98): `Completed` → `pending`
- SO-11046 (id 117): `In Progress` → `pending`
- SO-11031 (id 102): `In Progress` → `pending`
- SO-11043 (id 114): `In Progress` → `pending`
- SO-11042 (id 113): `Completed` → `pending`
- SO-11045 (id 116): `In Progress` → `pending`
- SO-11024 (id 87): `Completed` → `pending`
- SO-11044 (id 115): `In Progress` → `pending`
- SO-11041 (id 112): `In Progress` → `pending`
- SO-11028 (id 97): `Completed` → `pending`
- SO-11052 (id 123): `In Progress` → `pending`
- SO-11064 (id 135): `In Progress` → `pending`
- SO-11047 (id 118): `In Progress` → `pending`
- SO-11030 (id 101): `Completed` → `pending`
- SO-11066 (id 137): `Completed` → `pending`
- SO-11062 (id 133): `Completed` → `pending`
- SO-11048 (id 119): `In Progress` → `pending`
- SO-2017 (id 10): `Completed` → `pending`

## Line updates (193)

_First 40 shown; full count in summary._

| SO | line id | title | qty | unit | total | ship |
|----|--------:|-------|----:|-----:|-----:|------|
| SO-1324 | 140 | WEA-02113031 | 18 | 53.8 | 968.4 | 2025-10-17 |
| SO-2002 | 136 | WEA-01373893 | 1000 | 47.23 | 47230 | 2025-10-17 |
| SO-1333 | 139 | WEA-01373893 | 1000 | 47.23 | 47230 | 2025-10-17 |
| SO-1300 | 370 | WEA-02113031 | 15 | 67.32 | 1009.8 | 2025-10-15 |
| SO-1300 | 393 | 100% DIMENSIONAL INSPECTION REPORT | 1 | 150 | 150 | 2025-10-15 |
| SO-1300 | 394 | WEA-02113031 | 17 | 67.32 | 1144.44 | 2025-10-15 |
| SO-1300 | 395 | 100% DIMENSIONAL INSPECTION REPORT | 1 | 150 | 150 | 2025-10-15 |
| SO-1314 | 371 | WEA-02113031 | 24 | 67.32 | 1615.68 | 2025-10-15 |
| SO-1314 | 396 | 100% DIMENSIONAL INSPECTION REPORT | 1 | 150 | 150 | 2025-10-15 |
| SO-2006 | 363 | OEL-001504-00V0K | 1 | 162.9 | 162.9 | 2025-11-03 |
| SO-2006 | 364 | OEL-001507-00V0D | 2 | 62.1 | 124.2 | 2025-11-03 |
| SO-2006 | 365 | OEL-001508-00V0B | 2 | 17.55 | 35.1 | 2025-11-03 |
| SO-2006 | 366 | OEL-001509-00V0B | 5 | 10.8 | 54 | 2025-11-03 |
| SO-2006 | 367 | OEL-002264-00V0A | 44 | 29.39 | 1293.16 | 2025-11-03 |
| SO-2006 | 368 | OEL-002274-00V0B | 24 | 6.35 | 152.4 | 2025-11-03 |
| SO-2006 | 369 | OEL-002275-00V0A | 29 | 18.77 | 544.33 | 2025-11-03 |
| SO-2001 | 124 | 1830829 | 2000 | 15.67 | 31340 | 2025-10-17 |
| SO-2001 | 125 | 1830829 | 1000 | 15.67 | 15670 | 2025-11-13 |
| SO-2001 | 132 | 1830829 | 1000 | 15.67 | 15670 | 2025-11-13 |
| SO-2001 | 133 | 1830829 | 1000 | 15.67 | 15670 | 2025-12-23 |
| SO-2001 | 137 | 1830829 | 2420 | 15.67 | 37921.4 | 2026-01-10 |
| SO-2004 | 8 | 1373893 | 1000 | 47.23 | 47230 | 2025-10-27 |
| SO-2004 | 397 | 1373893 | 1000 | 47.23 | 47230 | 2025-11-10 |
| SO-2004 | 398 | 1373893 | 1000 | 47.23 | 47230 | 2025-12-03 |
| SO-2004 | 399 | 1373893 | 865 | 47.23 | 40853.95 | 2025-12-15 |
| SO-2004 | 400 | 1373893 | 370 | 47.23 | 17475.1 | 2026-01-30 |
| SO-2004 | 401 | 1373893 | 500 | 47.23 | 23615 | 2026-02-17 |
| SO-2004 | 402 | 1373893 | 285 | 47.23 | 13460.55 | 2026-02-19 |
| SO-2004 | 403 | 1373893 | 66 | 47.23 | 3117.18 | 2026-02-19 |
| SO-2004 | 404 | 1373893 | 450 | 47.23 | 21253.5 | 2026-02-23 |
| SO-2004 | 405 | 1373893 | 500 | 47.23 | 23615 | 2026-03-05 |
| SO-2004 | 406 | 1373893 | 570 | 47.23 | 26921.1 | 2026-03-05 |
| SO-2004 | 407 | 1373893 | 773 | 47.23 | 36508.79 | 2026-03-12 |
| SO-2004 | 408 | 1373893 | 602 | 47.23 | 28432.46 | 2026-03-24 |
| SO-2004 | 409 | 1373893 | 620 | 47.23 | 29282.6 | 2026-03-30 |
| SO-2004 | 410 | 1373893 | 510 | 47.23 | 24087.3 | 2026-04-02 |
| SO-2004 | 411 | 1373893 | 544 | 47.23 | 25693.12 | 2026-04-09 |
| SO-2004 | 412 | 1373893 | 194 | 47.23 | 9162.62 | 2026-05-15 |
| SO-2004 | 413 | 1373893 | 612 | 47.23 | 28904.76 | 2026-05-23 |
| SO-2004 | 414 | 1373893 | 106 | 47.23 | 5006.38 | 2026-05-31 |

## Line inserts (0)

_none_

## Extra DB lines not in CSV (6)

_Not deleted automatically (may have jobs). Review in UI._

- SO-11031 line 376: ACC-352-70520-02 qty 30 @ 9.25
- SO-11041 line 377: HDS-423-30453 qty 2 @ 89.76
- SO-11065 line 348: HEE-A110765-744 qty 4 @ 180.00
- SO-11065 line 349: HEE-A110765-764 qty 4 @ 80.00
- SO-11072 line 375: RUB-9701059115 qty 490 @ 13.51
- SO-11048 line 303: SCO-KNO0013 qty 100 @ 5.40

## CSV sales orders missing in DB (0)

_none_

Changes committed. Run `verify_items_from_register.sql` on the same database.

# Register SO lines — calculator pricing audit

Generated: 2026-10-15T09:22:18.922Z
CSV SOs: 59
Mode: **report**
Tolerance: £0.05 or 1% on unit price

## Summary

| Category | Lines |
|----------|------:|
| Already `calculator` | 16 |
| **Convert to calculator** (BOM+routing, price matches) | 0 |
| BOM+routing but price differs | 91 |
| Missing BOM or routing | 78 |

> **Note:** Calculator uses **BOM + routing manufacturing cost**, not the invoice sell price.
> Example: WEA-02113031 sell £53.80 vs calc ~£3.17; WEA-1373893 sell £47.23 vs calc ~£168.
> Lines stay **manual** unless calc unit price matches the stored line price (within tolerance).

### Catalog items with BOM + routing on register lines (unique)

| catalog id | itemId | lines | catalog perUnit £ | calc unit £ (sample) |
|-----------:|--------|------:|------------------:|---------------------:|
| 50 | EHP-FOP-03/ASSY | 1 | 2.43 | 0.0000 |
| 51 | EHP-FOP-04/ASSY | 1 | 2.43 | 0.0000 |
| 49 | FOP-007/A | 3 | 2.83 | 0.6000 |
| 442 | IT#0442 | 1 | 0.00 | 0.0000 |
| 829 | IT#0829 | 1 | 0.00 | 0.3800 |
| 907 | IT#0907 | 1 | 0.00 | 551.6700 |
| 1039 | IT#1039 | 1 | 0.00 | 108.3000 |
| 42 | OEL-001504-00V0K | 1 | 162.90 | 0.7500 |
| 43 | OEL-001507-00V0D | 1 | 62.10 | 0.3800 |
| 44 | OEL-001508-00V0B | 1 | 17.55 | 0.3800 |
| 45 | OEL-001509-00V0B | 1 | 10.80 | 0.1500 |
| 46 | OEL-002264-00V0A | 1 | 29.39 | 0.0200 |
| 47 | OEL-002274-00V0B | 1 | 6.35 | 0.0300 |
| 48 | OEL-002275-00V0A | 1 | 18.77 | 0.0300 |
| 38 | WEA-02113031 | 9 | 53.80 | 3.1700 |
| 15 | WEA-1373893 | 40 | 47.23 | 167.9600 |
| 19 | WEA-1620506 | 4 | 23.75 | 4.3500 |
| 18 | WEA-1622521 | 2 | 1138.60 | 27.7000 |
| 14 | WEA-1830829 | 19 | 15.67 | 4.3500 |
| 17 | WEA-2106067 | 1 | 1430.50 | 432.0000 |

### Convert to calculator

_none_

### Price mismatch (stay manual — first 40)

- SO-2004 line 8 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 1000)
- SO-2004 line 397 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 1000)
- SO-2004 line 398 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 1000)
- SO-2004 line 399 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 865)
- SO-2004 line 400 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 370)
- SO-2004 line 401 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 500)
- SO-2004 line 402 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 285)
- SO-2004 line 403 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 66)
- SO-2004 line 404 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 450)
- SO-2004 line 405 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 500)
- SO-2004 line 406 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 570)
- SO-2004 line 407 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 773)
- SO-2004 line 408 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 602)
- SO-2004 line 409 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 620)
- SO-2004 line 410 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 510)
- SO-2004 line 411 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 544)
- SO-2004 line 412 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 194)
- SO-2004 line 413 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 612)
- SO-2004 line 414 WEA-1373893: stored £47.23 vs calc £167.9600 (qty 106)
- SO-2017 line 11 WEA-2106067: stored £1430.50 vs calc £432.0000 (qty 6)
- SO-2007 line 12 WEA-1622521: stored £1138.60 vs calc £27.7000 (qty 15)
- SO-2007 line 13 WEA-1622521: stored £1138.60 vs calc £27.7000 (qty 15)
- SO-2011 line 82 WEA-1620506: stored £23.75 vs calc £4.3500 (qty 96)
- SO-2011 line 420 WEA-1620506: stored £23.75 vs calc £4.3500 (qty 144)
- SO-2012 line 276 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 788)
- SO-2012 line 277 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 782)
- SO-2012 line 278 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 574)
- SO-2012 line 279 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 469)
- SO-2012 line 280 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 896)
- SO-2012 line 425 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 884)
- SO-2012 line 426 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 646)
- SO-2012 line 427 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 660)
- SO-2012 line 428 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 918)
- SO-2012 line 429 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 272)
- SO-2012 line 430 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 255)
- SO-2012 line 431 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 714)
- SO-2012 line 432 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 1020)
- SO-2012 line 433 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 782)
- SO-2012 line 434 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 986)
- SO-2012 line 435 WEA-1373893: stored £46.10 vs calc £167.9600 (qty 918)

### No BOM or routing (stay manual — first 30)

- SO-2013 line 23 WEA-1373942: bom=false routing=false
- SO-2020 line 94 WEA-18986: bom=false routing=false
- SO-11025 line 150 FOP-006/A: bom=false routing=false
- SO-11026 line 155 HEX800DP20110: bom=false routing=false
- SO-11026 line 423 HEX800DP20108: bom=false routing=false
- SO-11026 line 424 HEX800DP20110: bom=false routing=false
- SO-11028 line 178 SCO-KNO0022: bom=false routing=false
- SO-11030 line 201 200-53764-00: bom=false routing=false
- SO-11030 line 202 200-53764-01: bom=false routing=false
- SO-11030 line 203 200-53764-03: bom=false routing=false
- SO-11030 line 204 200-51240-00: bom=false routing=false
- SO-11031 line 205 200-69620-06: bom=false routing=false
- SO-11031 line 206 200-70694-00: bom=false routing=false
- SO-11031 line 231 204-70497-00: bom=false routing=false
- SO-11031 line 232 WEA-2169: bom=false routing=false
- SO-11031 line 234 204-70669-00: bom=false routing=false
- SO-11031 line 235 2177/002: bom=false routing=false
- SO-11031 line 236 WEA-14027: bom=false routing=false
- SO-11031 line 237 WEA-14026: bom=false routing=false
- SO-11031 line 238 2170A: bom=false routing=false
- SO-11031 line 239 204-70480-06: bom=false routing=false
- SO-11031 line 240 204-70665-01: bom=false routing=false
- SO-11031 line 241 204-70665-00: bom=false routing=false
- SO-11031 line 242 204-70481-00: bom=false routing=false
- SO-11031 line 243 204-70480-05: bom=false routing=false
- SO-11031 line 244 204-70665-02: bom=false routing=false
- SO-11031 line 245 203-70473-00: bom=false routing=false
- SO-11031 line 246 203-70477-00: bom=false routing=false
- SO-11031 line 247 203-70464-02: bom=false routing=false
- SO-11031 line 248 203-70468-01: bom=false routing=false

Run with `--apply` to set `pricing_mode=calculator` on the convert list.

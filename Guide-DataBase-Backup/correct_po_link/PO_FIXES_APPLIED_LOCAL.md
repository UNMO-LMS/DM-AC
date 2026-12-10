# Customer PO fixes applied on local staging (reference for live)

Source: `SI_Invoice_Register_clean.csv` → `sales_orders.customer_po` (+ matching `invoices.customer_po`).

**21** sales orders were wrong and were updated. **37** already matched the CSV and were not changed.

## Corrected (was → now)

| Sales order | Was in DB (customer_po) | Now (CSV / correct) |
|-------------|-------------------------|---------------------|
| SO-1324 | (empty) | **17090274** |
| SO-2002 | (empty) | **17117664** |
| SO-1333 | (empty) | **17103471** |
| SO-1300 | (empty) | **PO422-075657** |
| SO-1314 | (empty) | **PO422-076660** |
| SO-2006 | 25-10-119 | **PO-25-10-119** |
| SO-2010 | (empty) | **HGL057361** |
| SO-2003 | (empty) | **17118201** |
| SO-2005 | (empty) | **17171740** |
| SO-2007 | (empty) | **17187976** |
| SO-11029 | PO 004498 | **GAL-PO-004498** |
| SO-11046 | 004534 | **GAL-PO-004534** |
| SO-11054 | Email Conv 20/07/26 | **HGL059274** |
| SO-11052 | 783042 | **PO 783042** |
| SO-11064 | RFQ BW5952 | **PO 40210 / BW5952** |
| SO-11065 | BW6085 | **PO 40250 / BW6085** |
| SO-11030 | PO 5767080 | **5767080** |
| SO-11068 | (wrong / partial ref) | **PO 40239 / BW6085** |
| SO-11072 | 82200 | **PO 82200** |
| SO-11066 | PO015210 | **15210** |
| SO-11062 | S09491-0 | **18995** |

## Already correct before fix (unchanged)

| Sales order | Customer PO (CSV) |
|-------------|-------------------|
| SO-1294 | 17176226 |
| SO-1336 | 17177462 |
| SO-2001 | 17158352 |
| SO-2004 | 17158490 |
| SO-2008 | 17208135 |
| SO-2009 | HGL057189 |
| SO-2011 | 17215443 |
| SO-2012 | 17224867 |
| SO-2013 | 17220516 |
| SO-2014 | 17224866 |
| SO-2015 | 17235121 |
| SO-2016 | 17236388 |
| SO-2017 | 17186984 |
| SO-2019 | HGL058103 |
| SO-2020 | GAL-PO-004443 |
| SO-11023 | 65555 |
| SO-11024 | 5767060 |
| SO-11025 | HGL058457 |
| SO-11026 | GAL-PO-004476 |
| SO-11028 | E101PO000013126 |
| SO-11031 | 5767091 |
| SO-11032 | HGL058563 |
| SO-11033 | 17275872 |
| SO-11034 | 17343923 |
| SO-11035 | 17343924 |
| SO-11041 | 780772 |
| SO-11042 | 5767167 |
| SO-11043 | 5767147 |
| SO-11044 | 5767125 |
| SO-11045 | 5767097 |
| SO-11047 | 5767172 |
| SO-11048 | 13725 |
| SO-11049 | 953 |
| SO-11050 | PO39933 |
| SO-11053 | 17319572 |
| SO-11057 | PO48180 |
| SO-11059 | HGL059427 |

On **live**, run `node generate_correct_po_sql.js` after `source live-db.env` — **`CHANGES.md`** will show the same kind of table for production data.

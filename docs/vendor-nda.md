# Vendor NDA approval

Optional feature for **manual vendor onboarding** and **purchase order** gating. Default is **OFF** (`VENDOR_NDA_REQUIRED` unset).

## What it does (flag ON)

- Admins/directors can send an NDA link from the vendor profile; vendors sign on a public `/app/vendor-nda/:token` page; admins accept/reject and a signed PDF is stored privately.
- **Purchase orders** are blocked for vendors who are not grandfathered and not `nda_status = approved` (React PO form + legacy dashboard PO page + API `422 VENDOR_NDA_NOT_APPROVED`).

## What it does **not** touch

Machinist portal, scheduling, jobs, job components, RFQs, quotations, sales orders, GRN, **Xero**, **QuickBooks**, or accounting sync. Sync-created vendors are **grandfathered** via DB default.

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `VENDOR_NDA_REQUIRED` | OFF | Master switch. When OFF: no NDA routes/cron/UI behaviour. |
| `VENDOR_NDA_LINK_EXPIRY_DAYS` | `14` | Days until NDA request link expires. |
| `VENDOR_NDA_REMINDER_DAYS` | `7` | Days after send to send **one** reminder (if link not opened). |
| `VENDOR_NDA_STORAGE_DIR` | `/var/lib/ampracore/vendor-nda` | Private PDF/signatures (must exist and be writable when flag ON). |
| `VENDOR_NDA_EXPIRY_CRON` | `0 6 * * *` | Daily job (Europe/London). |
| `VENDOR_NDA_MAINTENANCE_NOW` | — | ISO datetime for one-off maintenance script (testing). |
| `PUBLIC_APP_URL` / `APP_URL` | — | Base URL for links in emails. |

Email types: `vendor_nda_request`, `vendor_nda_reminder`, `vendor_nda_submitted_admin`, `vendor_nda_confirmation_vendor` (gated via Email Settings / `SEND_OTHER_EMAILS` where applicable).

## Cutoff / grandfathering

- Column `vendors.nda_grandfathered` defaults to **`1`**.
- Migration backfills all existing vendors to grandfathered.
- Only **Add vendor (UI/API)** and **CSV import** in `vendorController` set `nda_grandfathered = 0` and `nda_status = draft` when the flag is ON.
- With flag OFF, manual create/import also creates grandfathered vendors (no behaviour change).

## Turning ON / OFF

1. **OFF (safe default):** omit or set `VENDOR_NDA_REQUIRED=false`. Deploy/restart — PO and vendors behave as before; `GET /api/config/vendor-nda` returns `{ enabled: false }`.
2. **ON:** set `VENDOR_NDA_REQUIRED=true`, create storage dir (below), run migrations, restart API. Cron registers only while flag is ON.

## Server setup (VPS)

Deploy tree is typically `/var/www/mrp-system` (git pull). **Do not** store signed PDFs inside that tree.

```bash
sudo mkdir -p /var/lib/ampracore/vendor-nda
sudo chown <pm2-user>:<pm2-group> /var/lib/ampracore/vendor-nda
sudo chmod 750 /var/lib/ampracore/vendor-nda
```

In production `.env`:

```env
VENDOR_NDA_STORAGE_DIR=/var/lib/ampracore/vendor-nda
```

**Backup:** include `/var/lib/ampracore/vendor-nda` in the same backup regime as database dumps (signed NDAs are compliance records). The deploy workflow already dumps MySQL before migrate; add a periodic tarball/rsync of this directory.

**Process model:** PM2 runs a **single** `mrp-system` app (`ecosystem.config.js`, no cluster). Public NDA rate limits are **in-memory per process**; with one instance, limits are consistent. `app.set('trust proxy', 1)` so `X-Forwarded-For` is used behind nginx.

## Testing maintenance without waiting

```bash
cd backend
export VENDOR_NDA_REQUIRED=true
export VENDOR_NDA_STORAGE_DIR=/var/lib/ampracore/vendor-nda   # or a writable test path
export VENDOR_NDA_MAINTENANCE_NOW=2026-02-01T06:00:00Z
npx ts-node --transpile-only src/scripts/runVendorNdaMaintenance.ts
```

## Rollback

1. **Immediate:** set `VENDOR_NDA_REQUIRED=false` and restart — gates and cron stop; data remains in DB/files.
2. **Schema (destructive):** `npm run db:migrate` revert of `VendorNdaApprovalFoundation1939000000000` drops NDA tables and vendor NDA columns. **Does not** delete files under `VENDOR_NDA_STORAGE_DIR`; archive that directory separately if required.
3. Data created while ON (requests, submissions, PDFs) is orphaned if you only flip the flag OFF — acceptable for emergency rollback; use DB revert only if you intend to remove NDA compliance data.

## API surface (flag ON only)

- Admin: `/api/vendors/:id/nda/*` (send, history, accept/reject, signed PDF).
- Public: `/api/public/vendor-nda/:token`.
- Config (always): `GET /api/config/vendor-nda`.
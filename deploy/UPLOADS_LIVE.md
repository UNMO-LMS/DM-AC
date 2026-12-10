# Live uploads safety (backend/ split)

After deploying the monorepo (`frontend/` + `backend/`), uploaded files must stay
reachable at the same URLs already stored in the database (`/uploads/...`).

## Do this on the live server BEFORE restarting PM2

1. Backup (never skip):

```bash
cd /var/www/mrp
tar czf ~/uploads-backup-$(date +%F).tgz uploads public/uploads 2>/dev/null || tar czf ~/uploads-backup-$(date +%F).tgz uploads
```

2. Keep nginx pointing at the existing folder:

```nginx
location /uploads/ {
  alias /var/www/mrp/uploads/;
}
```

3. Tell the Node app to write/read that same folder — in `backend/.env` (or `.env.local`):

```bash
UPLOADS_DIR=/var/www/mrp/uploads
```

4. Optional extra safety (symlink), if you prefer not to rely on the env alone:

```bash
# Only if backend/uploads does not already hold unique files you need
ln -sfn /var/www/mrp/uploads /var/www/mrp/backend/uploads
```

5. Never delete `uploads/` during deploy. Do **not** use `rsync --delete` against it.
   `uploads/` is gitignored and must remain on disk across pulls.

## Verify after deploy

Open real URLs from the DB (not only a fresh upload):

- a PDF attachment
- an image
- a `.stp` / `.step` CAD file
- a sales-order / PO attachment
- a profile image

App logs on boot should show:

```text
Uploads write root: /var/www/mrp/uploads
Uploads read roots: ...
```

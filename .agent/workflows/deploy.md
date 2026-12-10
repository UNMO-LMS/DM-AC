---
description: How to deploy the MRP and Support systems
---

# Ecosystem Deployment Workflow

This workflow covers deploying the Support System, the main MRP system, and the Strategic MRP system.

## 1. Support System (Backend & Admin)
The Support System should be deployed first as it is a dependency for the chat widgets.

**On Local:**
1. Navigate to admin UI: `cd support-system/admin-ui`
2. Build the UI: `npm run build`
3. Commit and push:
```bash
cd ..
git add .
git commit -m "Build admin UI and updates"
git push
```

**On Server:**
```bash
cd /var/www/support-system
git pull
npm install
npm run build
pm2 restart support-backend
```

## 2. MRP System (Main)
**On Local:**
```bash
cd mrpsystem
git add .
git commit -m "Update"
git push
```

**On Server:**
```bash
cd /var/www/mrp-system
git pull
npm ci
npm run build
pm2 restart all
```

## 3. MRP Strategic
**On Local:**
```bash
cd mrp-strategic
git pull upstream main
npm install
npm run build
```

**On Server:**
```bash
cd /var/www/mrp-strategic
git pull
npm install
npm run build
pm2 restart all
```

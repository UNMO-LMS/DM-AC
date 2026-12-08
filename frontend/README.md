# MRP Customer Module (React + Vite)

Redesigned **Customers** UI. Served in production at `/customers` by the main Express app.

## Development

The React app needs the **API backend** (port 4000). Run both from the **repo root**:

```bash
npm run dev:all
```

- **API:** http://localhost:4000  
- **React (HMR):** http://localhost:5173/customers/

Log in first at http://localhost:4000/login so session cookies work for API calls.

### Alternative (production-like, no HMR)

```bash
cd frontend && npm run build
cd .. && npm run dev
```

Open dashboard → **Sales → Customers → All Customers (New)**, or http://localhost:4000/customers

## Scripts (from `frontend/`)

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite only — requires backend on :4000 |
| `npm run build` | Output to `frontend/dist` |

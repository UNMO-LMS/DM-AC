import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import fs from 'fs'

// All React-owned page prefixes. The Vite dev server rewrites these to /app/
// so that HMR and asset resolution work correctly. Express proxies /app/* to
// this dev server during development and serves /frontend/dist at /app/* in
// production.
const REACT_PREFIXES = [
  '/customers',
  '/vendors',
  '/quotations',
  '/estimation',
  '/sales-orders',
  '/purchase-orders',
  '/dashboard',
  '/rfqs',
  '/goods-received',
  '/purchase-planning',
  '/contracts',
  '/jobs',
  '/scheduling',
  '/calendar',
  '/my-work',
  '/quality-control',
  '/items',
  '/inventory',
  '/inventory-v2',
  '/items-v2',
  '/chat',
  '/employees',
  '/clock-in',
  '/kiosk',
  '/machinist-portal',
  '/login',
  '/signup',
  '/logbook',
  '/forgot-password',
  '/reset-password',
  '/profile',
  '/legacy',
  '/integrations',
];

export default defineConfig({
  envDir: '../',
  plugins: [
    react(),
    {
      name: 'rewrite-routes',
      // publicDir false hai, is liye build mein images khud copy karni parti hain
      closeBundle() {
        const from = path.resolve(__dirname, 'public/images');
        const to = path.resolve(__dirname, 'dist/images');
        if (fs.existsSync(path.resolve(__dirname, 'dist'))) fs.cpSync(from, to, { recursive: true });
      },
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          // Machine / process images frontend/public/images mein hain
          if (req.url?.startsWith('/app/images/') || req.url?.startsWith('/images/')) {
            req.url = '/app/public' + req.url.replace(/^\/app/, '');
            return next();
          }
          if (req.url) {
            // Legacy dashboard shell/assets — must NOT rewrite to /app (iframe + static files)
            if (
              req.url.startsWith('/dashboard/js/') ||
              req.url.startsWith('/dashboard/css/') ||
              req.url.startsWith('/dashboard/views/') ||
              req.url.startsWith('/dashboard/index.html') ||
              req.url.startsWith('/dashboard/machinist') ||
              req.url.startsWith('/vendor/')
            ) {
              return next();
            }
            for (const prefix of REACT_PREFIXES) {
              if (req.url.startsWith(prefix) || req.url === prefix.replace(/\/$/, '')) {
                // Rewrite to /app-prefixed version so Vite finds index.html
                req.url = '/app' + req.url;
                break;
              }
            }
            // SPA fallback: deep links like /app/scheduling/live → index.html
            const pathOnly = (req.url || "").split("?")[0];
            if (
              req.method === "GET" &&
              pathOnly.startsWith("/app/") &&
              pathOnly !== "/app/" &&
              !pathOnly.startsWith("/app/@") &&
              !pathOnly.startsWith("/app/src/") &&
              !pathOnly.startsWith("/app/node_modules/") &&
              !pathOnly.startsWith("/app/assets/") &&
              !pathOnly.includes(".")
            ) {
              req.url = "/app/";
            }
          }
          next();
        });
      }
    }
  ],
  publicDir: false,
  base: "/app",
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@shared': path.resolve(__dirname, '../shared'),
      'react-hot-toast': path.resolve(__dirname, './src/lib/ampraHotToast.tsx'),
      'react-hot-toast-original': path.resolve(__dirname, '../node_modules/react-hot-toast/dist/index.mjs'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,   // fail fast if 5173 is taken — prevents silent port shifts that break the backend proxy
    proxy: {
      // Local dev only: Live Support goes straight to the local support-system (port 4500).
      // Must stay above '/api', the first match wins.
      '/api/support-system': {
        target: process.env.VITE_SUPPORT_PROXY || 'http://localhost:4500',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/support-system/, '/api'),
        headers: { Authorization: `Bearer ${process.env.VITE_SUPPORT_KEY || 'COMPANY_A_SECRET_KEY'}` },
      },
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://localhost:4000',
        changeOrigin: true,
      },
      '/app/assets': {
        target: 'http://localhost:4000',
        rewrite: (path) => path.replace(/^\/app/, ''),
        changeOrigin: true,
      },
      '/assets': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/help': {
        target: process.env.VITE_API_PROXY || 'http://localhost:4000',
        changeOrigin: true,
      },
      '/dashboard': {
        target: process.env.VITE_API_PROXY || 'http://localhost:4000',
        changeOrigin: true,
      },
      '/vendor': {
        target: process.env.VITE_API_PROXY || 'http://localhost:4000',
        changeOrigin: true,
      },
      '/login': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/signup': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/forgot-password': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@xyflow')) {
              return 'vendor-xyflow';
            }
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-lucide';
            }
            if (id.includes('recharts') || id.includes('d3')) {
              return 'vendor-charts';
            }
            if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('xlsx')) {
              return 'vendor-documents';
            }
            return 'vendor-core';
          }
        }
      }
    }
  }
})

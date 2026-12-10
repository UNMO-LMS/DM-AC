import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { XeroConnection } from "../entity/XeroConnection";

const XERO_CLIENT_ID = process.env.XERO_CLIENT_ID || "";
const XERO_CLIENT_SECRET = process.env.XERO_CLIENT_SECRET || "";
const XERO_REDIRECT_URI = process.env.XERO_OAUTH_REDIRECT_URI || "";

const XERO_AUTH_URL = "https://login.xero.com/identity/connect/authorize";
const XERO_TOKEN_URL = "https://identity.xero.com/connect/token";
const XERO_CONNECTIONS_URL = "https://api.xero.com/connections";
// Apps created on/after 2026-03-02 must use granular scopes — broad
// `accounting.transactions` returns invalid_scope. `accounting.invoices`
// covers invoices, purchase orders, credit notes, quotes, and items.
// See: https://developer.xero.com/faq/granular-scopes
const XERO_SCOPE =
  "openid profile email offline_access accounting.contacts accounting.settings accounting.invoices";

export function handleConnect(req: Request, res: Response): void {
  if (!XERO_CLIENT_ID || !XERO_REDIRECT_URI) {
    res.status(500).json({
      ok: false,
      message: "Xero OAuth not configured (XERO_CLIENT_ID or XERO_OAUTH_REDIRECT_URI missing).",
    });
    return;
  }
  const state = Math.random().toString(36).slice(2);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: XERO_CLIENT_ID,
    redirect_uri: XERO_REDIRECT_URI,
    scope: XERO_SCOPE,
    state,
  });
  res.redirect(302, `${XERO_AUTH_URL}?${params.toString()}`);
}

interface XeroConnectionInfo {
  id: string;
  tenantId: string;
  tenantName?: string;
  tenantType?: string;
}

export async function handleCallback(req: Request, res: Response): Promise<void> {
  const { code } = req.query as { code?: string };
  if (!code) {
    res.status(400).send("Missing code from Xero.");
    return;
  }
  if (!XERO_CLIENT_ID || !XERO_CLIENT_SECRET || !XERO_REDIRECT_URI) {
    res.status(500).send("Xero OAuth not configured.");
    return;
  }

  const tokenRes = await fetch(XERO_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${XERO_CLIENT_ID}:${XERO_CLIENT_SECRET}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: XERO_REDIRECT_URI,
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    console.error("[Xero] Token exchange failed:", tokenRes.status, err);
    res.status(502).send("Could not get tokens from Xero. Try connecting again.");
    return;
  }

  const data = (await tokenRes.json()) as { refresh_token?: string; access_token?: string };
  const refreshToken = data.refresh_token;
  const accessToken = data.access_token;
  if (!refreshToken || !accessToken) {
    res.status(502).send("Xero did not return required tokens.");
    return;
  }

  const connectionsRes = await fetch(XERO_CONNECTIONS_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!connectionsRes.ok) {
    const err = await connectionsRes.text();
    console.error("[Xero] Connections fetch failed:", connectionsRes.status, err);
    res.status(502).send("Could not fetch Xero organisation connections.");
    return;
  }

  const connections = (await connectionsRes.json()) as XeroConnectionInfo[];
  if (!Array.isArray(connections) || connections.length === 0) {
    res.status(502).send("No Xero organisations found for this account.");
    return;
  }

  const repo = AppDataSource.getRepository(XeroConnection);
  const savedTenants: string[] = [];
  for (const conn of connections) {
    const tenantId = String(conn.tenantId || "").trim();
    if (!tenantId) continue;
    let row = await repo.findOne({ where: { tenantId } });
    if (row) {
      row.refreshToken = refreshToken;
      row.tenantName = conn.tenantName || row.tenantName;
      await repo.save(row);
    } else {
      row = repo.create({ tenantId, refreshToken, tenantName: conn.tenantName || null });
      await repo.save(row);
    }
    savedTenants.push(tenantId);
  }

  // Same user refresh token covers authorised orgs. Never delete other tenant rows —
  // AmpraCore may still hold xero_tenant_id / PO / invoice links for them.
  void savedTenants;

  const baseUrl = process.env.RESET_LINK_BASE_URL || "";
  const dashboardUrl = baseUrl ? baseUrl.replace(/\/reset-password\/.*$/, "/dashboard") : "/dashboard";
  const tenantList = savedTenants.map((t) => `<li><code>${t}</code></li>`).join("");
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Xero Connected</title></head>
<body style="font-family: sans-serif; max-width: 520px; margin: 2rem auto; padding: 1rem;">
  <h1>Xero connected</h1>
  <p>${savedTenants.length} organisation(s) authorised:</p>
  <ul>${tenantList}</ul>
  <p><strong>Vendor, PO, invoice, and customer links in AmpraCore are permanent</strong> —
  reconnecting only restores API access; it does not wipe existing Xero IDs.</p>
  <p><a href="${dashboardUrl}">Go to Dashboard</a></p>
</body>
</html>`;
  res.type("html").send(html);
}

/**
 * Drop Xero OAuth credentials only.
 * NEVER clears AccountingEntityMap / xero_* ids on vendors, POs, invoices, items, customers.
 */
export async function handleDisconnect(_req: Request, res: Response): Promise<void> {
  const repo = AppDataSource.getRepository(XeroConnection);
  const rows = await repo.find();
  for (const row of rows) {
    row.refreshToken = "";
    await repo.save(row);
  }
  res.json({
    ok: true,
    disconnected: rows.length,
    message:
      "Xero OAuth disconnected. AmpraCore entity links (vendors, POs, invoices, items) were kept and will work again after Connect Xero.",
    entityLinksPreserved: true,
  });
}

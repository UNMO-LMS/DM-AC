import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { QuickBooksConnection } from "../entity/QuickBooksConnection";

const QB_CLIENT_ID = process.env.QUICKBOOKS_CLIENT_ID || "";
const QB_CLIENT_SECRET = process.env.QUICKBOOKS_CLIENT_SECRET || "";
const QB_REDIRECT_URI = process.env.QUICKBOOKS_OAUTH_REDIRECT_URI || "";

const INTUIT_AUTH_URL = "https://appcenter.intuit.com/connect/oauth2";
const INTUIT_TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
const QB_SCOPE = "com.intuit.quickbooks.accounting";

/**
 * GET /api/integrations/quickbooks/connect
 * Redirects the user to Intuit to authorize the app. Requires auth so only logged-in users can connect.
 */
export function handleConnect(req: Request, res: Response): void {
  if (!QB_CLIENT_ID || !QB_REDIRECT_URI) {
    res.status(500).json({
      ok: false,
      message: "QuickBooks OAuth not configured (QUICKBOOKS_CLIENT_ID or QUICKBOOKS_OAUTH_REDIRECT_URI missing).",
    });
    return;
  }
  const state = Math.random().toString(36).slice(2);
  const params = new URLSearchParams({
    client_id: QB_CLIENT_ID,
    redirect_uri: QB_REDIRECT_URI,
    response_type: "code",
    scope: QB_SCOPE,
    state,
  });
  res.redirect(302, `${INTUIT_AUTH_URL}?${params.toString()}`);
}

/**
 * GET /api/integrations/quickbooks/oauth/callback
 * Intuit redirects here with ?code=...&realmId=...&state=...
 * Exchange code for tokens and save realm_id + refresh_token to DB.
 */
export async function handleCallback(req: Request, res: Response): Promise<void> {
  const { code, realmId, state } = req.query as { code?: string; realmId?: string; state?: string };
  if (!code || !realmId) {
    res.status(400).send("Missing code or realmId from QuickBooks.");
    return;
  }
  if (!QB_CLIENT_ID || !QB_CLIENT_SECRET || !QB_REDIRECT_URI) {
    res.status(500).send("QuickBooks OAuth not configured.");
    return;
  }

  const tokenRes = await fetch(INTUIT_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${QB_CLIENT_ID}:${QB_CLIENT_SECRET}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: QB_REDIRECT_URI,
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    console.error("[QuickBooks] Token exchange failed:", tokenRes.status, err);
    res.status(502).send("Could not get tokens from QuickBooks. Try connecting again.");
    return;
  }

  const data = (await tokenRes.json()) as { refresh_token: string; access_token?: string; expires_in?: number };
  const refreshToken = data.refresh_token;
  if (!refreshToken) {
    res.status(502).send("QuickBooks did not return a refresh token.");
    return;
  }

  const repo = AppDataSource.getRepository(QuickBooksConnection);
  let conn = await repo.findOne({ where: { realmId } });
  if (conn) {
    conn.refreshToken = refreshToken;
    await repo.save(conn);
  } else {
    conn = repo.create({ realmId, refreshToken, companyName: null });
    await repo.save(conn);
  }

  // Optional: fetch company name from QB CompanyInfo and set conn.companyName (would need access token)
  const baseUrl = process.env.RESET_LINK_BASE_URL || "";
  const dashboardUrl = baseUrl ? baseUrl.replace(/\/reset-password\/.*$/, "/dashboard") : "/dashboard";
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>QuickBooks Connected</title></head>
<body style="font-family: sans-serif; max-width: 480px; margin: 2rem auto; padding: 1rem;">
  <h1>QuickBooks connected</h1>
  <p>This company (Realm ID: <code>${realmId}</code>) is now linked. New Purchase Orders created in QuickBooks will sync to the MRP.</p>
  <p><a href="${dashboardUrl}">Go to Dashboard</a></p>
</body>
</html>`;
  res.type("html").send(html);
}

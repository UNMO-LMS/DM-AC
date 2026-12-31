# change5.ps1 - Calendar: New event > Mail opens an Outlook-style compose page in a new tab. Frontend only.
# Run from the Code2 folder:  .\change5.ps1
$ErrorActionPreference = "Stop"
$src = Join-Path (Get-Location).Path "frontend\src"
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Stop-Patch($m) { Write-Host "STOP: $m (nothing was changed)" -ForegroundColor Red; exit 1 }
$menuPath = Join-Path $src "components\calendar\CalendarMenus.tsx"
$appPath = Join-Path $src "App.tsx"
if (-not (Test-Path -LiteralPath $appPath)) { Stop-Patch "Run this from the Code2 folder" }
$menu = [System.IO.File]::ReadAllText($menuPath)
$app = [System.IO.File]::ReadAllText($appPath)
if ($app.Contains('path="/mail/compose"')) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }
$old = 'window.location.href = "mailto:";'
$route = '<Route path="/support" element={<SupportPage />} />'
if (-not $menu.Contains($old)) { Stop-Patch "Mail menu item not found" }
if (-not $app.Contains($route)) { Stop-Patch "Route anchor not found" }

$page = @'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import "./mailCompose.css";

const TABS = ["Message", "Insert", "Format text", "Draw", "Options"] as const;
const KEY = "mail-compose-draft";
const SIGN = "mail-compose-signature";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const b64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (c) => String.fromCharCode(c)).join(""));
const dataUrl = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(f); });
const cmd = (name: string, value?: string) => document.execCommand(name, false, value);

function Btn({ label, title, onClick }: { label: ReactNode; title: string; onClick: () => void }) {
  return <button type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{label}</button>;
}

export default function MailCompose() {
  const { user } = useCurrentUser();
  const body = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Message");
  const [fileMenu, setFileMenu] = useState(false);
  const [head, setHead] = useState({ to: "", cc: "", bcc: "", subject: "" });
  const [copies, setCopies] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [priority, setPriority] = useState("");
  const [draw, setDraw] = useState(false);
  const [pen, setPen] = useState("#111827");
  const [note, setNote] = useState("");

  useEffect(() => {
    document.title = "New mail";
    try {
      const d = JSON.parse(read(KEY) || "null");
      if (d) { setHead(d.head); setCopies(Boolean(d.head.cc || d.head.bcc)); if (body.current) body.current.innerHTML = d.html; }
    } catch { /* broken draft is ignored */ }
  }, []);

  const insert = (html: string) => { body.current?.focus(); cmd("insertHTML", html); };
  const save = () => setNote(write(KEY, JSON.stringify({ head, html: body.current?.innerHTML ?? "" })) ? "Draft saved (without attachments)" : "Draft could not be saved");

  const download = async () => {
    const mark = `mail-${Date.now()}`;
    const lines = ["X-Unsent: 1", `To: ${head.to}`, `Cc: ${head.cc}`, `Bcc: ${head.bcc}`, `Subject: =?UTF-8?B?${b64(head.subject)}?=`, ...(priority ? [`Importance: ${priority}`] : []), "MIME-Version: 1.0", `Content-Type: multipart/mixed; boundary="${mark}"`, "", `--${mark}`, "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", b64(body.current?.innerHTML ?? "")];
    for (const f of files) {
      const name = f.name.replace(/"/g, "");
      lines.push(`--${mark}`, `Content-Type: ${f.type || "application/octet-stream"}; name="${name}"`, "Content-Transfer-Encoding: base64", `Content-Disposition: attachment; filename="${name}"`, "", (await dataUrl(f)).split(",")[1] ?? "");
    }
    lines.push(`--${mark}--`);
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "message/rfc822" }));
    Object.assign(document.createElement("a"), { href: url, download: `${head.subject || "mail"}.eml` }).click();
    URL.revokeObjectURL(url);
  };

  const send = () => {
    if (files.length || body.current?.querySelector("img,table")) {
      void download();
      setNote("Downloaded .eml. Open it in Outlook and press Send.");
      return;
    }
    const q = [["cc", head.cc], ["bcc", head.bcc], ["subject", head.subject], ["body", body.current?.innerText ?? ""]].filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    window.location.href = `mailto:${encodeURIComponent(head.to)}?${q}`;
  };

  const attach = (accept: string, done: (list: File[]) => void) => {
    const input = Object.assign(document.createElement("input"), { type: "file", multiple: true, accept });
    input.onchange = () => done(Array.from(input.files ?? []));
    input.click();
  };
  const link = () => { const url = window.prompt("Link (https://...)")?.trim(); if (url && /^(https?:|mailto:)/i.test(url)) { body.current?.focus(); cmd("createLink", url); } };
  const signature = () => {
    let text = read(SIGN);
    if (!text) { text = window.prompt("Your signature") ?? ""; write(SIGN, text); }
    if (text) { body.current?.focus(); cmd("insertText", `\n${text}`); }
  };
  const check = () => setNote(!head.subject ? "Add a subject" : body.current?.querySelector("img:not([alt])") ? "An image has no description" : "No accessibility issues found");

  const point = (e: PointerEvent<HTMLCanvasElement>, start: boolean) => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const box = c.getBoundingClientRect();
    const x = (e.clientX - box.left) * (c.width / box.width);
    const y = (e.clientY - box.top) * (c.height / box.height);
    if (start) { c.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(x, y); }
    else if (e.buttons === 1) { ctx.strokeStyle = pen; ctx.lineWidth = pen.length > 7 ? 14 : 2.5; ctx.lineCap = "round"; ctx.lineTo(x, y); ctx.stroke(); }
  };

  const history = <><Btn title="Undo" label={"\u21B6"} onClick={() => cmd("undo")} /><Btn title="Redo" label={"\u21B7"} onClick={() => cmd("redo")} /></>;
  const fonts = <>
    <select aria-label="Font" defaultValue="Segoe UI" onChange={(e) => cmd("fontName", e.target.value)}>{["Segoe UI", "Arial", "Calibri", "Georgia", "Times New Roman", "Courier New"].map((f) => <option key={f}>{f}</option>)}</select>
    <select aria-label="Font size" defaultValue="3" onChange={(e) => cmd("fontSize", e.target.value)}>{[10, 13, 16, 18, 24, 32, 48].map((s, i) => <option key={s} value={i + 1}>{s}</option>)}</select>
    <Btn title="Bold" label={<b>B</b>} onClick={() => cmd("bold")} />
    <Btn title="Italic" label={<i>I</i>} onClick={() => cmd("italic")} />
    <Btn title="Underline" label={<u>U</u>} onClick={() => cmd("underline")} />
    <Btn title="Strikethrough" label={<s>S</s>} onClick={() => cmd("strikeThrough")} />
  </>;
  const extras = <>
    <Btn title="Attach file" label="Attach file" onClick={() => attach("", (l) => setFiles((f) => [...f, ...l]))} />
    <Btn title="Link" label="Link" onClick={link} />
    <Btn title="Signature" label="Signature" onClick={signature} />
  </>;

  const ribbon: Record<(typeof TABS)[number], ReactNode> = {
    Message: <>{history}{fonts}<Btn title="Bulleted list" label={"\u2022 List"} onClick={() => cmd("insertUnorderedList")} /><Btn title="Numbered list" label="1. List" onClick={() => cmd("insertOrderedList")} />{extras}</>,
    Insert: <>{extras}
      <Btn title="Pictures" label="Pictures" onClick={() => attach("image/*", async (l) => { for (const f of l) insert(`<img src="${await dataUrl(f)}" alt="" style="max-width:100%">`); })} />
      <Btn title="Emoji" label={"\u263A Emoji"} onClick={() => insert("\uD83D\uDE42")} />
      <Btn title="Table" label="Table" onClick={() => insert(`<table border="1" style="border-collapse:collapse;width:100%">${"<tr><td>&nbsp;</td><td></td><td></td></tr>".repeat(3)}</table><br>`)} />
    </>,
    "Format text": <>{history}{fonts}
      <label>Highlight <input type="color" defaultValue="#ffff00" onChange={(e) => cmd("hiliteColor", e.target.value)} /></label>
      <label>Color <input type="color" onChange={(e) => cmd("foreColor", e.target.value)} /></label>
      <Btn title="Superscript" label={<>x<sup>2</sup></>} onClick={() => cmd("superscript")} />
      <Btn title="Subscript" label={<>x<sub>2</sub></>} onClick={() => cmd("subscript")} />
      <Btn title="Clear formatting" label="Clear" onClick={() => cmd("removeFormat")} />
    </>,
    Draw: <>
      <Btn title="Drawing canvas" label={draw ? "Close canvas" : "Drawing canvas"} onClick={() => setDraw((v) => !v)} />
      {[["Black pen", "#111827"], ["Red pen", "#dc2626"], ["Blue pen", "#2563eb"], ["Highlighter", "#fde04788"], ["Eraser", "#ffffffff"]].map(([name, color]) => (
        <Btn key={name} title={name} label={<span className={`mc-pen${pen === color ? " is-on" : ""}`} style={{ background: color }} />} onClick={() => setPen(color)} />
      ))}
      {draw && <Btn title="Insert drawing" label="Insert drawing" onClick={() => { insert(`<img src="${canvas.current!.toDataURL()}" alt="Drawing" style="max-width:100%">`); setDraw(false); }} />}
    </>,
    Options: <>
      <Btn title="Check accessibility" label="Check accessibility" onClick={check} />
      <Btn title="High importance" label={priority === "High" ? "\u2713 High !" : "High !"} onClick={() => setPriority((p) => (p === "High" ? "" : "High"))} />
      <Btn title="Low importance" label={priority === "Low" ? "\u2713 Low" : "Low"} onClick={() => setPriority((p) => (p === "Low" ? "" : "Low"))} />
      <Btn title="Plain text" label="Plain text" onClick={() => { if (body.current) body.current.textContent = body.current.innerText; }} />
      <Btn title="Print" label="Print" onClick={() => window.print()} />
      <Btn title="Save draft" label="Save draft" onClick={save} />
      <Btn title="Download" label="Download" onClick={() => void download()} />
    </>,
  };

  const field = (key: keyof typeof head, label: string) => (
    <input aria-label={label} placeholder={label} value={head[key]} onChange={(e) => setHead((h) => ({ ...h, [key]: e.target.value }))} />
  );

  return (
    <div className="mc">
      <nav className="mc-tabs">
        <button type="button" aria-expanded={fileMenu} onClick={() => setFileMenu((v) => !v)}>File</button>
        {TABS.map((t) => <button key={t} type="button" className={tab === t ? "is-on" : ""} onClick={() => { setTab(t); setFileMenu(false); }}>{t}</button>)}
        {fileMenu && (
          <div className="mc-menu" onClick={() => setFileMenu(false)}>
            <button type="button" onClick={save}>Save draft</button>
            <button type="button" onClick={() => void download()}>Download</button>
            <button type="button" onClick={() => window.print()}>Print</button>
            <button type="button" onClick={() => { const t = window.prompt("Your signature", read(SIGN)); if (t !== null) write(SIGN, t); }}>Settings (signature)</button>
          </div>
        )}
      </nav>
      <div className="mc-ribbon">{ribbon[tab]}</div>
      <main className="mc-sheet">
        <div className="mc-row">
          <button type="button" className="mc-send" disabled={!head.to.trim()} onClick={send}>Send</button>
          {user?.email && <span>From: {user.email}</span>}
          <span role="status">{note}</span>
        </div>
        <div className="mc-row"><b>To</b>{field("to", "Recipients")}<button type="button" onClick={() => setCopies((v) => !v)}>Cc / Bcc</button></div>
        {copies && <><div className="mc-row"><b>Cc</b>{field("cc", "Cc")}</div><div className="mc-row"><b>Bcc</b>{field("bcc", "Bcc")}</div></>}
        <div className="mc-row">{field("subject", "Add a subject")}</div>
        {files.length > 0 && <div className="mc-row mc-files">{files.map((f, i) => <button key={i} type="button" title="Remove" onClick={() => setFiles((l) => l.filter((_, n) => n !== i))}>{f.name} {"\u00D7"}</button>)}</div>}
        {draw && <canvas ref={canvas} width={900} height={320} className="mc-canvas" onPointerDown={(e) => point(e, true)} onPointerMove={(e) => point(e, false)} />}
        <div ref={body} className="mc-body" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Message" />
      </main>
    </div>
  );
}
'@

$css = @'
.mc { display: flex; flex-direction: column; height: 100vh; background: #f5f5f5; font: 14px "Segoe UI", system-ui, sans-serif; color: #242424; }
.mc button { cursor: pointer; border-radius: 6px; padding: 6px 10px; }
.mc button:hover:not(:disabled) { background: #ebebeb; }
.mc-tabs { position: relative; display: flex; gap: 6px; padding: 8px 24px 6px; }
.mc-tabs > button.is-on { font-weight: 600; box-shadow: inset 0 -2px #0f6cbd; }
.mc-menu { position: absolute; top: 44px; left: 24px; z-index: 5; display: flex; flex-direction: column; min-width: 200px; padding: 4px; background: #fff; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.18); }
.mc .mc-menu button { text-align: left; }
.mc-ribbon { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0 24px 12px; padding: 6px 10px; background: #fff; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,.12); }
.mc-ribbon select { border: 1px solid #d1d1d1; border-radius: 6px; padding: 4px 8px; }
.mc-ribbon input[type="color"] { width: 26px; height: 22px; vertical-align: middle; }
.mc-pen { display: block; width: 16px; height: 16px; border-radius: 99px; border: 1px solid #999; }
.mc-pen.is-on { box-shadow: 0 0 0 2px #0f6cbd; }
.mc-sheet { flex: 1; display: flex; flex-direction: column; min-height: 0; margin: 0 24px 12px; padding: 8px 24px; background: #fff; border: 1px solid #e0e0e0; border-radius: 10px; overflow: auto; }
.mc-row { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid #e0e0e0; }
.mc-row input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; }
.mc .mc-send { background: #0f6cbd; color: #fff; padding: 8px 22px; }
.mc .mc-send:hover:not(:disabled) { background: #115ea3; }
.mc .mc-send:disabled { background: #f0f0f0; color: #bdbdbd; cursor: default; }
.mc-files { flex-wrap: wrap; }
.mc .mc-files button { border: 1px solid #d1d1d1; }
.mc-canvas { width: 100%; flex-shrink: 0; margin-top: 8px; border: 1px dashed #999; background: #fff; touch-action: none; cursor: crosshair; }
.mc-body { flex: 1; min-height: 200px; padding: 16px 0; outline: none; line-height: 1.5; }
.mc-body ul { list-style: disc; padding-left: 24px; }
.mc-body ol { list-style: decimal; padding-left: 24px; }
.mc-body a { color: #0f6cbd; text-decoration: underline; }
.mc-body td { border: 1px solid #999; padding: 4px 8px; }
@media print { .mc { height: auto; } .mc-tabs, .mc-ribbon, .mc-send { display: none !important; } .mc-sheet { border: 0; overflow: visible; } }
'@

$dir = Join-Path $src "pages\mail"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
[System.IO.File]::WriteAllText((Join-Path $dir "MailCompose.tsx"), $page + "`n", $utf8)
[System.IO.File]::WriteAllText((Join-Path $dir "mailCompose.css"), $css + "`n", $utf8)
[System.IO.File]::WriteAllText($menuPath, $menu.Replace($old, 'window.open("/app/mail/compose", "_blank", "noopener");'), $utf8)
$app = 'import MailCompose from "./pages/mail/MailCompose";' + "`n" + $app.Replace($route, $route + "`n" + '        <Route path="/mail/compose" element={<MailCompose />} />')
[System.IO.File]::WriteAllText($appPath, $app, $utf8)
Write-Host "DONE." -ForegroundColor Green
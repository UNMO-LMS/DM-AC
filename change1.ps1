# change9.ps1 - searchable time zone picker with Save (frontend only). Needs change8. Run from Code2.
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\dashboard"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
foreach ($n in "DriftTop.tsx", "drift.css") {
  $p = Join-Path $dir $n
  if (-not (Test-Path $p)) { throw "$n not found. Run this from the Code2 folder." }
  $files[$n] = [IO.File]::ReadAllText($p).Replace("`r`n", "`n")
}
function Swap($name, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($files[$name].Contains($new)) { return }
  if (-not $files[$name].Contains($old)) { throw "Anchor not found in $name (run change8.ps1 first). No file was changed." }
  $files[$name] = $files[$name].Replace($old, $new)
}

Swap "DriftTop.tsx" @'
        <select aria-label="Time zone" value={zone} onChange={(e) => pick(e.target.value)}>
          {options.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
        </select>
'@ @'
        <ZonePicker zone={zone} zones={options} onSave={pick} />
'@

if (-not $files["DriftTop.tsx"].Contains("function ZonePicker")) {
  Swap "DriftTop.tsx" @'
function Clock() {
'@ @'
const SHORT_NAMES: Record<string, string> = { GB: "uk britain england scotland wales", US: "usa america", AE: "uae emirates", SA: "ksa", KR: "korea" };

/** zone -> text to search: zone name plus the countries that use it */
function searchIndex(zones: string[]) {
  const text = new Map(zones.map((z) => [z, z.replace(/_/g, " ").toLowerCase()]));
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const a of letters) {
      for (const b of letters) {
        const code = a + b;
        const country = names.of(code);
        if (!country) continue;
        const locale = new Intl.Locale(`und-${code}`) as unknown as { getTimeZones?: () => string[]; timeZones?: string[] };
        for (const z of locale.getTimeZones?.() ?? locale.timeZones ?? []) {
          const have = text.get(z);
          if (have !== undefined) text.set(z, `${have} ${country.toLowerCase()} ${SHORT_NAMES[code] ?? ""}`);
        }
      }
    }
  } catch { /* older browser: search by zone name only */ }
  const london = text.get("Europe/London");
  if (london) text.set("Europe/London", `${london} uk united kingdom britain england`);
  return text;
}

function ZonePicker({ zone, zones, onSave }: { zone: string; zones: string[]; onSave: (z: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(zone);
  const [index, setIndex] = useState<Map<string, string>>(new Map());
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const toggle = () => {
    if (!open) {
      setDraft(zone);
      setQuery("");
      if (!index.size) setIndex(searchIndex(zones));
    }
    setOpen(!open);
  };
  const save = () => {
    onSave(draft);
    setOpen(false);
  };
  const q = query.trim().toLowerCase();
  // short words like "uk" must match a whole word, not the middle of "Ukraine"
  const hit = (text: string) => (q.length <= 3 ? ` ${text.replace(/\//g, " ")} `.includes(` ${q} `) : text.includes(q));
  const exact = q ? zones.filter((z) => hit(index.get(z) ?? "")) : zones;
  const found = q && !exact.length ? zones.filter((z) => (index.get(z) ?? "").includes(q)) : exact;
  return (
    <div className="dr-zone" ref={root} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <button type="button" className="dr-zone-btn" aria-expanded={open} aria-label={`Time zone: ${zone}`} onClick={toggle}>
        <span>{zone.split("/").pop()?.replace(/_/g, " ")}</span> &#9662;
      </button>
      {open && (
        <div className="dr-zone-pop">
          <input autoFocus aria-label="Search time zone" placeholder="Search city or country" value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && found.length) { onSave(found.includes(draft) ? draft : found[0]); setOpen(false); } }} />
          <ul>
            {found.map((z) => (
              <li key={z}><button type="button" aria-pressed={z === draft} onClick={() => setDraft(z)}>{z.replace(/_/g, " ")}</button></li>
            ))}
            {!found.length && <li className="dr-zone-none">No match</li>}
          </ul>
          <button type="button" className="dr-zone-save" onClick={save}>Save {draft.split("/").pop()?.replace(/_/g, " ")}</button>
        </div>
      )}
    </div>
  );
}

function Clock() {
'@
}

if (-not $files["drift.css"].Contains("/* change9 */")) {
  $files["drift.css"] += @'

/* change9 */
.dr .dr-clock { position: relative; z-index: 5; }
.dr-zone { position: relative; min-width: 0; }
.dr .dr-zone button { border: 0; cursor: pointer; font-family: inherit; }
.dr .dr-zone .dr-zone-btn { display: flex; align-items: center; gap: 4px; max-width: 8rem; padding: .3rem .6rem; border: 1px solid rgba(148, 163, 184, .35); border-radius: .75rem; background: #f8fafc; color: var(--ink); font-size: 11px; }
.dr-zone-btn span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dr-zone-pop { position: absolute; top: calc(100% + 6px); right: 0; z-index: 40; width: 15rem; padding: .5rem; border: 1px solid rgba(148, 163, 184, .3); border-radius: 1rem; background: #fff; box-shadow: 0 18px 40px -16px rgba(15, 23, 42, .35); }
.dr-zone-pop input { width: 100%; box-sizing: border-box; padding: .45rem .65rem; border: 1px solid rgba(148, 163, 184, .4); border-radius: .65rem; font-size: 12px; color: var(--ink); }
.dr-zone-pop ul { max-height: 12rem; overflow-y: auto; margin: .375rem 0; padding: 0; list-style: none; }
.dr .dr-zone-pop li button { width: 100%; padding: .4rem .5rem; border-radius: .5rem; background: none; color: var(--ink); text-align: left; font-size: 12px; }
.dr .dr-zone-pop li button:hover { background: var(--t0); }
.dr .dr-zone-pop li button[aria-pressed="true"] { background: var(--t0); font-weight: 700; }
.dr-zone-none { padding: .5rem; font-size: 12px; color: var(--muted); }
.dr .dr-zone .dr-zone-save { width: 100%; padding: .5rem; border-radius: .65rem; background: #17203a; color: #fff; font-size: 12px; font-weight: 600; }
'@.Replace("`r`n", "`n")
}

foreach ($n in $files.Keys) { [IO.File]::WriteAllText((Join-Path $dir $n), $files[$n], $utf8) }
Write-Host "Done: searchable time zone picker applied." -ForegroundColor Green
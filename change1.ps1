# change26.ps1 - Team Chat: click the chat name to open a right details panel (members, media, files).
# Frontend only. Run from the Code2 folder.
# Apply: .\change26.ps1     Undo: .\change26.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$comp = Join-Path $root "frontend\src\components\chat\GroupPanel.tsx"
$css = "frontend\src\components\chat\teamChat.css"

$steps = @(
@{ Name = "Header: nav import"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
import { useNavigate } from "react-router-dom";

'@); New = (Lf @'
// change26: navigate moved to GroupPanel

'@) },
@{ Name = "Header: avatar import"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

'@); New = (Lf @'
// change26: member list moved to GroupPanel

'@) },
@{ Name = "Header: navigate"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
  const navigate = useNavigate();

'@); New = (Lf @'
  // change26: no navigation here

'@) },
@{ Name = "Header: hover state"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
  const [hovered, setHovered] = useState(false);

'@); New = (Lf @'
  // change26: hover list removed

'@) },
@{ Name = "Header: click to open"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}

'@); New = (Lf @'
        role={onTogglePanel ? "button" : undefined}
        tabIndex={onTogglePanel ? 0 : undefined}
        title={onTogglePanel ? "Show details" : undefined}
        onClick={onTogglePanel}
        onKeyDown={(e) => e.key === "Enter" && onTogglePanel?.()}

'@) },
@{ Name = "Header: remove hover list"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
        {/* Hover members dropdown list (Only for Group conversations) */}
        {hovered && isGroup && participants && participants.length > 0 && (
          <div className="tc-pop absolute top-[100%] left-0 pt-2 z-[999]">
            <div className="w-64 bg-white border border-[var(--tc-divider)] rounded-2xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.1)] p-3.5 max-h-[290px] overflow-y-auto">
              <p className="text-[length:var(--tc-text-small)] font-bold text-[var(--tc-muted)] tracking-wider mb-2 px-1 select-none">
                MEMBERS ({participants.length})
              </p>
              <div className="divide-y divide-[var(--tc-divider)]">
                {participants.map((p) => (
                  <div
                    key={p.userId}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/employees/${p.userId}`);
                    }}
                    className="flex items-center gap-2.5 px-2 py-1.5 hover:bg-[var(--tc-hover)] rounded-lg transition-colors cursor-pointer"
                  >
                    <EmployeeAvatar
                      name={p.fullName}
                      avatarUrl={p.profileImage}
                      avatarPresetId={p.avatarPresetId}
                      size="xs"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[length:var(--tc-text-body)] font-semibold text-[var(--tc-heading)] truncate">{p.fullName}</p>
                      <p className="text-[length:var(--tc-text-small)] text-[var(--tc-muted)] capitalize truncate">{p.role || "member"}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

'@); New = (Lf @'
        {/* change26: members are in the right panel */}

'@) },
@{ Name = "Header: remove info button"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
        {isGroup && action("Conversation information", <Info {...glyph} />, () => setHovered((v) => !v))}

'@); New = (Lf @'
        {/* change26: info button replaced by panel button */}

'@) },
@{ Name = "Shell: import"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
import { ContactPanel } from "./ContactPanel";

'@); New = (Lf @'
import { ContactPanel } from "./ContactPanel";
import { GroupPanel } from "./GroupPanel";

'@) },
@{ Name = "Shell: panel for groups"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
const showPanel = !isFloating && isDirect && panelOpen;
'@); New = (Lf @'
const showPanel = !isFloating && Boolean(activeConversation) && panelOpen;
'@) },
@{ Name = "Shell: toggle for all"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
onTogglePanel={isDirect ? () => setPanelOpen((v) => !v) : undefined}
'@); New = (Lf @'
onTogglePanel={() => setPanelOpen((v) => !v)}
'@) },
@{ Name = "Shell: render"; File = "frontend\src\components\chat\ChatShell.tsx"; Old = (Lf @'
{showPanel && <ContactPanel onClose={() => setPanelOpen(false)} />}
'@); New = (Lf @'
{showPanel && (isDirect ? <ContactPanel onClose={() => setPanelOpen(false)} /> : <GroupPanel onClose={() => setPanelOpen(false)} />)}
'@) }
)
$component = (Lf @'
import React from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Mic, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { isUserOnline } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { ConversationAvatar } from "./ConversationAvatar";
import { fileUrl } from "./attachments";
import { useHidden } from "./hiddenMessages";
import { uniquePeople } from "./uniquePeople";

const heading = "flex items-center justify-between mb-2 text-[length:var(--tc-text-meta)] font-medium uppercase text-[var(--tc-muted)]";
const empty = "m-0 text-[length:var(--tc-text-small)] text-[var(--tc-subtle)]";

export const GroupPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const { activeConversation, messages, participants, currentUserId } = useChat();
  const hidden = useHidden(currentUserId);
  if (!activeConversation) return null;

  const members = uniquePeople(participants).filter((p) => String(p.userId) !== String(currentUserId));
  const all = messages.filter((m) => !hidden.has(m.id)).flatMap((m) => m.attachments.map((a) => ({ ...a, key: `${m.id}-${a.url}` }))).reverse();
  const images = all.filter((a) => a.mimeType?.startsWith("image/"));
  const voice = all.filter((a) => a.mimeType?.startsWith("audio/"));
  const files = all.filter((a) => !images.includes(a) && !voice.includes(a));
  const rows = [
    { title: "Files", list: files, Icon: FileText },
    { title: "Voice messages", list: voice, Icon: Mic },
  ];

  return (
    <aside aria-label="Group information" className="tc-panel tc-group absolute inset-y-0 right-0 z-30 w-full sm:w-[260px] lg:static lg:z-auto lg:w-[240px] shrink-0 flex flex-col min-h-0 border-l border-[var(--tc-border)] overflow-y-auto tc-scroll pb-24">
      <div className="relative flex flex-col items-center gap-1.5 px-4 pt-5 pb-4">
        <button type="button" onClick={onClose} aria-label="Close group information" className="absolute right-2 top-2 p-1 rounded-md hover:bg-[#fadadd]">
          <X className="w-3.5 h-3.5" />
        </button>
        <span className="scale-[1.7] my-3">
          <ConversationAvatar conversation={activeConversation} size={34} />
        </span>
        <div className="text-[length:var(--tc-text-title)] font-bold text-[var(--tc-heading)] text-center">{activeConversation.displayName}</div>
        <div className="text-[length:var(--tc-text-small)] text-[var(--tc-muted)]">Group · {members.length + 1} members</div>
      </div>

      <section className="tc-card">
        <div className={heading}><span>Members</span><span>{members.length + 1}</span></div>
        <p className="m-0 py-1 text-[length:var(--tc-text-small)] font-semibold">You</p>
        {members.map((p) => (
          <button key={p.userId} type="button" onClick={() => navigate(`/employees/${p.userId}`)} className="w-full flex items-center gap-2 py-1.5 px-1 rounded-lg text-left hover:bg-[#fff5f5]">
            <ChatAvatar name={p.fullName} src={p.profileImage} avatarPresetId={p.avatarPresetId} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[length:var(--tc-text-small)] font-semibold text-[var(--tc-heading)]">{p.fullName}</span>
              <span className="block truncate capitalize text-[length:var(--tc-text-meta)] text-[var(--tc-muted)]">{p.role || "member"}</span>
            </span>
            {isUserOnline(p.lastSeenAt) && <span className="w-2 h-2 rounded-full bg-[var(--tc-online)]" title="Online" />}
          </button>
        ))}
      </section>

      <section className="tc-card">
        <div className={heading}><span>Media</span><span>{images.length}</span></div>
        {images.length === 0 && <p className={empty}>No photos shared yet</p>}
        <div className="grid grid-cols-3 gap-1">
          {images.map((a) => (
            <a key={a.key} href={fileUrl(a.url)} target="_blank" rel="noreferrer" title={a.fileName}>
              <img src={fileUrl(a.url)} alt={a.fileName} className="w-full aspect-square object-cover rounded-md" />
            </a>
          ))}
        </div>
      </section>

      {rows.map(({ title, list, Icon }) => (
        <section key={title} className="tc-card">
          <div className={heading}><span>{title}</span><span>{list.length}</span></div>
          {list.length === 0 && <p className={empty}>Nothing shared yet</p>}
          {list.map((a) => (
            <a key={a.key} href={fileUrl(a.url)} target="_blank" rel="noreferrer" className="flex items-center gap-2 py-1 px-1 rounded-md hover:bg-[#fff5f5]">
              <Icon className="w-[13px] h-[13px] shrink-0 text-[var(--tc-primary)]" />
              <span className="truncate text-[length:var(--tc-text-meta)] font-semibold text-[var(--tc-text)]">{a.fileName}</span>
            </a>
          ))}
        </section>
      ))}
    </aside>
  );
};

'@)
$style = (Lf @'

/* Group details panel */
.tc-root .tc-panel.tc-group { background: #fff5f5; }
.tc-group .tc-card { flex-shrink: 0; margin: 0 8px 8px; padding: 10px; background: #fff; border: 1px solid #fadadd; border-radius: 12px; }

'@)

if (-not $Undo -and (Test-Path $comp)) { Write-Host "change26 is already applied." -ForegroundColor Yellow; return }
if ($Undo -and -not (Test-Path $comp)) { Write-Host "change26 is not applied." -ForegroundColor Yellow; return }

$content = @{}; $crlf = @{}
foreach ($f in @($steps | ForEach-Object { $_.File }) + $css | Select-Object -Unique) {
    $path = Join-Path $root $f
    if (-not (Test-Path $path)) { throw "Not found: $f. Run this from the Code2 folder. Nothing was changed." }
    $raw = [System.IO.File]::ReadAllText($path)
    $crlf[$f] = $raw.Contains("`r`n")
    $content[$f] = Lf $raw
}
foreach ($s in $steps) {
    if ($Undo) { $from = $s.New; $to = $s.Old } else { $from = $s.Old; $to = $s.New }
    if (-not $content[$s.File].Contains($from)) { throw "Step '$($s.Name)' did not match. Nothing was changed." }
    $content[$s.File] = $content[$s.File].Replace($from, $to)
    Write-Host "  ok  $($s.Name)"
}
if ($Undo) { $content[$css] = $content[$css].Replace($style, "") } else { $content[$css] = $content[$css] + $style }

foreach ($f in @($content.Keys)) {
    $out = $content[$f]
    if ($crlf[$f]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $f), $out, $utf8)
}
if ($Undo) { Remove-Item $comp; Write-Host "change26 undone." -ForegroundColor Yellow }
else { [System.IO.File]::WriteAllText($comp, $component, $utf8); Write-Host "change26 applied." -ForegroundColor Green }
# change23.ps1 - Team Chat: Delete Media, Delete Chat and Delete All Chats, each with confirmation.
# Frontend only. Run from the Code2 folder.
# Apply: .\change23.ps1     Undo: .\change23.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$backup = Join-Path $root ".change23-backup"
$newFile = "frontend\src\components\chat\bulkDelete.ts"
$css = "frontend\src\components\chat\teamChat.css"
$files = @("frontend\src\components\chat\ChatHeader.tsx", "frontend\src\components\chat\ContactPanel.tsx", $css)

if ($Undo) {
    if (-not (Test-Path $backup)) { throw "No backup found. Nothing to undo." }
    foreach ($f in $files) { Copy-Item (Join-Path $backup (Split-Path $f -Leaf)) (Join-Path $root $f) -Force }
    Remove-Item (Join-Path $root $newFile) -ErrorAction SilentlyContinue
    Remove-Item $backup -Recurse -Force
    Write-Host "change23 undone." -ForegroundColor Yellow
    return
}
if (Test-Path (Join-Path $root $newFile)) { Write-Host "change23 is already applied." -ForegroundColor Yellow; return }

$steps = @(
@{ Name = "Header: icons"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
Trash2, UserPlus, X, Search }
'@); New = (Lf @'
Trash2, UserPlus, X, Search, ImageOff, MessagesSquare }
'@) },
@{ Name = "Header: imports"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
import { SelectionBar } from "./SelectionBar";

'@); New = (Lf @'
import { SelectionBar } from "./SelectionBar";
import { deleteAllRooms, deleteRoomMedia } from "./bulkDelete";
import toast from "react-hot-toast";

'@) },
@{ Name = "Header: context"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
refreshConversations, leaveRoom } = useChat();
'@); New = (Lf @'
refreshConversations, leaveRoom, allConversations, currentUserId, selectConversation } = useChat();
'@) },
@{ Name = "Header: confirm helper"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
  const glyph = {
'@); New = (Lf @'
  const confirmDelete = (title: string, content: string, okText: string, onOk: () => unknown) => {
    void modal.confirm({
      title,
      content,
      okText,
      className: "tc-confirm",
      okButtonProps: { danger: true, type: "primary" },
      onOk,
      getContainer: onCloseFloating ? false : undefined,
    });
  };

  const removeMedia = async (roomId: string) => {
    try {
      const count = await deleteRoomMedia(roomId, currentUserId);
      toast.success(count ? `Media removed from ${count} message${count === 1 ? "" : "s"}` : "No media in this chat");
    } catch {
      toast.error("Could not delete all media. Please try again.");
    }
  };

  const removeAll = async () => {
    const failed = await deleteAllRooms(allConversations.map((c) => c.id));
    void selectConversation(null);
    await refreshConversations();
    if (failed) toast.error(`${failed} chat${failed === 1 ? "" : "s"} could not be deleted`);
    else toast.success("All chats deleted");
  };

  const glyph = {
'@) },
@{ Name = "Header: menu"; File = "frontend\src\components\chat\ChatHeader.tsx"; Old = (Lf @'
              {
                key: "leave",
                danger: true,
                label: isGroup ? "Leave Group" : "Delete Chat",
                icon: <Trash2 className="w-3.5 h-3.5" />,
                onClick: () => {
                  void modal.confirm({
                    title: isGroup ? "Are you sure you want to leave this group?" : "Are you sure you want to delete this chat?",
                    okText: isGroup ? "Leave" : "Delete",
                    okButtonProps: { danger: true },
                    onOk: () => leaveRoom(activeConversation.id),
                    getContainer: onCloseFloating ? false : undefined,
                  });
                },
              },

'@); New = (Lf @'
              {
                key: "media",
                label: "Delete Media",
                icon: <ImageOff className="w-3.5 h-3.5" />,
                onClick: () =>
                  confirmDelete(
                    "Delete all media in this chat?",
                    "Photos, files and voice messages (with their captions) will be hidden for you on this browser. Others can still see them.",
                    "Delete Media",
                    () => removeMedia(activeConversation.id),
                  ),
              },
              {
                key: "leave",
                danger: true,
                label: isGroup ? "Leave Group" : "Delete Chat",
                icon: <Trash2 className="w-3.5 h-3.5" />,
                onClick: () =>
                  confirmDelete(
                    isGroup ? "Leave this group?" : "Delete this chat?",
                    isGroup ? "You will stop receiving its messages." : "It will be removed from your chat list.",
                    isGroup ? "Leave" : "Delete",
                    () => leaveRoom(activeConversation.id),
                  ),
              },
              { type: "divider" as const },
              {
                key: "delete-all",
                danger: true,
                label: "Delete All Chats",
                icon: <MessagesSquare className="w-3.5 h-3.5" />,
                onClick: () =>
                  confirmDelete(
                    `Delete all ${allConversations.length} chats?`,
                    "Every direct chat will be removed and you will leave every group. This cannot be undone.",
                    "Delete All",
                    removeAll,
                  ),
              },

'@) },
@{ Name = "Panel: import"; File = "frontend\src\components\chat\ContactPanel.tsx"; Old = (Lf @'
import { uniquePeople } from "./uniquePeople";

'@); New = (Lf @'
import { uniquePeople } from "./uniquePeople";
import { useHidden } from "./hiddenMessages";

'@) },
@{ Name = "Panel: hidden set"; File = "frontend\src\components\chat\ContactPanel.tsx"; Old = (Lf @'
participants, selectConversation } = useChat();

'@); New = (Lf @'
participants, selectConversation, currentUserId } = useChat();
  const hidden = useHidden(currentUserId);

'@) },
@{ Name = "Panel: filter media"; File = "frontend\src\components\chat\ContactPanel.tsx"; Old = (Lf @'
const files = messages.flatMap(
'@); New = (Lf @'
const files = messages.filter((m) => !hidden.has(m.id)).flatMap(
'@) }
)
$newContent = (Lf @'
import { machineChatService } from "../../api/machineChatService";
import { hideForMe } from "./hiddenMessages";

/** Hides every message that has an attachment, for this user in this browser. The server copy is not touched. */
export async function deleteRoomMedia(roomId: string, userId: unknown): Promise<number> {
  let before: string | undefined;
  let count = 0;
  for (;;) {
    const { messages, hasMore } = await machineChatService.getMessages(roomId, { before, limit: 100 });
    for (const m of messages) {
      if (m.attachments.length === 0) continue;
      hideForMe(userId, m.id);
      count += 1;
    }
    const oldest = messages.map((m) => m.createdAt).sort()[0];
    if (!hasMore || !oldest || oldest === before) return count;
    before = oldest;
  }
}

/** Removes the user from every room. Returns how many rooms failed. */
export async function deleteAllRooms(roomIds: string[]): Promise<number> {
  const results = await Promise.allSettled(roomIds.map(async (id) => machineChatService.leaveRoom(id)));
  return results.filter((r) => r.status === "rejected").length;
}

'@)
$cssBlock = (Lf @'

/* Delete menu and confirm dialog: soft red theme */
.tc-menu .ant-dropdown-menu { background: #fff5f5; border: 1px solid #fadadd; }
.tc-menu .ant-dropdown-menu-item:not(.ant-dropdown-menu-item-danger):hover { background: #fadadd; }
.tc-menu .ant-dropdown-menu-item-danger:hover { background: #fadadd !important; color: #a8101c !important; }
.tc-menu .ant-dropdown-menu-item-divider { background: #fadadd; }
.tc-confirm :is(.ant-modal-content, .ant-modal-container) { background: #fff5f5; border: 1px solid #fadadd; }
.tc-confirm .ant-btn-default { background: #fff; border-color: #fadadd; }
.tc-confirm .ant-btn-default:hover { background: #fadadd !important; border-color: #fadadd !important; color: #a8101c !important; }

'@)

# Prepare everything in memory; write only if every step matches.
$content = @{}; $crlf = @{}
foreach ($f in $files) {
    $path = Join-Path $root $f
    if (-not (Test-Path $path)) { throw "Not found: $f. Run this from the Code2 folder. Nothing was changed." }
    $raw = [System.IO.File]::ReadAllText($path)
    $crlf[$f] = $raw.Contains("`r`n")
    $content[$f] = Lf $raw
}
foreach ($s in $steps) {
    $text = $content[$s.File]
    $i = $text.IndexOf($s.Old, [System.StringComparison]::Ordinal)
    if ($i -lt 0) { throw "Step '$($s.Name)' did not match. Nothing was changed." }
    $content[$s.File] = $text.Substring(0, $i) + $s.New + $text.Substring($i + $s.Old.Length)
    Write-Host "  ok  $($s.Name)"
}
$content[$css] = $content[$css] + $cssBlock

New-Item -ItemType Directory -Path $backup -Force | Out-Null
foreach ($f in $files) {
    Copy-Item (Join-Path $root $f) (Join-Path $backup (Split-Path $f -Leaf)) -Force
    $out = $content[$f]
    if ($crlf[$f]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $f), $out, $utf8)
}
[System.IO.File]::WriteAllText((Join-Path $root $newFile), $newContent, $utf8)
Write-Host "change23 applied." -ForegroundColor Green
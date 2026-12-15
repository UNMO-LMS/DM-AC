# change4.ps1 - Quotation Comments: Reply UX improvements
#
#   1. "Replying to comment" ki jagah "Replying to <user ka naam>"
#   2. Cancel (cross) icon ab "Replying to" se PEHLE
#   3. "Submit" ki jagah "Send Comment" (reply par "Send Reply")
#   4. Reply dabate hi cursor input ma (focus) + input screen ma scroll
#   5. "Hide replies / View replies" par smooth dropdown animation (height + fade + arrow rotate)
#   6. "You" ki jagah apna naam (Admin / username)
#   7. @ list ma users ke avatars (baqi jagah jaise)
#   8. @ list khulte waqt animation (list slide-up + items stagger)
#
# Module wise:
#   MODULE 1  CommentPanel/CommentInput.tsx : replyToName, submitLabel, focusSignal (naye optional props)
#   MODULE 2  CommentPanel/CommentThread.tsx: replies ka animated expand/collapse
#   MODULE 3  CommentPanel/index.tsx        : reply target ka naam, labels, focus signal, apna naam, mention avatars
#   MODULE 4  CommentPanel/types.ts         : MentionUser ma avatarUrl / avatarPresetId
#
# Zaroori: change1, change2, change3 pehle apply ho chuki hon.
# Sirf frontend. Backend untouched.
# Run (Code2 / Staging folder se, jahan 'frontend' hai):  .\change4.ps1   (dobara run karna safe)
# Backup: .change-backups\change4\<file>  (na chahiye to:  .\change4.ps1 -NoBackup)
# Agar kisi file ka koi bhi step fail ho to us file ma KUCH nahi likha jata (half patch nahi).
# Is script mein sirf ASCII hai.
param([switch]$NoBackup)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$src  = Join-Path $root 'frontend\src'
if (-not (Test-Path $src)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

$script:t  = ''
$script:ok = $true

function Norm([string]$s) { return $s.Replace("`r`n", "`n").TrimEnd("`n") }

# Exact (literal) replace: Old text file ma bilkul 1 baar milna chahiye
function Apply-Literal {
  param([string]$Name, [string]$Old, [string]$New)
  $o = Norm $Old
  $n = Norm $New
  $i = $script:t.IndexOf($o, [System.StringComparison]::Ordinal)
  if ($i -lt 0) {
    Write-Host "  [FAIL] $Name (nahi mila)"
    $script:ok = $false
    return
  }
  $j = $script:t.IndexOf($o, $i + $o.Length, [System.StringComparison]::Ordinal)
  if ($j -ge 0) {
    Write-Host "  [FAIL] $Name (1 se zyada jagah mila)"
    $script:ok = $false
    return
  }
  $script:t = $script:t.Substring(0, $i) + $n + $script:t.Substring($i + $o.Length)
  Write-Host "  [ok]   $Name"
}

function Patch-File {
  param([string]$Title, [string]$Rel, [string]$Marker, [scriptblock]$Steps)
  Write-Host ""
  Write-Host $Title
  $path = Join-Path $src $Rel
  if (-not (Test-Path $path)) { Write-Host "  [skip] file nahi mili: $Rel"; return }
  $raw  = [System.IO.File]::ReadAllText($path, $utf8)
  $crlf = $raw.Contains("`r`n")
  $script:t = $raw.Replace("`r`n", "`n")
  if ($script:t.Contains($Marker)) { Write-Host "  [skip] already applied"; return }
  $script:ok = $true
  & $Steps
  if (-not $script:ok) { Write-Host "  [ABORT] $Rel ma kuch nahi likha (file pehle se badli hui hai)"; return }
  $out = $script:t
  if ($crlf) { $out = $out.Replace("`n", "`r`n") }
  if (-not $NoBackup) {
    $bakDir = Join-Path $root '.change-backups\change4'
    if (-not (Test-Path $bakDir)) { New-Item -ItemType Directory -Path $bakDir -Force | Out-Null }
    $bak = Join-Path $bakDir ([System.IO.Path]::GetFileName($path))
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $path -Destination $bak }
  }
  [System.IO.File]::WriteAllText($path, $out, $utf8)
  Write-Host "  [saved] $Rel"
}

# ---- Pehle check: change3 lag chuki hai? ----
$cpIndex = Join-Path $src 'components\ui\CommentPanel\index.tsx'
if (-not (Test-Path $cpIndex) -or -not ([System.IO.File]::ReadAllText($cpIndex, $utf8)).Contains('richSidebar')) {
  throw "CommentPanel ma richSidebar nahi mila. Pehle change3.ps1 chalao."
}

# =====================================================================
# MODULE 1 - CommentInput.tsx
# =====================================================================
$A1_old = @'
  onCancelReply?: () => void;
'@
$A1_new = @'
  onCancelReply?: () => void;
  /** change4: "Replying to <naam>" banner (cross icon pehle) */
  replyToName?: string;
  /** change4: submit button ka text (default: Submit / Reply) */
  submitLabel?: string;
  /** change4: value badalte hi editor ma focus + cursor end ma */
  focusSignal?: string | number | null;
'@

$A2_old = @'
  replyingTo = false,
  onCancelReply,
  placeholder = "Add comment...",
'@
$A2_new = @'
  replyingTo = false,
  onCancelReply,
  replyToName,
  submitLabel,
  focusSignal,
  placeholder = "Add comment...",
'@

$A3_old = @'
  const isEmpty = plainText(value).trim() === "";
'@
$A3_new = @'
  // change4: Reply dabane par cursor editor ma chala jaye
  useEffect(() => {
    if (focusSignal == null) return;
    const timer = window.setTimeout(() => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [focusSignal]);

  const isEmpty = plainText(value).trim() === "";
'@

$A4_old = @'
      {replyingTo && (
        <div
          style={{
            fontSize: 11,
'@
$A4_new = @'
      {replyingTo && replyToName && (
        <div
          style={{
            fontSize: 12,
            color: "#A00000",
            marginBottom: 6,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <button
            type="button"
            onClick={onCancelReply}
            title="Cancel reply"
            aria-label="Cancel reply"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 18,
              height: 18,
              padding: 0,
              borderRadius: 999,
              background: "#F3F4F6",
              border: "none",
              cursor: "pointer",
              color: "#6B7280",
            }}
          >
            <X size={12} />
          </button>
          <span>
            Replying to <strong style={{ fontWeight: 600 }}>{replyToName}</strong>
          </span>
        </div>
      )}
      {replyingTo && !replyToName && (
        <div
          style={{
            fontSize: 11,
'@

$A5_old = @'
            {replyingTo ? "Reply" : "Submit"}
'@
$A5_new = @'
            {submitLabel ?? (replyingTo ? "Reply" : "Submit")}
'@

$A6_old = @'
import { useRef, useState, useEffect } from "react";
'@
$A6_new = @'
import { useRef, useState, useEffect } from "react";
import { EmployeeAvatar } from "../../shared/EmployeeAvatar";
'@

$A7_old = @'
                designation: u.designation || u.jobTitle || u.role,
              }))
'@
$A7_new = @'
                designation: u.designation || u.jobTitle || u.role,
                avatarUrl: u.profileImage || u.avatarUrl || null,
                avatarPresetId: u.avatarPresetId || null,
              }))
'@

$A8_old = @'
              boxShadow: "0 8px 24px rgba(0,0,0,0.1)",
              overflow: "hidden",
              maxHeight: 220,
'@
$A8_new = @'
              boxShadow: "0 8px 24px rgba(0,0,0,0.1)",
              overflow: "hidden",
              animation: "cmtMentionIn 160ms ease-out",
              transformOrigin: "bottom center",
              maxHeight: 220,
'@

$A9_old = @'
            {filteredMentions.map((u) => (
'@
$A9_new = @'
            <style>{`@keyframes cmtMentionIn{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}@keyframes cmtMentionItemIn{from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:none}}`}</style>
            {filteredMentions.map((u, mi) => (
'@

$A10_old = @'
                  cursor: "pointer",
                  padding: "8px 12px",
'@
$A10_new = @'
                  cursor: "pointer",
                  padding: "8px 12px",
                  animation: "cmtMentionItemIn 180ms ease-out both",
                  animationDelay: `${mi * 28}ms`,
'@

$A11_old = @'
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: "#A00000",
                    color: "white",
                    fontSize: 11,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {u.name.slice(0, 2).toUpperCase()}
                </span>
'@
$A11_new = @'
                <EmployeeAvatar
                  name={u.name}
                  avatarUrl={u.avatarUrl}
                  avatarPresetId={u.avatarPresetId}
                  size="sm"
                  className="border border-gray-100 shrink-0"
                />
'@

Patch-File 'MODULE 1: CommentPanel/CommentInput.tsx (reply banner, label, focus)' 'components\ui\CommentPanel\CommentInput.tsx' 'focusSignal' {
  Apply-Literal 'A1 props: replyToName, submitLabel, focusSignal' $A1_old $A1_new
  Apply-Literal 'A2 destructure' $A2_old $A2_new
  Apply-Literal 'A3 focus effect (cursor input ma)' $A3_old $A3_new
  Apply-Literal 'A4 banner: cross icon pehle + user ka naam' $A4_old $A4_new
  Apply-Literal 'A5 button label' $A5_old $A5_new
  Apply-Literal 'A6 import EmployeeAvatar' $A6_old $A6_new
  Apply-Literal 'A7 fallback users: avatar fields' $A7_old $A7_new
  Apply-Literal 'A8 @ list: open animation' $A8_old $A8_new
  Apply-Literal 'A9 @ list: items stagger + keyframes' $A9_old $A9_new
  Apply-Literal 'A10 @ list item: animation' $A10_old $A10_new
  Apply-Literal 'A11 @ list: avatar (baqi jagah jaisa)' $A11_old $A11_new
}

# =====================================================================
# MODULE 2 - CommentThread.tsx (animated Hide/View replies)
# =====================================================================
$B1_old = @'
import { ThumbsUp, ThumbsDown, ChevronDown, ChevronUp, Reply as ReplyIcon, FileText } from "lucide-react";
'@
$B1_new = @'
import { ThumbsUp, ThumbsDown, ChevronDown, Reply as ReplyIcon, FileText } from "lucide-react";
'@

$B2_old = @'
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
'@
$B2_new = @'
              <ChevronDown
                size={14}
                style={{
                  transition: "transform 280ms ease",
                  transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                }}
              />
'@

$B3_old = @'
        {hasReplies && expanded && (
          <div
            style={{
              marginTop: 12,
              paddingLeft: 16,
              borderLeft: "2px solid #F3F4F6",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {comment.replies.map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                onReact={onReact}
                onReply={onReply}
                mentionNames={mentionNames}
                enableReplies={enableReplies}
              />
            ))}
          </div>
        )}
'@
$B3_new = @'
        {hasReplies && (
          <div
            aria-hidden={!expanded}
            style={{
              display: "grid",
              gridTemplateRows: expanded ? "1fr" : "0fr",
              opacity: expanded ? 1 : 0,
              visibility: expanded ? "visible" : "hidden",
              transition: `grid-template-rows 280ms ease, opacity 220ms ease, visibility 0s linear ${expanded ? 0 : 280}ms`,
            }}
          >
            <div style={{ overflow: "hidden", minHeight: 0 }}>
              <div
                style={{
                  marginTop: 12,
                  paddingLeft: 16,
                  borderLeft: "2px solid #F3F4F6",
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                {comment.replies.map((reply) => (
                  <CommentItem
                    key={reply.id}
                    comment={reply}
                    onReact={onReact}
                    onReply={onReply}
                    mentionNames={mentionNames}
                    enableReplies={enableReplies}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
'@

Patch-File 'MODULE 2: CommentPanel/CommentThread.tsx (animated replies dropdown)' 'components\ui\CommentPanel\CommentThread.tsx' 'gridTemplateRows' {
  Apply-Literal 'B1 import (ChevronUp hataya)' $B1_old $B1_new
  Apply-Literal 'B2 arrow rotate animation' $B2_old $B2_new
  Apply-Literal 'B3 replies expand/collapse animation' $B3_old $B3_new
}

# =====================================================================
# MODULE 3 - CommentPanel/index.tsx
# =====================================================================
$P1_old = @'
  const [replyingTo, setReplyingTo] = useState<string | number | null>(null);
'@
$P1_new = @'
  const [replyingTo, setReplyingTo] = useState<string | number | null>(null);
  const [replyFocusTick, setReplyFocusTick] = useState(0); // change4
'@

$P2_old = @'
  useEffect(() => {
    onCountChange?.(countAll(effectiveRaw.map(mapNode)));
'@
$P2_new = @'
  // change4: "Replying to <naam>" ke liye jis comment par reply ho raha hai uska author
  const replyTargetName = useMemo(() => {
    if (replyingTo == null) return "";
    const find = (list: CommentNode[]): CommentNode | undefined => {
      for (const n of list) {
        if (String(n.id) === String(replyingTo)) return n;
        const r = find(n.replies);
        if (r) return r;
      }
      return undefined;
    };
    const n = find(tree);
    return n ? n.authorRealName || n.authorName : "";
  }, [replyingTo, tree]);

  useEffect(() => {
    onCountChange?.(countAll(effectiveRaw.map(mapNode)));
'@

$P3_old = @'
              onReply={setReplyingTo}
              mentionNames={mentions.map((m) => m.name)}
              enableReplies={richSidebar || !isQuotation}
'@
$P3_new = @'
              onReply={(cid) => {
                setReplyingTo(cid);
                setReplyFocusTick((t) => t + 1);
              }}
              mentionNames={mentions.map((m) => m.name)}
              enableReplies={richSidebar || !isQuotation}
'@

$P4_old = @'
                placeholder="Write a reply..."
                onUploadFile={uploadFile}
                mentions={mentions}
                variant={isSidebar ? "sidebar" : "default"}
'@
$P4_new = @'
                placeholder="Write a reply..."
                onUploadFile={uploadFile}
                mentions={mentions}
                variant={isSidebar ? "sidebar" : "default"}
                replyToName={richSidebar ? replyTargetName : undefined}
                submitLabel={richSidebar ? "Send Reply" : undefined}
                focusSignal={richSidebar ? replyFocusTick : undefined}
'@

$P5_old = @'
                placeholder={`Comment as ${userName}...`}
                onUploadFile={uploadFile}
                mentions={mentions}
'@
$P5_new = @'
                placeholder={`Comment as ${userName}...`}
                onUploadFile={uploadFile}
                mentions={mentions}
                submitLabel={richSidebar ? "Send Comment" : undefined}
'@

$P6_old = @'
      const name = isMine ? "You" : cleanAuthorLabel;
'@
$P6_new = @'
      const name = isMine
        ? richSidebar && userName !== "You"
          ? userName
          : "You"
        : cleanAuthorLabel;
'@

$P7_old = @'
                designation: u.designation || u.jobTitle || u.role,
'@
$P7_new = @'
                designation: u.designation || u.jobTitle || u.role,
                avatarUrl: u.profileImage || u.avatarUrl || null,
                avatarPresetId: u.avatarPresetId || null,
'@

Patch-File 'MODULE 3: CommentPanel/index.tsx (reply naam, Send Comment, focus)' 'components\ui\CommentPanel\index.tsx' 'replyFocusTick' {
  Apply-Literal 'P1 state: replyFocusTick' $P1_old $P1_new
  Apply-Literal 'P2 replyTargetName' $P2_old $P2_new
  Apply-Literal 'P3 Reply click: focus tick' $P3_old $P3_new
  Apply-Literal 'P4 reply input props' $P4_old $P4_new
  Apply-Literal 'P5 main input: Send Comment' $P5_old $P5_new
  Apply-Literal 'P6 apna naam ("You" ki jagah)' $P6_old $P6_new
  Apply-Literal 'P7 @ list users: avatar fields' $P7_old $P7_new
}

# =====================================================================
# MODULE 4 - types.ts (MentionUser avatar)
# =====================================================================
$M1_old = @'
export interface MentionUser {
  id: number | string;
  name: string;
  designation?: string;
}
'@
$M1_new = @'
export interface MentionUser {
  id: number | string;
  name: string;
  designation?: string;
  /** change4: @ list ma avatar dikhane ke liye */
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
}
'@

Patch-File 'MODULE 4: CommentPanel/types.ts (MentionUser avatar)' 'components\ui\CommentPanel\types.ts' 'change4: @ list' {
  Apply-Literal 'M1 MentionUser: avatarUrl, avatarPresetId' $M1_old $M1_new
}

Write-Host ""
Write-Host "Done. Ab frontend refresh karo:"
Write-Host "  - Reply dabao -> cursor input ma, 'x  Replying to <naam>' (cross pehle)"
Write-Host "  - Button: Send Comment / Send Reply"
Write-Host "  - Hide/View replies: smooth dropdown animation"
Write-Host "  - Apna naam (Admin/username) 'You' ki jagah; @ list ma avatars + animation"
Write-Host "Type check (optional):  cd frontend ; npx tsc -b --noEmit"
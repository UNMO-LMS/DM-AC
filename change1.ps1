# change6.ps1 - Create Sales Order: Comments card ko Quotation jaisa banao
#
#   Sales Order ke Comments ma ab wohi sab:
#   1. Reply (threaded) + "Replying to <naam>" + "Send Comment / Send Reply"
#   2. Date + time (16 Dec 2026, 3:15 am) aur apna asli naam ("You" nahi)
#   3. @ mention (portal list, hover, Up/Down/Left/Right + Enter) - mentioned user ko notification
#   4. File / image attach (Create page par bhi; Sales Order save hote hi upload ho jati hai)
#   5. Delete (Create page ke draft comments): inline confirm "Yes, delete / Cancel"
#   6. Thumbs up / down pehle jaisa
#
#   NOTE: Sales Order ke backend ma comment DELETE ka route hi nahi hai, aur backend touch
#   nahi karna, is liye SAVED (Edit page) comments par Delete button nahi aayega.
#   Create page ke (abhi save nahi hue) comments delete ho jate hain.
#
# Module wise:
#   MODULE 1  CommentPanel/index.tsx       : Sales Order add ma reply marker + mention ids, delete gating
#   MODULE 2  salesOrders/SalesOrderForm.tsx : richSidebar + files, save ke baad replies/mentions/files post
#
# Zaroori: change1..change5 pehle apply ho chuki hon (change5 sab se zaroori).
# Sirf frontend. Backend / DB (mariadb, mariadb-data) untouched.
# Run (Code2 folder se):  .\change6.ps1   (dobara run karna safe)
# Backup: .change-backups\change6\<file>  (na chahiye to:  .\change6.ps1 -NoBackup)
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
    $bakDir = Join-Path $root '.change-backups\change6'
    if (-not (Test-Path $bakDir)) { New-Item -ItemType Directory -Path $bakDir -Force | Out-Null }
    $bak = Join-Path $bakDir ([System.IO.Path]::GetFileName($path))
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $path -Destination $bak }
  }
  [System.IO.File]::WriteAllText($path, $out, $utf8)
  Write-Host "  [saved] $Rel"
}



# ---- Pehle check: change5 lag chuki hai? ----
$cpIndex = Join-Path $src 'components\ui\CommentPanel\index.tsx'
if (-not (Test-Path $cpIndex) -or -not ([System.IO.File]::ReadAllText($cpIndex, $utf8)).Contains('handleDeleteComment')) {
  throw "CommentPanel ma change5 nahi mila. Pehle change5.ps1 chalao."
}


# =====================================================================
# MODULE 1 - CommentPanel/index.tsx
# =====================================================================

$V1_old = @'
        await api.post("/api/sales-order-comments/add", {
          sales_order_id: Number(entityId),
          comment: commentText,
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
'@

$V1_new = @'
        // change6: reply marker + mention ids Sales Order ke liye bhi
        await api.post("/api/sales-order-comments/add", {
          sales_order_id: Number(entityId),
          comment:
            richSidebar && parentCommentId != null
              ? `<span data-reply-to="${parentCommentId}"></span>${commentText}`
              : commentText,
          ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
'@

$V2_old = @'
onDelete={richSidebar && isQuotation && !readOnly ? handleDeleteComment : undefined}
'@

$V2_new = @'
onDelete={richSidebar && !readOnly && (isDraft || isQuotation) ? handleDeleteComment : undefined}
'@

Patch-File 'MODULE 1 - CommentPanel/index.tsx' 'components\ui\CommentPanel\index.tsx' 'change6:' {
  Apply-Literal "sales order add: reply marker + mention ids" $V1_old $V1_new
  Apply-Literal "delete allowed for draft (Sales Order create page) too" $V2_old $V2_new
}


# =====================================================================
# MODULE 2 - SalesOrderForm.tsx
# =====================================================================

$V3_old = @'
  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({}); // pendingReactions (change1)
'@

$V3_new = @'
  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({}); // pendingReactions (change1)
  const [pendingFiles, setPendingFiles] = useState<Record<number, File>>({}); // change6: draft comment files
'@

$V4_old = @'
    setNotes("");
    setPendingComments([]); setPendingReactions({});
    setPaymentTerms(isBlank ? "Internal" : "");
'@

$V4_new = @'
    setNotes("");
    setPendingComments([]); setPendingReactions({}); setPendingFiles({});
    setPaymentTerms(isBlank ? "Internal" : "");
'@

$V5_old = @'
        if (newId && pendingComments.length > 0) {
          for (let ci = 0; ci < pendingComments.length; ci++) {
            const trimmed = pendingComments[ci].trim();
            if (!trimmed) continue;
            try {
              const addRes = await api.post("/api/sales-order-comments/add", {
                sales_order_id: Number(newId),
                comment: trimmed,
              });
              // pendingReactions (change1): draft ke thumbs ab asli comment par lagao
              const newCommentId = addRes?.data?.comment?.id;
              const draftEmoji = pendingReactions[ci];
              if (newCommentId && draftEmoji) {
                await api.post("/api/internal-note-reactions/add", {
                  note_id: Number(newCommentId),
                  note_type: "sales_order",
                  emoji: draftEmoji,
                });
              }
            } catch {
              /* non-blocking */
            }
          }
          setPendingComments([]); setPendingReactions({});
        }
'@

$V5_new = @'
        if (newId && pendingComments.length > 0) {
          // change6: reply (draft index -> asli comment id), @mention ids, file upload, thumbs
          const draftIdToReal: Record<number, number> = {};
          for (let ci = 0; ci < pendingComments.length; ci++) {
            let trimmed = pendingComments[ci].trim();
            if (!trimmed) continue;
            try {
              const mentionMatch = /<span data-mention-ids="([\d,]*)"><\/span>/.exec(trimmed);
              const mentionIds = mentionMatch
                ? mentionMatch[1].split(",").map(Number).filter((n) => n > 0)
                : [];
              trimmed = trimmed.replace(/<span data-mention-ids="[\d,]*"><\/span>/g, "");
              trimmed = trimmed.replace(/data-reply-to="draft-(\d+)"/, (whole, n) =>
                draftIdToReal[Number(n)] ? `data-reply-to="${draftIdToReal[Number(n)]}"` : whole
              );
              let attachmentPath: string | undefined;
              const draftFile = pendingFiles[ci];
              if (draftFile) {
                try {
                  const fd = new FormData();
                  fd.append("sales_order_id", String(newId));
                  fd.append("file", draftFile);
                  const up = await api.post("/api/sales-order-comments/upload", fd);
                  if (up?.data?.ok && up.data.filePath) attachmentPath = up.data.filePath;
                } catch {
                  toast.error("Comment file upload failed");
                }
              }
              const addRes = await api.post("/api/sales-order-comments/add", {
                sales_order_id: Number(newId),
                comment: trimmed,
                ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
                ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
              });
              const newCommentId = addRes?.data?.comment?.id;
              if (newCommentId) draftIdToReal[ci] = Number(newCommentId);
              // pendingReactions (change1): draft ke thumbs ab asli comment par lagao
              const draftEmoji = pendingReactions[ci];
              if (newCommentId && draftEmoji) {
                await api.post("/api/internal-note-reactions/add", {
                  note_id: Number(newCommentId),
                  note_type: "sales_order",
                  emoji: draftEmoji,
                });
              }
            } catch {
              /* non-blocking */
            }
          }
          setPendingComments([]); setPendingReactions({}); setPendingFiles({});
        }
'@

$V6_old = @'
                                  onDraftReactionsChange={setPendingReactions}
                                />
'@

$V6_new = @'
                                  onDraftReactionsChange={setPendingReactions}
                                  richSidebar
                                  draftFiles={pendingFiles}
                                  onDraftFilesChange={setPendingFiles}
                                />
'@

Patch-File 'MODULE 2 - SalesOrderForm.tsx' 'pages\salesOrders\SalesOrderForm.tsx' 'change6:' {
  Apply-Literal "pendingFiles state" $V3_old $V3_new
  Apply-Literal "reset pendingFiles on blank form" $V4_old $V4_new
  Apply-Literal "save: replies / mentions / files after create" $V5_old $V5_new
  Apply-Literal "CommentPanel props" $V6_old $V6_new
}


Write-Host ""
Write-Host "change6 done. Frontend refresh karo."
Write-Host "Test: Create Sales Order > Comments > comment likho, @ dabao, reply, file attach, Delete."
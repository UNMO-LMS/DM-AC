# change1.ps1 - Sales Order: (1) CREATE page ka Comments card bilkul EDIT page jaisa
#                            (2) Like / Dislike (thumbs) EDIT aur CREATE dono ma
#
# Module wise:
#   MODULE 1  types.ts            : CommentPanel ko "draft mode" props (create page ke liye)
#   MODULE 2  CommentPanel/index  : draft mode (record ke baghair local comments) + sidebar ma thumbs
#   MODULE 3  SalesOrderForm.tsx  : Create page ma bhi CommentPanel; save hone par comments + reactions post
#
# Kaise kaam karta hai:
#   - Edit page: thumbs ab har comment ke neeche; click par backend ka maujooda
#     /api/internal-note-reactions/add use hota hai (backend ma koi change nahi).
#   - Create page: SO abhi save nahi hua, is liye comments + thumbs local (draft) rehte hain.
#     "Save" par pehle SO ban-ta hai, phir comments post hote hain, phir un ki reactions.
#   - Create page par file attach: order save hone ke baad (abhi toast aayega).
#
# Sirf frontend. Backend untouched.
# Run (Code2 folder se):  .\change1.ps1   (dobara run karna safe)
# Backup: <file>.bak-change1   (na chahiye to:  .\change1.ps1 -NoBackup)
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

function Apply-Step {
  param([string]$Name, [string]$Pattern, [scriptblock]$Eval, [int]$Expect = 1)
  $ms = [regex]::Matches($script:t, $Pattern)
  if ($ms.Count -lt 1 -or ($Expect -gt 0 -and $ms.Count -ne $Expect)) {
    Write-Host "  [FAIL] $Name (matches: $($ms.Count))"
    $script:ok = $false
    return
  }
  $script:t = [regex]::Replace($script:t, $Pattern, [System.Text.RegularExpressions.MatchEvaluator]$Eval)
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
    $bak = "$path.bak-change1"
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $path -Destination $bak }
  }
  [System.IO.File]::WriteAllText($path, $out, $utf8)
  Write-Host "  [saved] $Rel"
}

# =====================================================================
# MODULE 1 - types.ts
# =====================================================================
$typesProps = Norm @'

  /** draft-mode (change1): record abhi save nahi hua (Create page) - comments local rehte hain. */
  draftMode?: boolean;
  draftComments?: string[];
  onDraftCommentsChange?: (comments: string[]) => void;
  /** index -> emoji (thumbs up / down) */
  draftReactions?: Record<number, string>;
  onDraftReactionsChange?: (reactions: Record<number, string>) => void;
'@

Patch-File 'MODULE 1: CommentPanel/types.ts (draft mode props)' 'components\ui\CommentPanel\types.ts' 'draftMode?: boolean' {
  Apply-Step 'CommentPanelProps ma draft props' '(/\*\* If true, user cannot add new comments \(view only\)\. \*/\s*readOnly\?: boolean;)' {
    param($m) $m.Groups[1].Value + $typesProps
  }
}

# =====================================================================
# MODULE 2 - CommentPanel/index.tsx
# =====================================================================
$hdrBlock = Norm @'

import { ThumbsUp, ThumbsDown } from "lucide-react";

// draft-mode (change1)
const EMPTY_DRAFTS: string[] = [];
const THUMB_UP = "\uD83D\uDC4D";
const THUMB_DOWN = "\uD83D\uDC4E";
'@

$guardFetch = Norm @'

    if (isDraft) {
      // draft-mode (change1): record abhi bana nahi, server se kuch fetch nahi hoga
      setLoading(false);
      return;
    }
'@

$guardUpload = Norm @'

    if (isDraft) {
      toast.error("Save the order first to attach files");
      return null;
    }
'@

$draftPost = Norm @'

    if (isDraft) {
      const draftText = commentText.trim();
      if (!draftText) return;
      const draftErr = internalNoteWordLimitError(draftText);
      if (draftErr) {
        toast.error(draftErr);
        return;
      }
      onDraftCommentsChange?.([...(draftComments ?? EMPTY_DRAFTS), draftText]);
      return;
    }
'@

$draftRawBlock = Norm @'
  // draft-mode (change1): Create page ke local comments ko normal comment rows jaisa banao
  const draftTimesRef = useRef<Record<number, number>>({});
  const draftRaw = useMemo(() => {
    const list = draftComments ?? EMPTY_DRAFTS;
    if (list.length === 0) draftTimesRef.current = {};
    return list.map((t, i) => {
      if (draftTimesRef.current[i] === undefined) draftTimesRef.current[i] = Date.now();
      const emoji = draftReactions ? draftReactions[i] : undefined;
      return {
        id: `draft-${i}`,
        comment: t,
        created_by: userName,
        created_at: new Date(draftTimesRef.current[i]).toISOString(),
        ...(emoji ? { reactions: [{ emoji, count: 1 }], myReactions: [emoji] } : {}),
      };
    });
  }, [draftComments, draftReactions, userName]);
  const effectiveRaw: any[] = isDraft ? draftRaw : rawComments;

  
'@

$draftReact = Norm @'

    if (isDraft) {
      // draft-mode (change1): local toggle (ek comment par ek hi thumb)
      const dm = /^draft-(\d+)$/.exec(String(commentId));
      if (!dm) return;
      const di = Number(dm[1]);
      const nextDraft: Record<number, string> = { ...(draftReactions ?? {}) };
      if (nextDraft[di] === emoji) delete nextDraft[di];
      else nextDraft[di] = emoji;
      onDraftReactionsChange?.(nextDraft);
      return;
    }
'@

$thumbsBlock = Norm @'

                    {(() => {
                      const up = note.reactions.find((r) => r.emoji === THUMB_UP);
                      const down = note.reactions.find((r) => r.emoji === THUMB_DOWN);
                      return (
                        <div className="mt-1.5 flex items-center gap-3">
                          <button
                            type="button"
                            title="Like"
                            disabled={readOnly}
                            onClick={() => void handleReact(note.id, THUMB_UP)}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 ${
                              up?.reactedByMe ? "text-[#A00000]" : "text-gray-400 hover:text-gray-600"
                            }`}
                          >
                            <ThumbsUp size={13} fill={up?.reactedByMe ? "currentColor" : "none"} /> {up?.count ?? 0}
                          </button>
                          <button
                            type="button"
                            title="Dislike"
                            disabled={readOnly}
                            onClick={() => void handleReact(note.id, THUMB_DOWN)}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 ${
                              down?.reactedByMe ? "text-[#A00000]" : "text-gray-400 hover:text-gray-600"
                            }`}
                          >
                            <ThumbsDown size={13} fill={down?.reactedByMe ? "currentColor" : "none"} /> {down?.count ?? 0}
                          </button>
                        </div>
                      );
                    })()}
'@

Patch-File 'MODULE 2: CommentPanel/index.tsx (draft mode + like/dislike)' 'components\ui\CommentPanel\index.tsx' 'draft-mode (change1)' {
  Apply-Step 'react import ma useRef' 'import \{ useCallback, useEffect, useMemo, useState, forwardRef, useImperativeHandle \} from "react";' {
    param($m) 'import { useCallback, useEffect, useMemo, useRef, useState, forwardRef, useImperativeHandle } from "react";'
  }
  Apply-Step 'lucide import + constants' 'import toast from "react-hot-toast";' {
    param($m) $m.Value + $hdrBlock
  }
  Apply-Step 'component props (draft)' '\(\{ entityId, entityType, onCountChange, variant = "default", readOnly = false \}, ref\)' {
    param($m) '({ entityId, entityType, onCountChange, variant = "default", readOnly = false, draftMode = false, draftComments, onDraftCommentsChange, draftReactions, onDraftReactionsChange }, ref)'
  }
  Apply-Step 'isDraft flag' 'const isSidebar = variant === "sidebar";' {
    param($m) $m.Value + "`n  const isDraft = draftMode; // draft-mode (change1)"
  }
  Apply-Step 'fetchComments guard' 'const fetchComments = useCallback\(async \(\) => \{' {
    param($m) $m.Value + $guardFetch
  }
  Apply-Step 'uploadFile guard' 'const uploadFile = useCallback\(async \(file: File\): Promise<CommentAttachment \| null> => \{' {
    param($m) $m.Value + $guardUpload
  }
  Apply-Step 'postComment draft branch' 'if \(!commentText\.trim\(\) && !attachment\) return;' {
    param($m) $m.Value + $draftPost
  }
  Apply-Step 'draftRaw + effectiveRaw' 'const tree = useMemo\(\(\) => \{' {
    param($m) $draftRawBlock + "`n" + $m.Value
  }
  Apply-Step 'tree uses effectiveRaw' 'const nodes = rawComments\.map\(mapNode\);' {
    param($m) 'const nodes = effectiveRaw.map(mapNode);'
  }
  Apply-Step 'tree deps' '\[rawComments, mapNode, sort\]' {
    param($m) '[effectiveRaw, mapNode, sort]'
  }
  Apply-Step 'count effect uses effectiveRaw' 'onCountChange\?\.\(countAll\(rawComments\.map\(mapNode\)\)\);(\s*)\}, \[rawComments, mapNode, onCountChange\]\);' {
    param($m) 'onCountChange?.(countAll(effectiveRaw.map(mapNode)));' + $m.Groups[1].Value + '}, [effectiveRaw, mapNode, onCountChange]);'
  }
  Apply-Step 'handleReact draft branch' 'const handleReact = async \(commentId: string \| number, emoji: string\) => \{' {
    param($m) $m.Value + $draftReact
  }
  Apply-Step 'sidebar bubble ma thumbs' '\}\)\(\)\}(\s*)</div>(\s*</div>\s*\);\s*\}\)\}\s*</div>\s*\) : \(\s*<CommentThread)' {
    param($m) '})()}' + $thumbsBlock + $m.Groups[1].Value + '</div>' + $m.Groups[2].Value
  }
}

# =====================================================================
# MODULE 3 - SalesOrderForm.tsx
# =====================================================================
$flushBlock = Norm @'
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
'@

$panelBlock = Norm @'
<CommentPanel
                                  entityId={Number(id) || 0}
                                  entityType="sales_order"
                                  variant="sidebar"
                                  readOnly={isOrderReadOnly}
                                  draftMode={!(isEdit && id)}
                                  draftComments={pendingComments}
                                  onDraftCommentsChange={setPendingComments}
                                  draftReactions={pendingReactions}
                                  onDraftReactionsChange={setPendingReactions}
                                />
'@

Patch-File 'MODULE 3: SalesOrderForm.tsx (Create page ma bhi CommentPanel + reactions)' 'pages\salesOrders\SalesOrderForm.tsx' 'pendingReactions' {
  Apply-Step 'pendingReactions state' 'const \[pendingComments, setPendingComments\] = useState<string\[\]>\(\[\]\);' {
    param($m) $m.Value + "`n  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({}); // pendingReactions (change1)"
  }
  Apply-Step 'create ke baad comments + reactions post' 'for \(const commentText of pendingComments\) \{\s*const trimmed = commentText\.trim\(\);\s*if \(!trimmed\) continue;\s*try \{\s*await api\.post\("/api/sales-order-comments/add", \{\s*sales_order_id: Number\(newId\),\s*comment: trimmed,\s*\}\);\s*\} catch \{\s*/\* non-blocking \*/\s*\}\s*\}' {
    param($m) $flushBlock
  }
  Apply-Step 'reset par reactions bhi clear' 'setPendingComments\(\[\]\);' {
    param($m) 'setPendingComments([]); setPendingReactions({});'
  } 0
  Apply-Step 'Comments card ab create ma bhi (condition hata di)' '\{isEdit && id \? \((?=\s*<div className="q-quotation-card">\s*<QuotationCollapsibleCardHeader\s*collapsed=\{soCommentsCollapsed\})' {
    param($m) '{('
  }
  Apply-Step 'purana create Comments card hata diya' '\) : \(\s*<QuotationInternalNotesCard\s*readOnly=\{isOrderReadOnly\}\s*pendingComments=\{pendingComments\}\s*onPendingCommentsChange=\{setPendingComments\}\s*/>\s*\)\}' {
    param($m) ')}'
  }
  Apply-Step 'CommentPanel draft props' '<CommentPanel\s*entityId=\{Number\(id\)\}\s*entityType="sales_order"\s*variant="sidebar"\s*readOnly=\{isOrderReadOnly\}\s*/>' {
    param($m) $panelBlock
  }
  Apply-Step 'unused import hata diya (noUnusedLocals)' 'import \{ QuotationInternalNotesCard \} from "../../components/quotations/QuotationInternalNotesCard";\n' {
    param($m) ''
  }
}

Write-Host ""
Write-Host "Done. Dev server ma Ctrl+F5 karo:"
Write-Host "  - Sales Order EDIT: Comments ma har comment ke neeche like / dislike."
Write-Host "  - Sales Order CREATE: Comments card edit jaisa; comment likho, thumbs lagao, Save karo -> sab save."
Write-Host "Rollback: <file>.bak-change1 wapas copy karo, ya:  git restore <file>"
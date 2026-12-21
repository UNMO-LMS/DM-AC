# change14.ps1 - Comments section: Sales Order + Purchase Order ko Quotation jaisa banana
#  - Purchase Order: rich comment card (reply, @mention, file attach, like/dislike, date+time), create + edit dono
#  - Sales Order / Purchase Order: saved comments par Delete button (Quotation jaisa)
#  - Backend: sirf 2 chhote DELETE routes (sales-order-comments, purchase-comment) - baqi backend touch nahi
# Code2 folder se chalayen. Backup folder nahi banta. Pehle sab checks, phir sab files ek saath likhi jati hain.
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path

function Get-Text([string]$rel) {
  $p = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $p (Code2 folder se chalayen)" }
  $raw = [System.IO.File]::ReadAllText($p)
  return [pscustomobject]@{ Path = $p; Crlf = $raw.Contains("`r`n"); Text = $raw.Replace("`r`n", "`n") }
}
function Rep([string]$text, [string]$old, [string]$new, [string]$label) {
  $n = 0; $i = 0
  while (($i = $text.IndexOf($old, $i, [System.StringComparison]::Ordinal)) -ge 0) { $n++; $i += $old.Length }
  if ($n -ne 1) { throw "Code match nahi hua: $label (mila $n, chahiye 1). Koi file change nahi hui." }
  return $text.Replace($old, $new)
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Save-Text($f, [string]$text) {
  if ($f.Crlf) { $text = $text.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($f.Path, $text, $utf8)
}

$relPanel   = 'frontend\src\components\ui\CommentPanel\index.tsx'
$relCard    = 'frontend\src\components\purchaseOrders\PurchaseOrderInternalNotesCard.tsx'
$relPoForm  = 'frontend\src\pages\purchaseOrders\PurchaseOrderForm.tsx'
$relSoCtl   = 'backend\src\controllers\salesOrderCommentController.ts'
$relSoRoute = 'backend\src\routes\salesOrderCommentRoutes.ts'
$relPoCtl   = 'backend\src\controllers\purchaseComment.controller.ts'
$relPoRoute = 'backend\src\routes\purchaseComments.routes.ts'

$panel = Get-Text $relPanel
if ($panel.Text.Contains('/api/sales-order-comments/${commentId}')) { Write-Host 'change14 pehle se laga hua hai.' -ForegroundColor Yellow; return }
$card = Get-Text $relCard; $poForm = Get-Text $relPoForm
$soCtl = Get-Text $relSoCtl; $soRoute = Get-Text $relSoRoute; $poCtl = Get-Text $relPoCtl; $poRoute = Get-Text $relPoRoute

# ---------- 1) CommentPanel ----------
$old = @'
      } else if (isPurchaseOrder) {
        await api.post("/api/purchase-comment/add", {
          purchase_order_id: Number(entityId),
          comment: commentText,
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
'@.Replace("`r`n", "`n")
$new = @'
      } else if (isPurchaseOrder) {
        await api.post("/api/purchase-comment/add", {
          purchase_order_id: Number(entityId),
          comment:
            richSidebar && parentCommentId != null
              ? `<span data-reply-to="${parentCommentId}"></span>${commentText}`
              : commentText,
          ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
'@.Replace("`r`n", "`n")
$panel.Text = Rep $panel.Text $old $new 'panel: PO add (reply + mentions)'

$old = 'await api.delete(`/api/quotation-comments/${commentId}`);'
$new = @'
const deleteUrl = isSalesOrder
        ? `/api/sales-order-comments/${commentId}`
        : isPurchaseOrder
          ? `/api/purchase-comment/${commentId}`
          : `/api/quotation-comments/${commentId}`;
      await api.delete(deleteUrl);
'@.Replace("`r`n", "`n").TrimEnd("`n")
$panel.Text = Rep $panel.Text $old $new 'panel: delete url'

$panel.Text = Rep $panel.Text '(isDraft || isQuotation) ? handleDeleteComment' '(isDraft || isQuotation || isSalesOrder || isPurchaseOrder) ? handleDeleteComment' 'panel: onDelete'

# ---------- 2) PurchaseOrderInternalNotesCard (poori file) ----------
$cardNew = @'
import { forwardRef, useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { CommentPanel } from "../ui/CommentPanel";
import type { CommentPanelHandle } from "../ui/CommentPanel/types";

type Props = {
  isEdit: boolean;
  entityId?: number;
  readOnly?: boolean;
  pendingComments?: string[];
  onPendingCommentsChange?: (comments: string[]) => void;
  pendingReactions?: Record<number, string>;
  onPendingReactionsChange?: (reactions: Record<number, string>) => void;
  pendingFiles?: Record<number, File>;
  onPendingFilesChange?: (files: Record<number, File>) => void;
  onCountChange?: (count: number) => void;
};

/** Quotation / Sales Order jaisa Comments card (richSidebar) - create (draft) aur edit dono mein. */
export const PurchaseOrderInternalNotesCard = forwardRef<CommentPanelHandle, Props>(
  function PurchaseOrderInternalNotesCard(
    {
      isEdit,
      entityId,
      readOnly = false,
      pendingComments,
      onPendingCommentsChange,
      pendingReactions,
      onPendingReactionsChange,
      pendingFiles,
      onPendingFilesChange,
      onCountChange,
    },
    ref
  ) {
    const [collapsed, setCollapsed] = useState(false);
    const saved = Boolean(isEdit && entityId);

    return (
      <div className="q-quotation-card" id="posec-comments">
        <QuotationCollapsibleCardHeader
          collapsed={collapsed}
          onToggle={() => setCollapsed(!collapsed)}
          ariaLabel={collapsed ? "Expand Comments" : "Collapse Comments"}
        >
          <h2 className="q-card-title">Comments</h2>
        </QuotationCollapsibleCardHeader>
        <div
          className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
        >
          <div className="q-quotation-card__body-inner">
            <div className="q-quotation-card__body">
              <CommentPanel
                ref={ref}
                entityId={saved ? Number(entityId) : 0}
                entityType="purchase_order"
                variant="sidebar"
                readOnly={readOnly}
                draftMode={!saved}
                draftComments={pendingComments}
                onDraftCommentsChange={onPendingCommentsChange}
                draftReactions={pendingReactions}
                onDraftReactionsChange={onPendingReactionsChange}
                draftFiles={pendingFiles}
                onDraftFilesChange={onPendingFilesChange}
                richSidebar
                onCountChange={onCountChange}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }
);
'@.Replace("`r`n", "`n")
$card.Text = $cardNew

# ---------- 3) PurchaseOrderForm ----------
$poForm.Text = Rep $poForm.Text '  const [pendingComments, setPendingComments] = useState<string[]>([]);' @'
  const [pendingComments, setPendingComments] = useState<string[]>([]);
  const [pendingReactions, setPendingReactions] = useState<Record<number, string>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<number, File>>({});
'@.Replace("`r`n", "`n").TrimEnd("`n") 'po form: states'

$old = @'
          for (const commentText of pendingComments) {
            const trimmed = commentText.trim();
            if (!trimmed) continue;
            try {
              await api.post("/api/purchase-comment/add", {
                purchase_order_id: Number(savedPoId),
                comment: trimmed,
              });
            } catch {
              /* non-blocking */
            }
          }
          setPendingComments([]);
'@.Replace("`r`n", "`n")
$new = @'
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
                  fd.append("purchase_order_id", String(savedPoId));
                  fd.append("file", draftFile);
                  const up = await api.post("/api/purchase-comment/upload", fd);
                  if (up?.data?.ok && up.data.filePath) attachmentPath = up.data.filePath;
                } catch {
                  toast.error("Comment file upload failed");
                }
              }
              const addRes: any = (
                await api.post("/api/purchase-comment/add", {
                  purchase_order_id: Number(savedPoId),
                  comment: trimmed,
                  ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
                  ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
                })
              ).data;
              const newCommentId = addRes?.comment?.id ?? addRes?.data?.id;
              if (newCommentId) draftIdToReal[ci] = Number(newCommentId);
              setCommentCount((c) => c + 1);
              const draftEmoji = pendingReactions[ci];
              if (newCommentId && draftEmoji) {
                await api.post("/api/internal-note-reactions/add", {
                  note_id: Number(newCommentId),
                  note_type: "purchase_order",
                  emoji: draftEmoji,
                });
              }
            } catch {
              /* non-blocking */
            }
          }
          setPendingComments([]);
          setPendingReactions({});
          setPendingFiles({});
'@.Replace("`r`n", "`n")
$poForm.Text = Rep $poForm.Text $old $new 'po form: create post'

$old = @'
                        pendingComments={pendingComments}
                        onPendingCommentsChange={setPendingComments}
'@.Replace("`r`n", "`n")
$new = @'
                        pendingComments={pendingComments}
                        onPendingCommentsChange={setPendingComments}
                        pendingReactions={pendingReactions}
                        onPendingReactionsChange={setPendingReactions}
                        pendingFiles={pendingFiles}
                        onPendingFilesChange={setPendingFiles}
'@.Replace("`r`n", "`n")
$poForm.Text = Rep $poForm.Text $old $new 'po form: card props'

# ---------- 4) Backend: DELETE routes ----------
$soFn = @'


export const deleteSalesOrderComment = async (req: Request, res: Response) => {
  try {
    const commentId = Number(req.params.comment_id);
    if (!commentId) return res.status(400).json({ message: "Valid comment ID is required" });
    const repo = AppDataSource.getRepository(SalesOrderComment);
    const existing = await repo.findOne({ where: { id: commentId } });
    if (!existing) return res.status(404).json({ message: "Note not found" });
    try {
      await AppDataSource.query(`DELETE FROM internal_note_reads WHERE note_id = ? AND note_type = 'sales_order'`, [commentId]);
      await AppDataSource.query(`DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = 'sales_order'`, [commentId]);
    } catch {
      /* optional cleanup */
    }
    await repo.remove(existing);
    return res.json({ ok: true, id: commentId });
  } catch (err) {
    console.error("Error deleting sales order comment:", err);
    return res.status(500).json({ message: "Server error deleting comment" });
  }
};
'@.Replace("`r`n", "`n")
$soCtl.Text = $soCtl.Text.TrimEnd("`n") + "`n" + $soFn

$soRoute.Text = Rep $soRoute.Text 'import { addSalesOrderComment, getSalesOrderComments, markSalesOrderCommentsAsRead } from' 'import { addSalesOrderComment, deleteSalesOrderComment, getSalesOrderComments, markSalesOrderCommentsAsRead } from' 'so route import'
$soRoute.Text = Rep $soRoute.Text 'router.get("/:sales_order_id", getSalesOrderComments);' ('router.get("/:sales_order_id", getSalesOrderComments);' + "`n" + 'router.delete("/:comment_id", deleteSalesOrderComment);') 'so route delete'

$poFn = @'
  async remove(req: Request, res: Response) {
    try {
      const commentId = Number(req.params.comment_id);
      if (!commentId) {
        return res.status(400).json({ success: false, message: "Valid comment ID is required" });
      }
      const repo = AppDataSource.getRepository(PurchaseComment);
      const existing = await repo.findOne({ where: { id: commentId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: "Note not found" });
      }
      try {
        await AppDataSource.query(`DELETE FROM internal_note_reads WHERE note_id = ? AND note_type = 'purchase_order'`, [commentId]);
        await AppDataSource.query(`DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = 'purchase_order'`, [commentId]);
      } catch {
        /* optional cleanup */
      }
      await repo.remove(existing);
      return res.json({ ok: true, id: commentId });
    } catch (err: any) {
      console.error("Error deleting purchase comment:", err);
      return res.status(500).json({ success: false, message: "Server error deleting comment" });
    }
  },

'@.Replace("`r`n", "`n")
$poCtl.Text = Rep $poCtl.Text '  async getForPO(req: Request, res: Response) {' ($poFn + '  async getForPO(req: Request, res: Response) {') 'po controller'
$poRoute.Text = Rep $poRoute.Text 'router.get("/:po_id", purchaseCommentController.getForPO);' ('router.get("/:po_id", purchaseCommentController.getForPO);' + "`n" + 'router.delete("/:comment_id", purchaseCommentController.remove);') 'po route'

# ---------- Sab checks pass: ab likho ----------
Save-Text $panel $panel.Text
Save-Text $card $card.Text
Save-Text $poForm $poForm.Text
Save-Text $soCtl $soCtl.Text
Save-Text $soRoute $soRoute.Text
Save-Text $poCtl $poCtl.Text
Save-Text $poRoute $poRoute.Text

Write-Host 'change14 lag gaya (7 files):' -ForegroundColor Green
Write-Host '  frontend: CommentPanel/index.tsx, PurchaseOrderInternalNotesCard.tsx, PurchaseOrderForm.tsx'
Write-Host '  backend : salesOrderCommentController/Routes, purchaseComment.controller/routes (sirf DELETE)'
Write-Host 'Backend restart karein, browser mein hard refresh (Ctrl+F5).'
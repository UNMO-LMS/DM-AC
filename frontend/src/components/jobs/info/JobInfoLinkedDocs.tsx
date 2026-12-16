import React, { useState } from "react";
import { Button, Tag } from "antd";
import { FileText, Tag as TagIcon } from "lucide-react";
import { JobLinkedDocsModal } from "../JobLinkedDocsModal";

interface Props {
  purchaseOrders: any[];
  grns: any[];
  salesOrderLabel: string | null;
  isFreeIssueJob: boolean;
}

export const JobInfoLinkedDocs: React.FC<Props> = ({ purchaseOrders, grns, salesOrderLabel, isFreeIssueJob }) => {
  const [modal, setModal] = useState<"po" | "grn" | null>(null);
  const po = purchaseOrders[0];
  const grn = grns[0];
  const none = <div className="job-doc job-doc--none">None linked</div>;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="min-w-0">
          <p className="job-info-muted mb-1">Linked Purchase Orders</p>
          {po ? (
            <div className="space-y-1.5">
              <div className="job-doc">
                <TagIcon className="w-3.5 h-3.5 shrink-0 text-[#a00000]" />
                <span className="truncate flex-1 min-w-0">
                  <a
                    href={`/purchase-orders/edit/${po.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open ${po.po_number || `PO #${po.id}`}`}
                  >
                    {po.po_number || `PO #${po.id}`}
                  </a>
                  {po.receiving_status || po.status ? ` - ${po.receiving_status || po.status}` : ""}
                </span>
                <Button size="small" type="link" htmlType="button" title="View linked purchase orders" onClick={() => setModal("po")}>
                  {purchaseOrders.length > 1 ? `+${purchaseOrders.length - 1}` : "View"}
                </Button>
              </div>
              {isFreeIssueJob && po.is_blank_po ? (
                <div className="flex flex-wrap gap-1">
                  <Tag color="red">Blank PO</Tag>
                  {String(po.receiving_status || po.status || "").toLowerCase() === "received" ? (
                    <Tag color="blue">Replacement received</Tag>
                  ) : (
                    <Tag color="gold">Awaiting receive</Tag>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            none
          )}
        </div>

        <div className="min-w-0">
          <p className="job-info-muted mb-1">Linked Good Received Notes</p>
          {grn ? (
            <div className="job-doc">
              <FileText className="w-3.5 h-3.5 shrink-0 text-[#047857]" />
              <span className="truncate flex-1 min-w-0">
                <a
                  href={`/goods-received/edit/${grn.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${grn.grn_number || `GRN #${grn.id}`}`}
                >
                  {grn.grn_number || `GRN #${grn.id}`}
                </a>
                {grn.po_number ? ` - ${grn.po_number}` : ""}
              </span>
              <Button size="small" type="link" htmlType="button" title="View linked goods receipts" onClick={() => setModal("grn")}>
                {grns.length > 1 ? `+${grns.length - 1}` : "View"}
              </Button>
            </div>
          ) : (
            none
          )}
        </div>
      </div>

      {modal === "po" ? (
        <JobLinkedDocsModal mode="po" salesOrderLabel={salesOrderLabel} purchaseOrders={purchaseOrders} onClose={() => setModal(null)} />
      ) : null}
      {modal === "grn" ? (
        <JobLinkedDocsModal mode="grn" salesOrderLabel={salesOrderLabel} grns={grns} onClose={() => setModal(null)} />
      ) : null}
    </>
  );
};

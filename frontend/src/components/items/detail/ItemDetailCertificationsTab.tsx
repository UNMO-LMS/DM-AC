import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { itemService } from "../../../api/itemService";
import { documentNameKey } from "../../../lib/lineDocuments";
import { formatItemDate } from "../../../lib/itemDetailUtils";
import type { CatalogItem } from "../../../types/item.types";
import type { QuotationFile } from "../../../pages/quotations/QuotationDocuments";
import { ItemAttachmentsViewer } from "./ItemAttachmentsViewer";
import { ItemTabSkeleton } from "./ItemTabSkeleton";
import { InventoryV2SectionCard } from "../../../pages/inventory-v2/components/InventoryV2SectionCard";

type CertFile = QuotationFile & {
  notes?: string;
  label?: string;
  date?: string;
  /** Only certifications saved on the item itself can be removed here. */
  own: boolean;
};

const toCertFiles = (data: any): CertFile[] => {
  const list: any[] = data?.certifications ?? data?.items ?? (Array.isArray(data) ? data : []);
  const seen = new Set<string>();
  return list.flatMap((c) => {
    const path: string = c?.path || c?.url || "";
    if (!path || seen.has(path)) return [];
    seen.add(path);
    return [{
      path,
      name: c.name || c.title || path.split("/").pop() || path,
      notes: c.notes || "",
      label: c.label,
      date: c.date,
      own: c.masterIndex !== undefined,
    }];
  });
};

export const ItemDetailCertificationsTab: React.FC<{ item: CatalogItem }> = ({ item }) => {
  const [certs, setCerts] = useState<CertFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [notes, setNotes] = useState("");
  const busy = useRef(false);

  const reload = useCallback(async () => {
    setCerts(toCertFiles(await itemService.getConsolidatedCertifications(item.id)));
  }, [item.id]);

  useEffect(() => {
    setLoading(true);
    reload()
      .catch(() => toast.error("Could not load certifications"))
      .finally(() => setLoading(false));
  }, [reload]);

  const upload = async (list: FileList | File[]) => {
    if (busy.current) return;
    const existing = new Set(certs.map((c) => documentNameKey(c.name)));
    const all = Array.from(list);
    const fresh = all.filter((f) => !existing.has(documentNameKey(f.name)));
    if (fresh.length < all.length) toast.error("The same file already exists.");
    if (!fresh.length) return;

    busy.current = true;
    setUploading(true);
    try {
      for (const file of fresh) {
        await itemService.uploadCertification(item.id, file, notes);
      }
      toast.success(fresh.length === 1 ? "Certification uploaded" : `${fresh.length} certifications uploaded`);
      setNotes("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload");
    } finally {
      await reload().catch(() => undefined);
      busy.current = false;
      setUploading(false);
    }
  };

  // The viewer hands back the list without the removed file.
  const handleChange = async (next: QuotationFile[]) => {
    const kept = new Set(next.map((f) => f.path));
    try {
      for (const c of certs.filter((c) => c.own && !kept.has(c.path))) {
        await itemService.deleteCertification(item.id, c.path);
      }
      toast.success("Certification removed");
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove");
    } finally {
      await reload().catch(() => undefined);
    }
  };

  if (loading) return <ItemTabSkeleton tab="certifications" />;

  return (
    <InventoryV2SectionCard
      iconSrc=""
      plainHeader
      title={`Certifications (${certs.length})`}
      bodyClassName="p-0"
      headerRight={
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Note for next upload (optional)"
          aria-label="Note for next upload"
          className="w-full sm:w-80 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm"
        />
      }
    >
      <ItemAttachmentsViewer
        files={certs}
        uploading={uploading}
        onUpload={upload}
        onChange={handleChange}
        canRemove={(f) => (f as CertFile).own}
        renderCaption={(f) => {
          const c = f as CertFile;
          const added = c.date ? formatItemDate(c.date) : "";
          return (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
              {c.label && <span>Source: {c.label}</span>}
              {added && <span>Date: {added}</span>}
              {c.notes && <span>Note: {c.notes}</span>}
            </div>
          );
        }}
      />
    </InventoryV2SectionCard>
  );
};
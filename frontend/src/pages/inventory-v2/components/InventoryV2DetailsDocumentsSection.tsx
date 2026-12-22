import React from "react";
import documentsIcon from "../../../assets/inventory/documentandfiles.svg";
import { QuotationDocuments } from "../../../pages/quotations/QuotationDocuments";
import type { QuotationFile } from "../../../pages/quotations/QuotationDocuments";
import { InventoryV2SectionCard } from "./InventoryV2SectionCard";

type Props = {
  itemId: number;
  files: QuotationFile[];
  itemImage?: string | null;
  onFilesChange: (next: QuotationFile[]) => void;
  onSetCoverImage?: (path: string) => void | Promise<void>;
  onCadUploaded?: () => void;
  readOnly?: boolean;
  showCoverBadge?: boolean;
  showSetAsCoverButton?: boolean;
  layout?: "list" | "viewer";
};

export const InventoryV2DetailsDocumentsSection: React.FC<Props> = ({
  itemId,
  files,
  itemImage,
  onFilesChange,
  onSetCoverImage,
  onCadUploaded,
  readOnly = false,
  showCoverBadge = false,
  showSetAsCoverButton = false,
  layout = "list",
}) => (
  <InventoryV2SectionCard
    iconSrc={documentsIcon}
    title="Documents & Files"
    plainHeader
    subtitle={
      readOnly
        ? "Shared from the material group — manage files on the group page"
        : undefined
    }
    bodyClassName="p-0"
  >
    <QuotationDocuments
      files={files}
      itemId={itemId}
      entityType="item"
      uploadVariant="inventory-v2"
      previewOnHover
      currentCoverImage={showCoverBadge ? itemImage || undefined : undefined}
      onSetCoverImage={showSetAsCoverButton ? onSetCoverImage : undefined}
      showSetAsCoverButton={showSetAsCoverButton}
      showCoverBadge={showCoverBadge}
      onChange={onFilesChange}
      onCadUploaded={onCadUploaded}
      readOnly={readOnly}
      layout={layout}
    />
  </InventoryV2SectionCard>
);

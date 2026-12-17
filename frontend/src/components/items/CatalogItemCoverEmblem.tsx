import React from "react";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import {
  getCatalogAvatarSource,
  getCatalogCoverOpenPath,
  getCatalogItemPreview,
  getItemImageSrc,
  isImagePathNormalized,
} from "../../lib/itemDetailUtils";
import { CatalogV2DetailAvatar } from "./inventoryV2DetailPanelUi";
import type { CatalogItem } from "../../types/item.types";
import type { ItemSummaryPreview } from "../../lib/itemDetailUtils";

type Props = {
  item: CatalogItem;
  label: string;
  inventoryLike?: boolean;
  sizeClass?: string;
  thumbnailClassName?: string;
  /** When false, hover preview only (no open on click). */
  interactive?: boolean;
};

export const CatalogItemCoverEmblem: React.FC<Props> = ({
  item,
  label,
  inventoryLike = false,
  sizeClass = "w-12 h-12",
  thumbnailClassName,
  interactive = true,
}) => {
  const itemPreview: ItemSummaryPreview | null = inventoryLike ? null : getCatalogItemPreview(item);
  const openPath = inventoryLike ? null : getCatalogCoverOpenPath(item);

  const thumb =
    thumbnailClassName || `${sizeClass} rounded-lg border border-[#A00000]`;

  if (openPath) {
    const treatAsPdf =
      itemPreview?.variant === "pdf" ||
      (!isImagePathNormalized(openPath) && !isImagePathNormalized(item.itemImage));
    return (
      <AttachmentPreview
        path={openPath}
        name={label}
        showName={false}
        compact
        thumbnailClassName={thumb}
        showHoverPreview
        popupZoom
        interactive={interactive}
        treatAsPdf={treatAsPdf}
      />
    );
  }

  const avatarPath = inventoryLike ? null : getCatalogAvatarSource(item);
  const avatarSrc =
    avatarPath && isImagePathNormalized(avatarPath) ? getItemImageSrc(avatarPath) : null;

  return (
    <CatalogV2DetailAvatar
      label={label}
      imageSrc={avatarSrc}
      preview={itemPreview}
      cadThumbnailUrl={!inventoryLike ? item.cadThumbnailUrl : null}
      sizeClass={sizeClass}
    />
  );
};
import { useEffect, useState } from "react";
import "../ui/v-skeleton-12-utils/skeleton.css"; /* change14: price shimmer */
const PLACEHOLDER_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<rect width="64" height="64" rx="12" fill="#7db5d3"/>' +
      '<circle cx="48" cy="16" r="9" fill="#e9c34f"/>' +
      '<path d="M0 48 20 28 36 44 46 36 64 52v0a12 12 0 0 1-12 12H12A12 12 0 0 1 0 52Z" fill="#8fbc45"/>' +
      '<g fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round">' +
      '<path d="M22 18 46 22 42 44"/><rect x="16" y="22" width="24" height="24"/></g></svg>'
  );
import type { CatalogItem } from "../../types/quotation.types";
import { catalogItemDescriptionLine, getItemPreviewSource } from "../../lib/itemDetailUtils";
import { catalogSearchTypeTag } from "../../lib/catalogSearchTypeTag";
import { getCurrencySymbol, lineFieldsFromItemCost } from "../../lib/quotationMath";
import { quotationService } from "../../api/quotationService";

type Props = {
  item: CatalogItem;
  currencyCode?: string;
  onSelect: (item: CatalogItem) => void;
  className?: string;
  /** When true, prefer live BOM+routing unit cost over stored list price. Default true. */
  resolveLiveCost?: boolean;
  /** Quantity to price at (matches CreateManualItemCard qty). Default 1. */
  quantity?: number;
  /** Match parent quotation/SO formula material pricing flag for getItemCost. */
  useMaterialFormulaPricing?: boolean;
};

/** Session cache keyed by itemId + qty + formula flag so search hits match selection cost. */
const unitCostCache = new Map<string, number>();

function listUnitPrice(item: CatalogItem): number {
  const raw = item.perUnitPrice ?? item.default_unit_price ?? null;
  if (raw == null || Number.isNaN(Number(raw))) return 0;
  return Number(raw);
}

/**
 * Row content only (no button) so it can sit inside the dropdown rows too.
 * change1: static image / static "missing image" icon, plain currency symbol (no animations).
 */
export function CatalogSearchResultContent({
  item,
  currencyCode = "GBP",
  resolveLiveCost = true,
  quantity = 1,
  useMaterialFormulaPricing = false,
}: Omit<Props, "onSelect" | "className">) {
  const title = item.itemName || item.itemTitle || "â€”";
  const subtitle = catalogItemDescriptionLine(item) || item.itemSubtitle?.trim() || "";
  const thumb = getItemPreviewSource(item);
  const tag = catalogSearchTypeTag(item.item_type);
  const stored = listUnitPrice(item);
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const cacheKey = `${item.id}:${qty}:${useMaterialFormulaPricing ? 1 : 0}`;
  const cached = unitCostCache.get(cacheKey);
  const [price, setPrice] = useState<number | null>(
    cached != null ? cached : !resolveLiveCost && stored > 0 ? stored : null
  );
  const [loadingCost, setLoadingCost] = useState(resolveLiveCost && cached == null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [thumb]);

  useEffect(() => {
    if (!resolveLiveCost) {
      setPrice(stored > 0 ? stored : 0);
      setLoadingCost(false);
      return;
    }
    const hit = unitCostCache.get(cacheKey);
    if (hit != null) {
      setPrice(hit);
      setLoadingCost(false);
      return;
    }
    let cancelled = false;
    setLoadingCost(true);
    quotationService
      .getItemCost(item.id, qty, { useMaterialFormulaPricing })
      .then((cost) => {
        if (cancelled) return;
        const priced = lineFieldsFromItemCost(cost, qty, 0);
        const unit = Number(priced.price) || 0;
        const next = unit > 0 ? unit : stored;
        unitCostCache.set(cacheKey, next);
        setPrice(next);
      })
      .catch(() => {
        if (!cancelled) setPrice(stored);
      })
      .finally(() => {
        if (!cancelled) setLoadingCost(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item.id, qty, useMaterialFormulaPricing, cacheKey, resolveLiveCost, stored]);

  const unitLabel = item.unit_of_measure?.trim() || "piece";
  const perLabel = unitLabel.toLowerCase() === "piece" ? "per piece" : `per ${unitLabel}`;
  const showPrice = price != null;
  const hasImage = Boolean(thumb) && !imgFailed;

  return (
    <div className="q-catalog-search-option__row">
      <div
        className={`q-catalog-search-option__thumb${hasImage ? " q-catalog-search-option__thumb--img" : " q-catalog-search-option__thumb--missing"}`}
        aria-hidden
      >
        {hasImage ? (
          <img
            src={thumb as string}
            alt=""
            loading="lazy"
            className="q-catalog-search-option__thumb-img"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <img src={PLACEHOLDER_IMG} alt="" className="q-catalog-search-option__thumb-img" />
        )}
      </div>
      <div className="q-catalog-search-option__body">
        <div className="q-catalog-search-option__title-row">
          <span className="q-catalog-search-option__name">{title}</span>
          {tag ? (
            <span className={`q-catalog-search-option__tag q-catalog-search-option__tag--${tag}`}>
              {tag === "sell" ? "SELL" : "MAKE"}
            </span>
          ) : null}
        </div>
        {subtitle ? <p className="q-catalog-search-option__sub">{subtitle}</p> : null}
      </div>
      {showPrice || loadingCost ? (
        <div className="q-catalog-search-option__price">
          <span className="q-catalog-search-option__amount">
            {loadingCost && price == null ? (
              <span className="q-shimmer" aria-hidden="true" style={{ display: "inline-block", width: 46, height: 13, borderRadius: 4, verticalAlign: "middle" }} />
            ) : (
              <>
                <span className="q-catalog-search-option__currency">{getCurrencySymbol(currencyCode)}</span>
                {Number(price || 0).toFixed(2)}
              </>
            )}
          </span>
          <span className="q-catalog-search-option__per">{perLabel}</span>
        </div>
      ) : null}
    </div>
  );
}

/** Classic list row: the whole row is one button (used by other pickers). */
export function CatalogSearchResultRow({ onSelect, className = "", ...rest }: Props) {
  return (
    <button
      type="button"
      role="option"
      className={`q-catalog-search-option ${className}`.trim()}
      onMouseDown={(e) => {
        e.preventDefault();
        onSelect(rest.item);
      }}
      onClick={() => onSelect(rest.item)}
    >
      <CatalogSearchResultContent {...rest} />
    </button>
  );
}
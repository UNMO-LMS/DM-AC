import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { inventoryV2GroupService, type ItemGroupContext } from "../../api/inventoryV2GroupService";
import { itemDisplayName, isRawMaterialCategory } from "../../lib/itemFilters";
import type { CatalogItem } from "../../types/item.types";

type Props = {
  item: CatalogItem;
};

function formatDim(value: unknown, unit = "mm"): string {
  if (value == null || value === "") return "—";
  return `${value} ${unit}`;
}

function legacyRawMaterialLines(item: CatalogItem): string[] {
  const form = item.material_form || "—";
  const lines: string[] = [`Form: ${form}`, `Grade: ${item.material_grade || item.grade || item.itemName || "—"}`];
  switch (item.material_form) {
    case "Round Bar":
      lines.push(`Outer diameter: ${formatDim(item.outer_diameter)}`);
      lines.push(`Stock length: ${formatDim(item.stock_length)}`);
      break;
    case "Hollow Bar":
      lines.push(`Outer diameter: ${formatDim(item.outer_diameter)}`);
      lines.push(`Inner diameter: ${formatDim(item.inner_diameter)}`);
      lines.push(`Stock length: ${formatDim(item.stock_length)}`);
      break;
    case "Hex":
      lines.push(`Section (AF): ${formatDim(item.section_profile)}`);
      lines.push(`Stock length: ${formatDim(item.stock_length)}`);
      break;
    case "Sheet":
      lines.push(`Thickness: ${formatDim(item.thickness)}`);
      lines.push(`Width: ${formatDim(item.width)}`);
      lines.push(`Length: ${formatDim(item.length)}`);
      break;
    case "Block":
      lines.push(`L × W × H: ${formatDim(item.length)} × ${formatDim(item.width)} × ${formatDim(item.height)}`);
      break;
    default:
      break;
  }
  return lines;
}

export const ItemV2GroupSizesPanel: React.FC<Props> = ({ item }) => {
  const [ctx, setCtx] = useState<ItemGroupContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiUnavailable, setApiUnavailable] = useState(false);

  const isRaw = isRawMaterialCategory(item);
  const hasV2Size = Boolean((item.size_label ?? item.sizeLabel ?? "").trim());
  const hasParent = Boolean(item.parentItemId ?? item.parent_item_id);

  useEffect(() => {
    if (!item?.id) return;
    let cancelled = false;
    setLoading(true);
    setApiUnavailable(false);
    inventoryV2GroupService
      .getGroupContext(item.id)
      .then((data) => {
        if (!cancelled) setCtx(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setCtx(null);
          const status = err?.response?.status;
          const msg = String(err?.response?.data?.message || "");
          setApiUnavailable(status === 404 && msg.toLowerCase().includes("not enabled"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item?.id]);

  const sizes = ctx?.sizes ?? [];
  const hasGroup = Boolean(ctx?.parent) || sizes.length > 0 || hasParent || hasV2Size;

  if (!isRaw && !hasGroup && !loading) {
    return null;
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-4 mb-4 text-xs text-gray-500 print:hidden">
        Loading material group…
      </div>
    );
  }

  if (apiUnavailable && isRaw) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 mb-4 text-xs text-amber-900 print:hidden">
        <p className="font-semibold">Inventory v2 groups API unavailable</p>
        <p className="mt-1">
          Run database migration <code className="bg-white/80 px-1 rounded">1914000000000-AddInventoryV2GroupColumns</code>{" "}
          and restart the API. Until then, size groups cannot be loaded.
        </p>
      </div>
    );
  }

  const parentLabel = ctx?.parent?.itemName || itemDisplayName(item);

  if (!hasGroup && isRaw) {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 mb-4 print:hidden">
        <h3 className="text-sm font-bold text-gray-900">Raw material (legacy row)</h3>
        <p className="text-xs text-gray-600 mt-1 mb-3">
          This item is not in an Inventory v2 <strong>group + sizes</strong> structure yet (no{" "}
          <code className="text-[11px]">size_label</code> / parent link). Specs on the record:
        </p>
        <ul className="text-xs text-gray-800 space-y-1 list-disc pl-4">
          {legacyRawMaterialLines(item).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="text-xs text-gray-600 mt-3">
          To use grouped sizes: Inventory 2 → Add → same grade + <strong>outer diameter</strong> +{" "}
          <strong>stock length</strong> (&gt; 0). Same OD → &quot;Add size&quot; for another length.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 mb-4 print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Material group sizes</h3>
          <p className="text-xs text-gray-500">{parentLabel}</p>
          {(item.size_label || item.sizeLabel) && (
            <p className="text-xs font-semibold text-[#A00000] mt-1">
              This row: {item.size_label || item.sizeLabel}
            </p>
          )}
        </div>
        {ctx?.parent && item.id !== ctx.parent.id && (
          <Link
            to={`/inventory-v2/view/${ctx.parent.id}`}
            className="text-xs font-semibold text-[#A00000] hover:underline"
          >
            View group
          </Link>
        )}
      </div>
      {sizes.length === 0 ? (
        <p className="text-xs text-gray-500">No sizes linked yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="text-gray-500 border-b border-gray-100">
                <th className="py-2 pr-3 font-semibold">Size</th>
                <th className="py-2 pr-3 font-semibold">Code</th>
                <th className="py-2 font-semibold">Open</th>
              </tr>
            </thead>
            <tbody>
              {sizes.map((s) => (
                <tr key={s.id} className="border-b border-gray-50 last:border-0">
                  <td className="py-2 pr-3 text-gray-900">{s.sizeLabel || "—"}</td>
                  <td className="py-2 pr-3 text-gray-600">{s.itemId}</td>
                  <td className="py-2">
                    {s.id === item.id ? (
                      <span className="text-gray-400">Current</span>
                    ) : (
                      <Link
                        to={`/inventory-v2/view/${s.id}`}
                        className="font-semibold text-[#A00000] hover:underline"
                      >
                        View
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

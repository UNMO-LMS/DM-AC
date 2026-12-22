import { BoxedPager } from "./pagination";
import React, { useState, useMemo, useRef } from "react";
import { AppAnchoredPanel } from "./anchored-select";
import { Search, ChevronDown, Upload, CheckSquare, Trash2, Tag, Info, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { Card } from "./Card";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { calculateItemRelevance } from "../../utils/searchRelevance";
import { SalesOrderReportDownloadModal } from "../salesOrders/SalesOrderReportDownloadModal";
import { filterRowsByDateRange } from "../../lib/csvDateRangeFilter";
import {
  catalogV2Poppins,
  catalogV2SearchInputClass,
  catalogV2ToolbarButtonClass,
  catalogV2PaginationSummaryClass,
} from "../items/catalogV2ToolbarStyles";

export interface ColumnDef<T> {
  header: string;
  /** Ho to heading click par sorting hoti hai. */
  sortValue?: (item: T) => string | number;
  cell: (item: T) => React.ReactNode;
  className?: string;
  /** When false, skip `truncate` on the cell (for icon + ellipsis rows). Default: truncate in fixed layout. */
  truncateCell?: boolean;
  /** When false, cell is not wrapped in the row Link (for buttons/actions). */
  linkable?: boolean;
}

export interface DataTableProps<T> {
  title?: string;
  description?: string;
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  exportFileName?: string;
  onExport?: (data: T[]) => void | Promise<void>;
  /** Optional date field extractor used when filtering rows by the CSV date-range prompt. */
  getExportDate?: (item: T) => string | Date | null | undefined;
  /** Skip the CSV date-range modal and invoke `onExport(filteredRows)` immediately. */
  disableCsvDatePrompt?: boolean;
  searchPredicate?: (item: T, searchTerm: string) => boolean;

  // Custom filtering
  filterOptions?: { label: string, value: string }[];
  activeFilter?: string;
  onFilterChange?: (val: string) => void;
  filterPredicate?: (item: T, filterValue: string) => boolean;

  // Custom sorting
  sortOptions?: { label: string, value: string }[];
  activeSort?: string;
  onSortChange?: (val: string) => void;

  // Union type to support legacy "asc"|"desc" and new custom string values
  sortPredicate?: (a: T, b: T, orderOrValue: any) => number;

  // Selection
  selectable?: boolean;
  selectedIds?: (string | number)[];
  onSelectionChange?: (selectedIds: (string | number)[]) => void;
  getItemId?: (item: T) => string | number;
  tableLayout?: "fixed" | "auto";
  /** Minimum table width — enables horizontal scroll when columns need more space. */
  tableMinWidth?: string | number;
  renderBulkActions?: (selectedIds: (string | number)[], clearSelection: () => void) => React.ReactNode;

  // Row Link / click
  getRowLink?: (item: T) => string;
  onRowClick?: (item: T) => void;
  /** Highlights a single row (e.g. catalog detail panel selection) */
  activeRowId?: string | number | null;
  /** Optional extra classes for each body row (e.g. low-stock tint). */
  getRowClassName?: (item: T) => string;
  boxedPagination?: boolean;

  renderExpandedRow?: (item: T) => React.ReactNode;

  extraToolbarActions?: (filteredData: T[]) => React.ReactNode;

  // Custom button / action injection (like the Customize CR button)
  customActions?: React.ReactNode;
  /** Actions rendered in the top right corner of the table title section */
  headerActions?: React.ReactNode;
  /** Hide the built-in search box (e.g. when the page header already provides search). */
  hideSearch?: boolean;
  /** Items / Inventory v2 list — Figma catalog typography & chrome. */
  visualVariant?: "default" | "catalog-v2";
  /** Renders after Export in the catalog toolbar (e.g. Pieces). */
  toolbarAfterExport?: React.ReactNode;
  /** Narrow list column when a side detail panel is open — stack search & shrink controls. */
  compactToolbar?: boolean;
  /** Detail panel open beside catalog list — shared edge styling. */
  connectedDetailPanel?: boolean;
  /** Inside a shared split shell — omit outer card border/radius (parent provides chrome). */
  catalogSplitEmbedded?: boolean;
  /** Whether bulk delete is allowed in the Action menu (defaults to true) */
  allowDelete?: boolean;
}

export function DataTable<T>({
  title,
  description,
  data = [],
  columns,
  searchPlaceholder = "Search...",
  onExport,
  getExportDate,
  disableCsvDatePrompt = false,
  searchPredicate,
  filterOptions,
  activeFilter,
  onFilterChange,
  filterPredicate,
  sortOptions,
  activeSort,
  onSortChange,
  sortPredicate,
  selectable = true,
  selectedIds = [],
  onSelectionChange,
  getItemId,
  hideSearch = false,
  tableLayout = "auto",
  tableMinWidth,
  renderBulkActions,
  getRowLink,
  onRowClick,
  activeRowId,
  getRowClassName,
  boxedPagination = false,
  renderExpandedRow,
  extraToolbarActions,
  customActions,
  headerActions,
  allowDelete = true,
  visualVariant = "default",
  toolbarAfterExport,
  compactToolbar = false,
  connectedDetailPanel = false,
  catalogSplitEmbedded = false,
}: DataTableProps<T>) {
  const isCatalogV2 = visualVariant === "catalog-v2";
  const poppins = catalogV2Poppins;
  const catalogToolbarBtnClass = catalogV2ToolbarButtonClass;
  const [searchTerm, setSearchTerm] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc"); // legacy fallback
  const [internalFilter, setInternalFilter] = useState("all");
  const [internalSort, setInternalSort] = useState("recent");

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isActionOpen, setIsActionOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string | number>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [columnSort, setColumnSort] = useState<{ header: string; dir: "asc" | "desc" } | null>(null);
  // Click: ascending -> descending -> normal order
  const toggleColumnSort = (header: string) => {
    setColumnSort((prev) =>
      prev?.header !== header ? { header, dir: "asc" } : prev.dir === "asc" ? { header, dir: "desc" } : null
    );
    setCurrentPage(1);
  };
  const itemsPerPage = isCatalogV2 ? 12 : 7;

  // Controlled vs internal state fallbacks
  const effectiveActiveFilter = activeFilter !== undefined ? activeFilter : internalFilter;
  const handleFilterChange = (val: string) => {
    if (onFilterChange) onFilterChange(val);
    setInternalFilter(val);
  };

  const effectiveActiveSort = activeSort !== undefined ? activeSort : internalSort;
  const handleSortChange = (val: string) => {
    setColumnSort(null);
    if (onSortChange) onSortChange(val);
    setInternalSort(val);
  };

  // Helper to extract item status string
  const getItemStatusString = (item: any): string => {
    if (!item) return "";
    if (item.status) return String(item.status);
    if (item.state) return String(item.state);
    if (item.approvalStatus) return String(item.approvalStatus);
    if (item.qualityStatus) return String(item.qualityStatus);
    if (item.subvalue) return String(item.subvalue);
    if (item.cancellation === "Yes") return "Cancelled";
    return "";
  };

  // Auto-generate status options if missing
  const effectiveFilterOptions = useMemo(() => {
    if (filterOptions && filterOptions.length > 0) {
      return filterOptions;
    }
    const foundStatuses = new Set<string>();
    data.forEach((item) => {
      const st = getItemStatusString(item);
      if (st && st.trim()) {
        foundStatuses.add(st.trim());
      }
    });

    if (foundStatuses.size === 0) {
      return [
        { label: "All Statuses", value: "all" },
        { label: "Active", value: "active" },
        { label: "Pending", value: "pending" },
        { label: "Draft", value: "draft" },
        { label: "Completed", value: "completed" },
      ];
    }

    const opts = [{ label: "All Statuses", value: "all" }];
    foundStatuses.forEach((st) => {
      opts.push({
        label: st.charAt(0).toUpperCase() + st.slice(1),
        value: st.toLowerCase(),
      });
    });
    return opts;
  }, [filterOptions, data]);

  // Auto-generate sort options if missing
  const effectiveSortOptions = useMemo(() => {
    if (sortOptions && sortOptions.length > 0) {
      return sortOptions;
    }
    return [
      { label: "Most Recent", value: "recent" },
      { label: "Oldest", value: "oldest" },
      { label: "Name (A → Z)", value: "name_asc" },
      { label: "Name (Z → A)", value: "name_desc" },
    ];
  }, [sortOptions]);

  // Fallback search predicate
  const effectiveSearchPredicate = (item: T, term: string): boolean => {
    if (searchPredicate) return searchPredicate(item, term);
    const s = term.toLowerCase();
    return JSON.stringify(item).toLowerCase().includes(s);
  };

  // Fallback filter predicate — trust parent filterPredicate when provided.
  const effectiveFilterPredicate = (item: T, filterVal: string): boolean => {
    if (!filterVal || filterVal === "all") return true;
    if (filterPredicate) return filterPredicate(item, filterVal);
    const itemSt = getItemStatusString(item).toLowerCase().replace(/\s+/g, "-");
    const normFilter = filterVal.toLowerCase().replace(/\s+/g, "-");
    return itemSt === normFilter || itemSt.includes(normFilter);
  };

  // Fallback sort predicate
  const defaultSortComparator = (a: any, b: any, sortVal: string): number => {
    if (sortPredicate) {
      const res = sortPredicate(a, b, sortVal);
      if (res !== 0) return res;
    }

    const getItemDate = (obj: any): number => {
      const d = obj?.created_at || obj?.createdAt || obj?.createdDate || obj?.date || obj?.updatedAt;
      if (d) return new Date(d).getTime();
      return Number(obj?.id) || 0;
    };

    const getItemNameStr = (obj: any): string => {
      return (
        obj?.customerName ||
        obj?.vendorName ||
        obj?.name ||
        obj?.title ||
        obj?.rfqNumber ||
        obj?.poNumber ||
        obj?.sales_order_number ||
        obj?.job_number ||
        obj?.partNo ||
        obj?.contractNo ||
        obj?.grnNumber ||
        obj?.jobNumber ||
        ""
      );
    };

    const getItemVal = (obj: any): number => {
      return Number(obj?.total || obj?.total_amount || obj?.totalPurchaseAmount || obj?.amount) || 0;
    };

    if (sortVal === "recent" || sortVal === "desc") {
      return getItemDate(b) - getItemDate(a);
    }
    if (sortVal === "oldest" || sortVal === "asc") {
      return getItemDate(a) - getItemDate(b);
    }
    if (sortVal === "name_asc" || sortVal === "alphabetical") {
      return getItemNameStr(a).localeCompare(getItemNameStr(b));
    }
    if (sortVal === "name_desc") {
      return getItemNameStr(b).localeCompare(getItemNameStr(a));
    }
    if (sortVal === "high_low") {
      return getItemVal(b) - getItemVal(a);
    }
    if (sortVal === "low_high") {
      return getItemVal(a) - getItemVal(b);
    }
    return 0;
  };

  const filteredData = useMemo(() => {
    let filtered = Array.isArray(data) ? data : [];
    if (searchTerm) {
      filtered = filtered.filter((item) => effectiveSearchPredicate(item, searchTerm));
    }

    if (effectiveActiveFilter) {
      filtered = filtered.filter((item) => effectiveFilterPredicate(item, effectiveActiveFilter));
    }

    const getItemSearchFields = (obj: any) => {
      if (!obj || typeof obj !== "object") return [];
      return [
        {
          text:
            obj.customerName ||
            obj.vendorName ||
            obj.itemName ||
            obj.itemTitle ||
            obj.name ||
            obj.title ||
            obj.rfqNumber ||
            obj.poNumber ||
            obj.sales_order_number ||
            obj.job_number ||
            obj.partNo ||
            obj.contractNo ||
            obj.grnNumber ||
            obj.jobNumber ||
            obj.inspectionNumber ||
            "",
          weight: 1.0,
        },
        {
          text: obj.customerCode || obj.vendorCode || obj.itemId || obj.code || "",
          weight: 0.9,
        },
        {
          text:
            obj.company ||
            obj.customer?.customerName ||
            obj.vendor?.vendorName ||
            obj.itemSubtitle ||
            obj.subtitle ||
            obj.scope ||
            obj.subject ||
            "",
          weight: 0.8,
        },
        {
          text:
            obj.emailAddress ||
            obj.email ||
            obj.customer_email ||
            obj.customer_name ||
            obj.speciality ||
            obj.description ||
            "",
          weight: 0.5,
        },
      ];
    };

    const trimmedSearch = searchTerm.trim();
    return [...filtered].sort((a, b) => {
      if (trimmedSearch) {
        const scoreA = calculateItemRelevance(getItemSearchFields(a), trimmedSearch);
        const scoreB = calculateItemRelevance(getItemSearchFields(b), trimmedSearch);
        if (scoreB !== scoreA) {
          return scoreB - scoreA;
        }
      }
      return defaultSortComparator(a, b, effectiveActiveSort || sortOrder);
    });
  }, [data, searchTerm, effectiveActiveFilter, effectiveActiveSort, sortOrder, searchPredicate, filterPredicate, sortPredicate]);

  const totalItems = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const sortGetter = columns.find((col) => col.header === columnSort?.header)?.sortValue;
  const orderedData =
    columnSort && sortGetter
      ? [...filteredData].sort((a, b) => {
          const x = sortGetter(a);
          const y = sortGetter(b);
          if (x === "" || y === "") return x === y ? 0 : x === "" ? 1 : -1; // khali values aakhir mein
          const diff =
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
          return columnSort.dir === "asc" ? diff : -diff;
        })
      : filteredData;
  const currentItems = orderedData.slice(startIndex, endIndex);

  const getPageNumbers = () => {
    const pages: Array<{ label: string | number; isEllipsis?: boolean; targetPage?: number }> = [];

    if (totalPages <= 4) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push({ label: i, targetPage: i });
      }
      return pages;
    }

    if (currentPage >= totalPages - 2) {
      const start = Math.max(1, totalPages - 2);
      if (start > 1) {
        pages.push({ label: 1, targetPage: 1 });
        if (start > 2) {
          pages.push({ label: "...", isEllipsis: true, targetPage: Math.max(1, currentPage - 3) });
        }
      }
      for (let i = start; i <= totalPages; i++) {
        if (!pages.some((p) => p.label === i)) {
          pages.push({ label: i, targetPage: i });
        }
      }
      return pages;
    }

    const windowStart = currentPage;
    const windowEnd = Math.min(totalPages - 1, currentPage + 2);

    for (let i = windowStart; i <= windowEnd; i++) {
      pages.push({ label: i, targetPage: i });
    }

    if (windowEnd < totalPages - 1) {
      pages.push({
        label: "...",
        isEllipsis: true,
        targetPage: Math.min(totalPages, currentPage + 3),
      });
    }

    if (!pages.some((p) => p.label === totalPages)) {
      pages.push({ label: totalPages, targetPage: totalPages });
    }

    return pages;
  };

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortOrder, effectiveActiveFilter, effectiveActiveSort]);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const actionAnchorRef = useRef<HTMLDivElement>(null);
  const statusAnchorRef = useRef<HTMLDivElement>(null);
  const sortAnchorRef = useRef<HTMLDivElement>(null);

  const defaultGetItemId = (item: any): string | number => {
    if (getItemId) return getItemId(item);
    return item?.id ?? JSON.stringify(item);
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onSelectionChange) return;
    if (e.target.checked) {
      const allIds = currentItems.map(defaultGetItemId);
      const newSelection = Array.from(new Set([...selectedIds, ...allIds]));
      onSelectionChange(newSelection);
    } else {
      const currentIds = currentItems.map(defaultGetItemId);
      const newSelection = selectedIds.filter(id => !currentIds.includes(id));
      onSelectionChange(newSelection);
    }
  };

  const handleSelectRow = (e: React.ChangeEvent<HTMLInputElement>, id: string | number) => {
    if (!onSelectionChange) return;
    if (e.target.checked) {
      onSelectionChange([...selectedIds, id]);
    } else {
      onSelectionChange(selectedIds.filter(selId => selId !== id));
    }
  };

  const isAllCurrentSelected = currentItems.length > 0 && currentItems.every(item => selectedIds.includes(defaultGetItemId(item)));

  const handleClearSelection = () => {
    if (onSelectionChange) onSelectionChange([]);
  };

  const handleSelectAllCurrentPage = () => {
    if (onSelectionChange) {
      const currentIds = currentItems.map(defaultGetItemId);
      onSelectionChange(Array.from(new Set([...selectedIds, ...currentIds])));
      toast.success(`Selected ${currentItems.length} items`);
    }
  };

  const toggleRowExpansion = (e: React.MouseEvent, id: string | number) => {
    e.stopPropagation();
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Card
      padding="none"
      className={
        isCatalogV2
          ? catalogSplitEmbedded
            ? "relative z-10 w-full min-w-0 max-w-full flex flex-1 flex-col min-h-0 justify-start !border-0 !rounded-none !shadow-none hover:!shadow-none hover:!translate-y-0 bg-white"
            : `relative z-10 w-full min-w-0 max-w-full flex flex-1 flex-col min-h-0 justify-start !border !border-[#E8E8E8] !shadow-none hover:!shadow-none hover:!translate-y-0 hover:!border-[#E8E8E8] bg-white ${
                connectedDetailPanel
                  ? "!rounded-[10px] !rounded-r-none !border-r-0"
                  : "!rounded-[10px]"
              }`
          : "relative z-10 w-full min-w-0 max-w-full h-auto flex flex-col justify-start"
      }
    >
      {(title || description || headerActions) && (
        <div
          className={
            isCatalogV2
              ? "px-4 sm:px-5 pt-4 sm:pt-5 pb-0 flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-0"
              : "px-4 sm:px-6 py-4 sm:py-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          }
        >
          <div>
            {title && (
              <h3
                className={
                  isCatalogV2
                    ? `${poppins} text-[22px] font-bold leading-none text-black`
                    : "text-[16px] sm:text-[18px] font-bold text-gray-900 tracking-tight"
                }
              >
                {title}
              </h3>
            )}
            {description && (
              <p
                className={
                  isCatalogV2
                    ? `${poppins} text-base font-medium leading-none text-[#727272] mt-2`
                    : "text-xs sm:text-sm text-gray-500 mt-0.5 sm:mt-1 font-medium"
                }
              >
                {description}
              </p>
            )}
          </div>
          {headerActions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {headerActions}
            </div>
          )}
        </div>
      )}
      <div
        ref={toolbarRef}
        className={
          isCatalogV2
            ? `px-4 sm:px-5 pb-4 pt-3 bg-white w-full max-w-full relative z-20 flex flex-col gap-2.5 border-0 ${
                compactToolbar ? "" : "sm:flex-row sm:flex-wrap sm:items-center sm:gap-3"
              }`
            : "p-3 sm:p-4 flex flex-wrap items-center gap-2 sm:gap-3 bg-white rounded-t-xl w-full max-w-full relative z-20"
        }
      >
          {/* Action Dropdown Button — Always Functional */}
          {!isCatalogV2 && (
          <div className="relative shrink-0" ref={actionAnchorRef}>
            <button
              onClick={() => {
                setIsActionOpen(!isActionOpen);
                setIsStatusOpen(false);
                setIsFilterOpen(false);
              }}
              className={`flex items-center px-3.5 sm:px-5 py-2 sm:py-2.5 bg-[#F0F0F0] rounded-full text-xs sm:text-[14px] font-semibold transition-all whitespace-nowrap ${selectedIds.length > 0
                  ? 'text-[#A00000] bg-red-50 hover:bg-red-100 ring-2 ring-[#A00000]/20'
                  : 'text-gray-700 hover:bg-[#E5E5E5]'
                }`}
            >
              Action {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
              <ChevronDown className={`w-4 h-4 ml-1.5 transition-transform duration-200 ${isActionOpen ? 'rotate-180' : ''}`} />
            </button>

            <AppAnchoredPanel
              anchorRef={actionAnchorRef}
              isOpen={isActionOpen}
              onClose={() => setIsActionOpen(false)}
              align="left"
              minPanelWidth={224}
              panelRole="menu"
              exitMs={160} className="!p-0 overflow-hidden tb-menu"
            >
              <div className="w-56 flex flex-col">
                {selectedIds.length > 0 ? (
                  <>
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      {selectedIds.length} item{selectedIds.length > 1 ? 's' : ''} selected
                    </div>
                    {renderBulkActions ? (
                      <div onClick={() => setIsActionOpen(false)}>
                        {renderBulkActions(selectedIds, handleClearSelection)}
                      </div>
                    ) : (
                      <>
                        {onExport && (
                          <button
                            onClick={() => {
                              const selectedItems = data.filter(item => selectedIds.includes(defaultGetItemId(item)));
                              onExport(selectedItems.length > 0 ? selectedItems : filteredData);
                              setIsActionOpen(false);
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 flex items-center gap-2 transition-colors border-b border-gray-50"
                          >
                            <Upload className="w-4 h-4 text-gray-500" />
                            Export Selected ({selectedIds.length})
                          </button>
                        )}
                        {allowDelete && (
                          <button
                            onClick={() => {
                              toast.error(`Deleted ${selectedIds.length} items (simulation)`);
                              handleClearSelection();
                              setIsActionOpen(false);
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-red-50 text-red-600 flex items-center gap-2 font-medium transition-colors border-b border-gray-50"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                            Delete Selected ({selectedIds.length})
                          </button>
                        )}
                      </>
                    )}
                    <button
                      onClick={() => {
                        handleClearSelection();
                        setIsActionOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-gray-500 hover:bg-gray-50 font-medium transition-colors border-t border-gray-100"
                    >
                      Deselect All
                    </button>
                  </>
                ) : (
                  <>
                    <div className="p-3 bg-blue-50/60 border-b border-blue-100 flex items-start gap-2 text-xs text-blue-800">
                      <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                      <span>Select row checkboxes to apply bulk actions</span>
                    </div>
                    {onSelectionChange && (
                      <button
                        onClick={() => {
                          handleSelectAllCurrentPage();
                          setIsActionOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 flex items-center gap-2 transition-colors border-b border-gray-50"
                      >
                        <CheckSquare className="w-4 h-4 text-gray-500" />
                        Select All Visible ({currentItems.length})
                      </button>
                    )}
                    {onExport && (
                      <button
                        onClick={() => {
                          setIsActionOpen(false);
                          if (disableCsvDatePrompt) {
                            void onExport(filteredData);
                          } else {
                            setCsvModalOpen(true);
                          }
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 flex items-center gap-2 transition-colors border-b border-gray-50"
                      >
                        <Upload className="w-4 h-4 text-gray-500" />
                        Export All Records ({filteredData.length})
                      </button>
                    )}
                    {allowDelete && (
                      <button
                        onClick={() => {
                          toast("Please check at least one row checkbox first.", { icon: "ℹ️" });
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-gray-400 flex items-center gap-2 cursor-pointer hover:bg-gray-50 transition-colors border-b border-gray-50"
                      >
                        <Trash2 className="w-4 h-4 text-gray-300" />
                        Delete Selected (0)
                      </button>
                    )}
                    <button
                      onClick={() => {
                        toast("Please check at least one row checkbox first.", { icon: "ℹ️" });
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-400 flex items-center gap-2 cursor-pointer hover:bg-gray-50 transition-colors"
                    >
                      <Tag className="w-4 h-4 text-gray-300" />
                      Change Status (0)
                    </button>
                  </>
                )}
              </div>
            </AppAnchoredPanel>
          </div>
          )}

          {/* Search Box */}
          {!hideSearch && (
          <div
            className={
              isCatalogV2
                ? "relative w-full min-w-0 max-w-[484px] shrink-0 order-1"
                : "relative w-[min(100%,280px)] shrink-0"
            }
          >
            <input
              type="text"
              className={
                isCatalogV2
                  ? catalogV2SearchInputClass
                  : "block w-full pl-4 pr-10 sm:pl-5 sm:pr-12 py-2 sm:py-2.5 border border-gray-200 shadow-sm rounded-full text-xs sm:text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-300/60 focus:border-gray-300 transition-all bg-white truncate"
              }
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <div
              className={`absolute inset-y-0 flex items-center pointer-events-none ${
                isCatalogV2 ? "left-0 pl-3" : "right-0 pr-3 sm:pr-5"
              }`}
            >
              <Search className="h-4 w-4 text-gray-400" strokeWidth={2.5} />
            </div>
          </div>
          )}

          <div
            className={
              isCatalogV2
                ? `flex flex-wrap items-center gap-2 min-w-0 order-2 ${
                    compactToolbar ? "w-full justify-start" : "w-full sm:w-auto sm:ml-auto sm:justify-end"
                  }`
                : "flex flex-wrap items-center gap-2 min-w-0 ml-auto"
            }
          >
          {customActions}
          {extraToolbarActions && extraToolbarActions(filteredData)}
          {onExport && (
            <button
              onClick={() => {
                if (disableCsvDatePrompt) {
                  void onExport(filteredData);
                } else {
                  setCsvModalOpen(true);
                }
              }}
              className={
                isCatalogV2
                  ? catalogToolbarBtnClass
                  : "flex items-center px-3.5 sm:px-5 py-2 sm:py-2.5 bg-[#F0F0F0] rounded-full text-xs sm:text-[14px] font-medium text-gray-600 hover:bg-[#E5E5E5] transition-colors shrink-0 whitespace-nowrap"
              }
            >
              {!isCatalogV2 && <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5 sm:mr-2" />}
              Export
            </button>
          )}
          {isCatalogV2 && toolbarAfterExport}

          {/* Filter (Status) Dropdown Button — Always Functional */}
          <div className="relative shrink-0" ref={statusAnchorRef}>
            <button
              onClick={() => {
                setIsStatusOpen(!isStatusOpen);
                setIsActionOpen(false);
                setIsFilterOpen(false);
              }}
              className={
                isCatalogV2
                  ? catalogToolbarBtnClass
                  : "flex items-center px-3.5 sm:px-5 py-2 sm:py-2.5 bg-[#F0F0F0] rounded-full text-xs sm:text-[14px] font-medium text-gray-700 hover:bg-[#E5E5E5] transition-colors whitespace-nowrap"
              }
            >
              {(() => {
                const selected = effectiveFilterOptions.find(opt => opt.value.toLowerCase() === effectiveActiveFilter.toLowerCase());
                return selected && selected.value !== 'all' && selected.value !== '' ? selected.label : 'Filter';
              })()}
              <ChevronDown className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ml-1.5 transition-transform duration-200 ${isStatusOpen ? 'rotate-180' : ''}`} />
            </button>
            <AppAnchoredPanel
              anchorRef={statusAnchorRef}
              isOpen={isStatusOpen}
              onClose={() => setIsStatusOpen(false)}
              align="right"
              minPanelWidth={192}
              panelRole="menu"
              exitMs={160} className="!p-0 overflow-hidden tb-menu"
            >
              <div className="w-48 flex flex-col">
                {effectiveFilterOptions.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      handleFilterChange(opt.value);
                      setIsStatusOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors ${effectiveActiveFilter.toLowerCase() === opt.value.toLowerCase() ? 'text-[#A00000] font-bold bg-red-50/50' : 'text-gray-700'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </AppAnchoredPanel>
          </div>

          {/* Sort Red Button — Always Functional */}
          <div className="relative shrink-0" ref={sortAnchorRef}>
            <button
              onClick={() => {
                setIsFilterOpen(!isFilterOpen);
                setIsActionOpen(false);
                setIsStatusOpen(false);
              }}
              className={`flex items-center justify-center gap-1.5 bg-[#A00000] text-white rounded-2xl text-xs sm:text-[14px] font-medium hover:bg-[#8A0E1A] transition-colors shadow-[inset_4px_4px_12px_5px_#FF000096] whitespace-nowrap shrink-0 ${
                isCatalogV2 ? "min-w-[100px] sm:min-w-[121px] h-[41px] px-3 sm:px-4" : "px-3.5 sm:px-6 py-2 sm:py-2.5 rounded-full"
              }`}
            >
              {(() => {
                const selected = effectiveSortOptions.find(opt => opt.value === effectiveActiveSort);
                return selected && selected.value !== '' && selected.value !== 'recent' ? selected.label : 'Sort';
              })()}
              <ArrowUpDown className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ml-1.5 transition-transform duration-200 ${isFilterOpen ? 'rotate-180' : ''}`} />
            </button>
            <AppAnchoredPanel
              anchorRef={sortAnchorRef}
              isOpen={isFilterOpen}
              onClose={() => setIsFilterOpen(false)}
              align="right"
              minPanelWidth={192}
              panelRole="menu"
              exitMs={160} className="!p-0 overflow-hidden tb-menu"
            >
              <div className="w-48 flex flex-col">
                {effectiveSortOptions.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      handleSortChange(opt.value);
                      setSortOrder(opt.value === 'oldest' || opt.value === 'asc' ? 'asc' : 'desc');
                      setIsFilterOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors ${effectiveActiveSort === opt.value ? 'text-[#A00000] font-bold bg-red-50/50' : 'text-gray-700'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </AppAnchoredPanel>
          </div>
          </div>
      </div>

      {/* Table Data View */}
      <div
        className={
          isCatalogV2
            ? "overflow-x-auto custom-scrollbar px-3 sm:px-5 pb-0 w-full max-w-full min-w-0 min-h-0 border-t border-[#E8E8E8]"
            : "overflow-x-auto custom-scrollbar px-2 sm:px-4 pb-1 w-full max-w-full min-w-0 min-h-0"
        }
      >
        <table
          className={`text-[14px] text-left border-collapse ${tableLayout === 'fixed' ? 'table-fixed w-full' : 'w-full min-w-max'}`}
          style={tableMinWidth != null ? { minWidth: tableMinWidth } : undefined}
        >
          <thead
            className={
              isCatalogV2
                ? `${poppins} bg-[#F2F2F2] text-black font-medium text-[13px] leading-none`
                : "bg-[#F5F5F5] text-[#A00000] font-semibold text-[14px]"
            }
          >
            <tr className={isCatalogV2 ? "h-[47px] border-x border-b border-[#E8E8E8]" : undefined}>
              {selectable && (
                <th
                  className={
                    isCatalogV2
                      ? "px-4 w-[50px] whitespace-nowrap rounded-tl-[8px] border-r border-[#E8E8E8]"
                      : "px-5 py-4 w-[50px] whitespace-nowrap rounded-l-full border-r-2 border-white"
                  }
                >
                  <input
                    type="checkbox"
                    className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000] cursor-pointer"
                    checked={isAllCurrentSelected}
                    onChange={handleSelectAll}
                  />
                </th>
              )}
              {renderExpandedRow && (
                <th className="px-3 py-4 w-[40px] whitespace-nowrap border-r-2 border-white">
                </th>
              )}
              {columns.map((col, idx) => {
                const isLast = idx === columns.length - 1;
                const isFirst = idx === 0 && !selectable;
                return (
                  <th
                    key={idx}
                    className={
                      isCatalogV2
                        ? `px-4 sm:px-5 text-center whitespace-nowrap border-r border-[#E8E8E8] last:border-r-0 ${col.className || ""} ${isLast ? "rounded-tr-[8px]" : ""} ${isFirst ? "rounded-tl-[8px]" : ""}`
                        : `px-5 sm:px-6 py-4 text-center border-r-2 border-white last:border-r-0 whitespace-nowrap ${col.className || ""} ${isLast ? "rounded-r-full" : ""} ${isFirst ? "rounded-l-full" : ""}`
                    }
                  >
                    {col.sortValue ? (
                      <button type="button" className="th-sort" onClick={() => toggleColumnSort(col.header)}>
                        {col.header}
                        {columnSort?.header !== col.header ? (
                          <ArrowUpDown size={13} className="opacity-40" />
                        ) : columnSort.dir === "asc" ? (
                          <ArrowUp size={14} />
                        ) : (
                          <ArrowDown size={14} />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={isCatalogV2 ? "bg-white" : "bg-white divide-y divide-gray-50"}>
            {currentItems.length > 0 ? (
              currentItems.map((item, rowIdx) => {
                const id = defaultGetItemId(item);
                const isSelected = selectedIds.includes(id);
                const isActive = activeRowId != null && id === activeRowId;
                const isExpanded = expandedRows.has(id);
                const isLastCatalogRow = isCatalogV2 && rowIdx === currentItems.length - 1;
                const catalogRowClass = isCatalogV2
                  ? `h-[53px] box-border bg-white border-x border-[#E8E8E8] border-t-0 ${
                      isLastCatalogRow ? "border-b-0" : "border-b border-[#E8E8E8]"
                    } ${
                      isActive
                        ? "bg-[#FFF8F8] shadow-[inset_3px_0_0_#A00000]"
                        : isSelected
                          ? "bg-red-50/40"
                          : "hover:bg-[#FAFAFA]"
                    }`
                  : "";
                return (
                  <React.Fragment key={id}>
                    <tr
                      style={isCatalogV2 ? undefined : { animationDelay: `${rowIdx * 50}ms` }}
                      onClick={onRowClick ? () => onRowClick(item) : undefined}
                      className={`transition-colors group ${onRowClick ? "cursor-pointer" : ""} ${
                        isCatalogV2
                          ? catalogRowClass
                          : `${isActive
                          ? "bg-red-50/90 border-l-4 border-[#A00000] text-gray-900 font-medium [&_.text-gray-900]:text-gray-900 [&_.text-gray-800]:text-gray-900 [&_.text-gray-700]:text-gray-900 [&_.text-gray-600]:text-gray-800 [&_.text-gray-500]:text-gray-700 [&_.text-gray-400]:text-gray-600 [&_.item-type-pill]:!bg-red-100 [&_.item-type-pill]:!text-[#A00000] [&_.item-type-pill]:ring-1 [&_.item-type-pill]:ring-[#A00000]/30"
                          : isSelected
                            ? "bg-red-50/30"
                            : "hover:bg-slate-50 hover:shadow-[inset_3px_0_0_#A00000]"
                        }`
                      } ${!isCatalogV2 && !isActive && !isSelected && getRowClassName ? getRowClassName(item) : ""} ${
                        isCatalogV2 && !isActive && !isSelected && getRowClassName ? getRowClassName(item) : ""
                      }`}
                    >
                      {selectable && (
                        <td className={isCatalogV2 ? "px-3 h-[53px] align-middle" : "px-6 py-4"}>
                          <input
                            type="checkbox"
                            className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000] cursor-pointer"
                            checked={isSelected}
                            onChange={(e) => handleSelectRow(e, id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </td>
                      )}
                      {renderExpandedRow && (
                        <td className="px-3 py-4">
                          <button
                            onClick={(e) => toggleRowExpansion(e, id)}
                            className="p-1 rounded hover:bg-gray-200/50 transition-colors text-gray-500"
                          >
                            <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                          </button>
                        </td>
                      )}
                      {columns.map((col, colIdx) => {
                        const content = col.cell(item);
                        const isActionCol =
                          col.linkable === false ||
                          col.header === "" ||
                          col.header.toLowerCase() === "action" ||
                          col.header.toLowerCase() === "actions";
                        return (
                          <td
                            key={colIdx}
                            className={`${isCatalogV2 ? "px-3 sm:px-4 h-[53px] align-middle" : "px-5 sm:px-6 py-4"} ${col.className || ""} ${tableLayout === 'fixed' && !isActionCol && col.truncateCell !== false ? 'truncate' : ''}`}
                          >
                            {getRowLink && !isActionCol ? (
                              <Link to={getRowLink(item)} className="block w-full h-full text-inherit no-underline">
                                {content}
                              </Link>
                            ) : (
                              content
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    {isExpanded && renderExpandedRow && (
                      <tr className="bg-gray-50/30 border-b border-gray-100/50">
                        <td colSpan={columns.length + (selectable ? 1 : 0) + 1} className="p-0">
                          {renderExpandedRow(item)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            ) : (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="px-6 py-8 text-center text-gray-500">
                  No records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Table Pagination */}
      <div
        className={
          isCatalogV2
            ? `px-4 sm:px-5 py-3 border-t border-[#E8E8E8] bg-white flex flex-col sm:flex-row items-center justify-between gap-3 relative z-10 shrink-0 ${poppins}`
            : "px-6 py-3 border-t border-gray-100 bg-white flex flex-col md:flex-row items-center justify-between gap-4 relative z-10 sm:pr-20"
        }
      >
        <div
          className={
            isCatalogV2
              ? "flex items-center gap-3"
              : "text-sm text-gray-500 flex items-center gap-3"
          }
        >
          <span className={isCatalogV2 ? catalogV2PaginationSummaryClass : undefined}>
            Showing {totalItems === 0 ? 0 : startIndex + 1}-{endIndex} of {totalItems} records
          </span>
        </div>
        {boxedPagination ? (
          <BoxedPager page={currentPage} total={totalPages} items={getPageNumbers()} onPage={setCurrentPage} />
        ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <div className="flex flex-wrap items-center gap-1">
            {getPageNumbers().map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (item.targetPage) {
                    setCurrentPage(item.targetPage);
                  }
                }}
                title={item.isEllipsis ? `Jump to page ${item.targetPage}` : `Page ${item.label}`}
                className={`h-8 min-w-[32px] px-2 flex items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                  item.label === currentPage
                    ? "bg-[#A00000] text-white"
                    : item.isEllipsis
                    ? "text-gray-500 hover:bg-gray-100 hover:text-[#A00000] font-bold cursor-pointer"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages || totalPages === 0}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
        )}
      </div>

      {onExport && !disableCsvDatePrompt && (
        <SalesOrderReportDownloadModal
          open={csvModalOpen}
          onClose={() => !csvBusy && setCsvModalOpen(false)}
          busy={csvBusy}
          title={title ? `Export ${title} CSV` : "Export CSV"}
          description="Choose a date range for the CSV export (Europe/London)."
          confirmLabel="Download CSV"
          busyLabel="Exporting…"
          allowAllDates
          getMatchCount={(s, e) =>
            filterRowsByDateRange(filteredData, s, e, getExportDate).length
          }
          onDownload={async (startDate, endDate) => {
            const rowsInRange = filterRowsByDateRange(
              filteredData,
              startDate,
              endDate,
              getExportDate
            );
            if (!rowsInRange.length) {
              toast.error("No records found in the selected date range");
              return;
            }
            setCsvBusy(true);
            try {
              await Promise.resolve(onExport(rowsInRange));
              setCsvModalOpen(false);
            } finally {
              setCsvBusy(false);
            }
          }}
        />
      )}
    </Card>
  );
}

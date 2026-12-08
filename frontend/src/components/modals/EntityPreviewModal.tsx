import React, { useState, useEffect } from "react";
import { X, Edit2 } from "lucide-react";
import { api } from "../../lib/api";
import { CommentPanel } from "../ui/CommentPanel";
import { AttachmentPreview } from "../shared/AttachmentPreview";

export interface PreviewFieldConfig {
  label: string;
  key: string;
}

export interface EntityPreviewModalProps {
  entityId: number | string;
  entityName: string;
  onClose: () => void;
  onEdit?: () => void;
  editUrl?: string;
  fetchUrl: string;
  dataKey: string;
  topFields: PreviewFieldConfig[];
  bottomFields: PreviewFieldConfig[];
  /** Optional block below the field grids (e.g. linked items directory). */
  extraContent?: React.ReactNode;
}

export const EntityPreviewModal: React.FC<EntityPreviewModalProps> = ({
  entityId,
  entityName,
  onClose,
  onEdit,
  editUrl,
  fetchUrl,
  dataKey,
  topFields,
  bottomFields,
  extraContent,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [mobileTab, setMobileTab] = useState<"details" | "comments">("details");

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await api.get(fetchUrl);
        if (res.data && res.data[dataKey]) {
          setData(res.data[dataKey]);
        }
      } catch (err) {
        console.error(`Failed to fetch ${entityName}`, err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [entityId, fetchUrl, dataKey, entityName]);

  const InputField = ({ label, value }: { label: string; value: any }) => (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-bold text-gray-900 pl-1">{label}</label>
      <div className="text-[14px] font-medium text-gray-900 bg-white border border-gray-200 rounded-xl px-4 py-2 min-h-[44px] flex items-center shadow-sm">
        {value || "-"}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-0 sm:p-4 md:p-6 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-300 fill-mode-both"
      onClick={onClose}
    >
      <div
        className="relative w-full h-full sm:h-[85vh] max-w-[1200px] bg-white rounded-none sm:rounded-2xl shadow-2xl flex flex-col sm:flex-row overflow-hidden animate-in fade-in zoom-in-95 slide-in-from-bottom-12 duration-500 ease-out fill-mode-both"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: entity details */}
        <div className={`flex-1 flex-col relative h-full min-h-0 ${mobileTab === "details" ? "flex" : "hidden sm:flex"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-gray-100 bg-gray-50/50 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={onClose}
                className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-full transition-colors text-gray-700 bg-white shadow-sm border border-gray-200 shrink-0"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              </button>
              <h2 className="text-sm sm:text-base font-bold text-gray-900 truncate">{entityName} Preview</h2>
            </div>

            {/* Mobile Tab Switcher */}
            <div className="flex sm:hidden items-center p-0.5 bg-gray-200/70 rounded-full">
              <button
                type="button"
                onClick={() => setMobileTab("details")}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${mobileTab === "details" ? "bg-[#A00000] text-white shadow-sm" : "text-gray-600"
                  }`}
              >
                Details
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("comments")}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${mobileTab === "comments" ? "bg-[#A00000] text-white shadow-sm" : "text-gray-600"
                  }`}
              >
                Comments
              </button>
            </div>

            {onEdit && (
              <a
                href={editUrl || "#"}
                onClick={(e) => {
                  if (!editUrl) {
                    e.preventDefault();
                    onEdit();
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 bg-[#F1F5F9] text-gray-700 rounded-xl text-xs sm:text-[13px] font-bold hover:bg-[#E2E8F0] transition-colors border border-gray-200 shadow-sm"
              >
                <Edit2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Edit
              </a>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-4 sm:px-10 py-6 custom-scrollbar">
            {loading ? (
              <div className="flex justify-center items-center h-48">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#A00000]" />
              </div>
            ) : (
              <div className="space-y-7">
                {data?.profilePicture && (
                  <div className="mb-2 flex items-center justify-center sm:justify-start">
                    <img
                      src={data.profilePicture}
                      alt="Profile"
                      className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md bg-gray-50"
                    />
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6">
                  {topFields.map((f, i) => (
                    <InputField key={i} label={f.label} value={data?.[f.key]} />
                  ))}
                </div>

                <div className="flex items-center justify-between mb-4 mt-2">
                  <label className="text-[14px] font-bold text-gray-900">Point Of Contact</label>
                </div>

                <div className="bg-white border border-gray-100 p-4 rounded-2xl shadow-sm">
                  {data?.pointsOfContact ? (
                    (() => {
                      let pocs: any[] = [];
                      try {
                        const parsed =
                          typeof data.pointsOfContact === "string"
                            ? JSON.parse(data.pointsOfContact)
                            : data.pointsOfContact;
                        if (Array.isArray(parsed)) pocs = parsed;
                      } catch {
                        /* ignore */
                      }
                      return pocs.length > 0 ? (
                        pocs.map((poc: any, i: number) => (
                          <div key={i} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 mb-4 last:mb-0">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                              <div className="flex flex-col gap-1.5">
                                <span className="text-[12px] font-bold text-gray-900 pl-1">Name</span>
                                <div className="text-[14px] font-medium text-gray-900 bg-white border border-gray-200 rounded-xl px-4 py-2 min-h-[44px] flex items-center shadow-sm">
                                  {poc.fullName || poc.name || "-"}
                                </div>
                              </div>
                              <div className="flex flex-col gap-1.5">
                                <span className="text-[12px] font-bold text-gray-900 pl-1">Phone</span>
                                <div className="text-[14px] font-medium text-gray-900 bg-white border border-gray-200 rounded-xl px-4 py-2 min-h-[44px] flex items-center shadow-sm">
                                  {poc.phoneNumber || poc.phone || "-"}
                                </div>
                              </div>
                              <div className="flex flex-col gap-1.5">
                                <span className="text-[12px] font-bold text-gray-900 pl-1">Email</span>
                                <div className="text-[14px] font-medium text-gray-900 break-words bg-white border border-gray-200 rounded-xl px-4 py-2 min-h-[44px] flex items-center shadow-sm">
                                  {poc.emailAddress || poc.email || "-"}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-sm text-gray-400 italic py-2">No points of contact added.</div>
                      );
                    })()
                  ) : (
                    <div className="text-sm text-gray-400 italic py-2">No points of contact added.</div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6">
                  {bottomFields.map((f, i) => (
                    <InputField key={i} label={f.label} value={data?.[f.key]} />
                  ))}
                </div>

                {extraContent && <div className="pt-2">{extraContent}</div>}

                {/* Attachments */}
                <div className="pt-2">
                  <h3 className="text-[14px] font-bold text-gray-900 mb-3">Attachments</h3>
                  {data?.attachments &&
                    (Array.isArray(data.attachments)
                      ? data.attachments.length > 0
                      : Boolean(data.attachments)) ? (
                    (() => {
                      let atts: any[] = [];
                      if (Array.isArray(data.attachments)) {
                        atts = data.attachments;
                      } else if (typeof data.attachments === "string") {
                        // Attachments may be stored as a JSON string (e.g. '["/uploads/..pdf"]')
                        // Try to parse JSON first, fallback to comma-split or single string.
                        try {
                          const parsed = JSON.parse(data.attachments);
                          if (Array.isArray(parsed)) atts = parsed;
                          else if (parsed) atts = [parsed];
                        } catch {
                          if (data.attachments.includes(",")) {
                            atts = data.attachments.split(",").map((s: string) => s.trim()).filter(Boolean);
                          } else {
                            atts = [data.attachments];
                          }
                        }
                      } else if (data.attachments) {
                        atts = [data.attachments];
                      }

                      atts = atts
                        .flatMap((item) => {
                          if (typeof item === "string" && item.includes(",")) {
                            return item.split(",").map((s) => s.trim());
                          }
                          return item;
                        })
                        .filter(Boolean);

                      return atts.map((rawPath: string, i: number) => {
                        let path = rawPath;
                        if (!path.startsWith("http") && !path.startsWith("/")) {
                          path = `/uploads/${path}`;
                        }
                        const fileName = path.split("/").pop() || path;

                        return (
                          <div
                            key={i}
                            className="flex items-center justify-between p-3 bg-white border border-gray-200 shadow-sm rounded-xl mb-3"
                          >
                            <AttachmentPreview
                              path={path}
                              name={fileName}
                              className="w-full"
                              thumbnailClassName="h-10 w-10"
                              popupClassName="left-0"
                            />
                            <div className="text-[11px] text-gray-400 font-medium">Uploaded</div>
                          </div>
                        );
                      });
                    })()
                  ) : (
                    <div className="text-sm text-gray-400 italic py-2">No attachments.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: shared comment panel (same as customer edit drawer) */}
        <div className={`w-full sm:w-[400px] flex-col bg-white border-l border-gray-200 shrink-0 h-full min-h-0 ${mobileTab === "comments" ? "flex" : "hidden sm:flex"}`}>
          <div className="sm:hidden flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50/50">
            <h3 className="text-sm font-bold text-gray-900">Comments</h3>
            <button
              type="button"
              onClick={() => setMobileTab("details")}
              className="text-xs font-semibold text-[#A00000] underline"
            >
              ← Back to Details
            </button>
          </div>
          <CommentPanel entityId={entityId} entityType={entityName.toLowerCase()} />
        </div>
      </div>
    </div>
  );
};

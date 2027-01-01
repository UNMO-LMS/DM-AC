import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  FileUp,
  FolderOpen,
  Loader2,
  MapPin,
  MessageSquare,
  Pencil,
  Truck,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { CommentPanel } from "../../components/ui/CommentPanel";
import { AttachmentPreview } from "../../components/shared/AttachmentPreview";
import { getInitials } from "../../lib/entityColor";
import { api } from "../../lib/api";
import { AttachmentLightbox, type LightboxFile } from "../../components/shared/AttachmentLightbox";
import { CommentsSkeleton, VendorPreviewSkeletonBody } from "./VendorPreviewSkeleton";
import "./vendorPreview.css";

const CARD = "bg-white border border-[#E8E8E8] rounded-[11px] overflow-hidden";
const CARD_HEADER = "flex items-center justify-between gap-2 h-[37px] px-3 bg-[#FFF1F2]";
const CARD_TITLE = "m-0 text-[12px] font-semibold text-[#252525]";
const LABEL = "text-[9.5px] font-semibold uppercase tracking-[0.3px] text-[#666666]";
const VALUE = "text-[11px] font-semibold text-[#252525] break-words";
const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A8000A]/40";

/** Attachments backend se array, JSON string ya comma list ki shakal ma aa sakte hain. */
function parsePaths(raw: unknown): string[] {
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = raw;
    }
  }
  const list = Array.isArray(parsed) ? parsed.flat(2) : [parsed];
  return list
    .flatMap((item) => (typeof item === "string" ? item.split(",") : []))
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseContacts(raw: unknown): any[] {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const Field: React.FC<{ label: string; value?: React.ReactNode; badge?: "blue" | "tbc" }> = ({
  label,
  value,
  badge,
}) => {
  const isTbc = typeof value === "string" && value.trim().toUpperCase() === "TBC";
  const tone = isTbc ? "bg-[#FFF8E8] text-[#9B641C]" : badge === "blue" ? "bg-[#EFF5FF] text-[#315B9B]" : "";
  return (
    <div className="min-w-0">
      <div className={LABEL}>{label}</div>
      <div className="mt-1">
        {!value ? (
          <span className={VALUE}>—</span>
        ) : tone ? (
          <span className={`inline-block rounded px-1.5 py-0.5 text-[10.5px] font-semibold break-words ${tone}`}>
            {value}
          </span>
        ) : (
          <span className={VALUE}>{value}</span>
        )}
      </div>
    </div>
  );
};

const AddressPanel: React.FC<{ title: string; icon: React.ReactNode; text?: string }> = ({ title, icon, text }) => (
  <div className="vp-lift min-h-[76px] rounded-[9px] border border-[#E5E5E5] bg-[#F3F3F3] p-3">
    <div className={`flex items-center gap-1.5 ${LABEL}`}>
      {icon}
      {title}
    </div>
    <p className="m-0 mt-2 text-[11px] leading-[15px] text-[#333333] whitespace-pre-line break-words">
      {text || "—"}
    </p>
  </div>
);

export const VendorPreviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [vendor, setVendor] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activityOpen, setActivityOpen] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [viewer, setViewer] = useState<{ files: LightboxFile[]; index: number } | null>(null);
  const closeViewer = useCallback(() => setViewer(null), []);
  const setViewerIndex = useCallback((index: number) => setViewer((v) => (v ? { ...v, index } : v)), []);

  /** Comment attachments ke links bhi naye tab ki jagah overlay ma */
  const openCommentFile = (e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest?.("a[href]");
    const url = link?.getAttribute("href") || "";
    if (!url.includes("uploads/")) return;
    e.preventDefault();
    const name = (link?.querySelector("img")?.alt || link?.textContent || url.split("/").pop() || "Attachment").trim();
    setViewer({ files: [{ url, name }], index: 0 });
  };

  const loadVendor = useCallback(async () => {
    const res = await api.get(`/api/vendors/${id}`);
    return res.data?.vendor ?? null;
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadVendor()
      .then((v) => {
        if (!cancelled) setVendor(v);
      })
      .catch((err) => {
        console.error("Failed to fetch Vendor", err);
        if (!cancelled) setVendor(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadVendor]);

  const goBack = () => {
    // "default" key = page seedha URL se khula, history ma peeche kuch nahi
    if (location.key === "default") navigate("/vendors");
    else navigate(-1);
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("entityType", "vendor");
      formData.append("file", file);
      const res = await api.post("/api/uploads", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const path: string = res.data?.filePath || "";
      if (!path) throw new Error("Upload path missing");
      // Save se pehle taaza list lo, taake kisi aur ki upload ki hui file na mite
      const latest = await loadVendor();
      if (!latest) throw new Error("Vendor not found");
      const attachments = [...parsePaths(latest.attachments), path];
      await api.put(`/api/vendors/${id}`, { attachments });
      setVendor({ ...latest, attachments });
      toast.success("File uploaded");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload file");
    } finally {
      setUploading(false);
    }
  };

  const contacts = parseContacts(vendor?.pointsOfContact);
  const attachments = parsePaths(vendor?.attachments);
  const files: LightboxFile[] = attachments.map((raw) => {
    const url = raw.startsWith("http") || raw.startsWith("/") ? raw : `/uploads/${raw}`;
    const fileName = url.split("/").pop() || url;
    // server ka lagaya hua "1776864391034-636429846-" prefix na dikhayein
    return { url, name: fileName.replace(/^\d{10,}-\d+-/, "") };
  });

  return (
    <DashboardLayout hideHeader>
      <div className="min-h-full bg-[#F8F9FB]">
        <header className="sticky top-0 z-20 flex h-[44px] items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white pl-[26px] pr-[17px]">
          <div className="flex min-w-0 items-center">
            <button
              type="button"
              onClick={goBack}
              aria-label="Back to vendors"
              title="Back"
              className={`mr-2.5 rounded p-1 text-[#252525] hover:bg-gray-100 transition-colors cursor-pointer ${FOCUS}`}
            >
              <ArrowLeft size={15} />
            </button>
            <span className="h-[29px] w-[3px] shrink-0 bg-[#A8000A]" />
            <h1 className="m-0 ml-2.5 truncate text-[14px] font-[650] text-[#252525]">Vendor Preview</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!activityOpen && (
              <button
                type="button"
                onClick={() => setActivityOpen(true)}
                className={`inline-flex h-[27px] items-center gap-1.5 rounded-[5px] border border-[#E5E7EB] bg-white px-3 text-[11px] font-semibold text-[#444444] hover:bg-gray-50 transition-colors cursor-pointer ${FOCUS}`}
              >
                <MessageSquare size={12} />
                Show activity
              </button>
            )}
            <Link
              to={`/vendors/edit/${id}`}
              className={`inline-flex h-[27px] min-w-[100px] items-center justify-center gap-1.5 rounded-[5px] bg-[#A8000A] px-3 text-[11px] font-semibold text-white hover:bg-[#870008] transition-colors duration-150 ${FOCUS}`}
            >
              <Pencil size={12} />
              Edit Vendor
            </Link>
          </div>
        </header>

        {loading ? (
          <VendorPreviewSkeletonBody />
        ) : !vendor ? (
          <div className="px-[17px] py-16 text-center">
            <p className="m-0 text-[13px] font-semibold text-[#252525]">Could not load this vendor</p>
            <Link to="/vendors" className="mt-2 inline-block text-[12px] font-semibold text-[#A8000A] underline">
              Back to Vendor Management
            </Link>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 items-start gap-[18px] px-[17px] pt-[22px] pb-28 ${
              activityOpen ? "md:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,66.5fr)_minmax(0,33.5fr)]" : ""
            }`}
          >
            <div className="flex min-w-0 flex-col gap-[13px]">
              <section className={`vp-rise ${CARD}`} style={{ animationDelay: "0ms" }}>
                <div className={CARD_HEADER}>
                  <h2 className={CARD_TITLE}>Vendor Overview</h2>
                </div>
                <div className="flex gap-4 p-[18px]">
                  {vendor.profilePicture && (
                    <img
                      src={vendor.profilePicture}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-full border border-[#E8E8E8] object-cover"
                    />
                  )}
                  <div className="grid flex-1 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Vendor Name" value={vendor.vendorName} />
                    <Field label="Phone Number" value={vendor.phoneNo} />
                    <Field label="Email" value={vendor.emailAddress} />
                    <Field label="Speciality" value={vendor.speciality} badge="blue" />
                    <Field label="Shipping Method" value={vendor.shippingMethod} />
                    <Field label="Payment Terms" value={vendor.paymentTerms} />
                  </div>
                </div>
              </section>

              <section className={`vp-rise ${CARD}`} style={{ animationDelay: "70ms" }}>
                <div className={CARD_HEADER}>
                  <h2 className={CARD_TITLE}>Point Of Contact</h2>
                </div>
                {contacts.length === 0 ? (
                  <p className="m-0 p-[18px] text-[11px] text-[#777777]">No points of contact added.</p>
                ) : (
                  contacts.map((poc, i) => {
                    const name = poc.fullName || poc.name || "—";
                    const role = poc.designation || poc.jobTitle || poc.position || poc.role;
                    return (
                      <div
                        key={i}
                        className="flex flex-col gap-3 border-t border-[#F0F0F0] px-[18px] py-[18px] first:border-t-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FCE5E7] text-[11px] font-semibold text-[#8B2631]">
                            {name === "—" ? "—" : getInitials(name)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-semibold text-[#252525]">{name}</div>
                            {role && <div className="truncate text-[10px] text-[#777777]">{role}</div>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-x-10 gap-y-2">
                          <Field label="Phone" value={poc.phoneNumber || poc.phone} />
                          <Field label="Email" value={poc.emailAddress || poc.email} />
                        </div>
                      </div>
                    );
                  })
                )}
              </section>

              <section className={`vp-rise ${CARD}`} style={{ animationDelay: "140ms" }}>
                <div className={CARD_HEADER}>
                  <h2 className={CARD_TITLE}>Addresses</h2>
                </div>
                <div className="grid grid-cols-1 gap-3 p-[18px] sm:grid-cols-2">
                  <AddressPanel title="Billing Address" icon={<MapPin size={12} />} text={vendor.billingAddress} />
                  <AddressPanel title="Shipping Address" icon={<Truck size={12} />} text={vendor.shippingAddress} />
                </div>
              </section>

              <section className="vp-rise rounded-[11px] border border-[#E8E8E8] bg-white" style={{ animationDelay: "210ms" }}>
                <div className={`${CARD_HEADER} rounded-t-[10px]`}>
                  <h2 className={CARD_TITLE}>Attachments</h2>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className={`inline-flex items-center gap-1.5 rounded-[5px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[10px] font-medium text-[#444444] hover:bg-gray-50 transition-colors disabled:opacity-60 cursor-pointer ${FOCUS}`}
                  >
                    {uploading ? <Loader2 size={11} className="animate-spin" /> : <FileUp size={11} />}
                    {uploading ? "Uploading…" : "Upload File"}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void handleUpload(file);
                    }}
                  />
                </div>
                {attachments.length === 0 ? (
                  <div className="flex min-h-[110px] flex-col items-center justify-center p-3 text-center">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F5] text-[#666666]">
                      <FolderOpen size={16} />
                    </span>
                    <div className="mt-[7px] text-[11px] font-semibold text-[#252525]">No attachments yet</div>
                    <div className="mt-1.5 text-[10px] text-[#777777]">
                      Upload ISO certificates, vendor agreements, or price lists.
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 p-[18px]">
                    {files.map((file, i) => (
                      <button
                        key={attachments[i]}
                        type="button"
                        onClick={() => setViewer({ files, index: i })}
                        aria-label={`View ${file.name}`}
                        className={`vp-lift block w-full rounded-[9px] border border-[#E5E5E5] bg-white p-2 text-left cursor-pointer ${FOCUS}`}
                      >
                        <AttachmentPreview
                          path={file.url}
                          name={file.name}
                          interactive={false}
                          showHoverPreview={false}
                          className="w-full pointer-events-none"
                          thumbnailClassName="h-10 w-10"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* hidden (unmount nahi) taake likha hua comment close karne par na ude */}
            <aside
              onClickCapture={openCommentFile}
              className={`vp-rise h-[480px] min-w-0 flex-col overflow-hidden rounded-[11px] border border-[#E5E7EB] bg-white ${
                activityOpen ? "flex" : "hidden"
              }`}
            >
              <CommentPanel
                entityId={Number(id)}
                entityType="vendor"
                onClose={() => setActivityOpen(false)}
                loadingState={<CommentsSkeleton />}
                emptyState={
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EEEEEE] bg-[#F5F5F5] text-[#666666]">
                      <MessageSquare size={15} />
                    </span>
                    <div className="mt-[7px] text-[11px] font-semibold text-[#252525]">No comments yet</div>
                    <div className="mt-1.5 max-w-[270px] text-[10px] text-[#777777]">
                      Add a note about lead times, pricing, or payment terms.
                    </div>
                  </div>
                }
              />
            </aside>
          </div>
        )}
      </div>
      {viewer && (
        <AttachmentLightbox
          files={viewer.files}
          index={viewer.index}
          onIndexChange={setViewerIndex}
          onClose={closeViewer}
        />
      )}
    </DashboardLayout>
  );
};

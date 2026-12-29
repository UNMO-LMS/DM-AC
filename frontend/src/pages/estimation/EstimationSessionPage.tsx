import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileText, Send } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { useEstimation } from "../../hooks/useEstimation";
import type { EstimateBomLine, EstimateRoutingOp } from "../../types/estimation.types";

function formatBytes(n: number | null | undefined) {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export const EstimationSessionPage: React.FC = () => {
  const { id } = useParams();
  const sessionId = Number(id);
  const {
    session,
    loading,
    loadSession,
    scan,
    confirm,
    chat,
    cost,
    saveBomRouting,
    patchForm,
  } = useEstimation();

  const [ask, setAsk] = useState("");
  const [grade, setGrade] = useState("");
  const [acceptUnknownGrade, setAcceptUnknownGrade] = useState(false);
  const [bom, setBom] = useState<EstimateBomLine[]>([]);
  const [routing, setRouting] = useState<EstimateRoutingOp[]>([]);

  useEffect(() => {
    if (!sessionId) return;
    loadSession(sessionId).catch((e) => toast.error(e.message));
  }, [sessionId, loadSession]);

  useEffect(() => {
    if (!session) return;
    setGrade(session.grade || "");
    setBom((session.proposedBom || []) as EstimateBomLine[]);
    setRouting((session.proposedRouting || []) as EstimateRoutingOp[]);
  }, [session]);

  const ex = session?.extraction;
  const pdfUrl = useMemo(() => {
    if (!session?.fileUrl) return null;
    return session.fileUrl.startsWith("http") ? session.fileUrl : session.fileUrl;
  }, [session?.fileUrl]);

  const onScan = async () => {
    try {
      const res = await scan(sessionId);
      if (res.ok) toast.success("Scan complete");
      else toast.error(res.message || "Scan incomplete");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const onConfirm = async () => {
    try {
      const threads =
        ex?.threads?.map((t) => t.spec).join(", ") ||
        String(session?.confirmedFields?.threads || "");
      const res = await confirm(sessionId, {
        material: session?.material || ex?.materialFamily || undefined,
        grade: grade || null,
        tolerances: ex?.generalTolerance || undefined,
        threads,
        acceptUnknownGrade: acceptUnknownGrade || !grade,
      });
      if (res.data?.extractionConfirmed) toast.success("Extraction confirmed");
      else toast(res.message || "Check grade / confirm again", { icon: "ℹ️" });
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const onSaveBomRouting = async () => {
    try {
      await saveBomRouting(sessionId, bom, routing);
      toast.success("BOM & routing saved");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const onCost = async () => {
    try {
      const res = await cost(sessionId);
      if (res.ok) toast.success(`Total £${res.cost?.totalCost?.toFixed(2) ?? "—"}`);
      else toast.error(res.message || "Missing inputs");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const onSend = async () => {
    const msg = ask.trim();
    if (!msg) return;
    setAsk("");
    try {
      await chat(sessionId, msg);
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  if (!session && loading) {
    return (
      <DashboardLayout>
        <div className="p-8 text-slate-600">Loading estimation…</div>
      </DashboardLayout>
    );
  }

  if (!session) {
    return (
      <DashboardLayout>
        <div className="p-8">
          <p className="text-slate-600">Session not found.</p>
          <Link to="/estimation" className="text-[#C8102E] underline">
            Back to Estimation
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <nav className="text-sm text-slate-500">
              Dashboard / Sales / Estimation /{" "}
              <span className="font-semibold text-[#C8102E]">CALCULATION OF PRICES</span>
            </nav>
            <p className="mt-1 text-sm text-slate-600">Update Estimation Details</p>
          </div>
          <div className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm">
            {today}
          </div>
        </div>

        <TagGatedSection entityType="estimation" sectionKey="estimation_session" entityId={id ? Number(id) : null}>
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: preview + scan */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-center text-lg font-bold tracking-wide">CALCULATION OF PRICES</h2>
            <div className="mb-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              {pdfUrl ? (
                <iframe title="Drawing preview" src={pdfUrl} className="h-[420px] w-full" />
              ) : (
                <div className="flex h-[420px] items-center justify-center text-slate-500">
                  No preview
                </div>
              )}
            </div>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Item Name</span>
                <input
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                  value={session.itemName || ""}
                  onChange={(e) =>
                    patchForm(sessionId, { itemName: e.target.value }).catch(() => undefined)
                  }
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Material</span>
                <input
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                  value={session.material || ""}
                  onChange={(e) =>
                    patchForm(sessionId, { material: e.target.value }).catch(() => undefined)
                  }
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Quantity</span>
                <input
                  type="number"
                  min={1}
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                  value={session.quantity}
                  onChange={(e) =>
                    patchForm(sessionId, {
                      quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                    }).catch(() => undefined)
                  }
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Grade</span>
                <input
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                  value={grade}
                  placeholder="e.g. 2205"
                  onChange={(e) => setGrade(e.target.value)}
                />
              </label>
            </div>

            {ex && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-slate-800">
                <p className="mb-2 font-semibold">Confirm extraction before costing</p>
                <ul className="space-y-1 text-slate-700">
                  <li>Material: {session.material || ex.materialFamily || "—"}</li>
                  <li>Grade: {grade || ex.materialGrade || "(missing)"}</li>
                  <li>Tolerances: {ex.generalTolerance || "—"}</li>
                  <li>Threads: {ex.threads?.map((t) => t.spec).join(", ") || "—"}</li>
                  <li>Surface finish: {ex.surfaceFinish || "—"}</li>
                  <li>Scale: {ex.scale || "—"}</li>
                  <li>
                    Sizes:{" "}
                    {ex.dimensions?.length
                      ? ex.dimensions
                          .slice(0, 12)
                          .map((d) => d.value)
                          .join(", ")
                      : "—"}
                  </li>
                </ul>
                <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={acceptUnknownGrade}
                    onChange={(e) => setAcceptUnknownGrade(e.target.checked)}
                  />
                  Accept unknown grade
                </label>
                <button
                  type="button"
                  onClick={onConfirm}
                  className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                >
                  Confirm extraction
                </button>
                {session.extractionConfirmed && (
                  <span className="ml-2 text-xs font-medium text-emerald-700">Confirmed</span>
                )}
              </div>
            )}

            {(bom.length > 0 || routing.length > 0) && (
              <div className="mb-4 space-y-3 text-sm">
                <div>
                  <p className="mb-1 font-semibold text-slate-800">Proposed BOM</p>
                  {bom.map((b, i) => (
                    <div key={i} className="mb-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        className="col-span-1 rounded border px-2 py-1"
                        value={b.name}
                        onChange={(e) => {
                          const next = [...bom];
                          next[i] = { ...b, name: e.target.value };
                          setBom(next);
                        }}
                      />
                      <input
                        type="number"
                        step="0.01"
                        className="rounded border px-2 py-1"
                        placeholder="Qty/unit"
                        value={b.qtyPerUnit}
                        onChange={(e) => {
                          const next = [...bom];
                          next[i] = { ...b, qtyPerUnit: parseFloat(e.target.value) || 0 };
                          setBom(next);
                        }}
                      />
                      <input
                        type="number"
                        step="0.01"
                        className="rounded border px-2 py-1"
                        placeholder="Unit £"
                        value={b.unitPrice}
                        onChange={(e) => {
                          const next = [...bom];
                          next[i] = { ...b, unitPrice: parseFloat(e.target.value) || 0 };
                          setBom(next);
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <p className="mb-1 font-semibold text-slate-800">Proposed routing</p>
                  {routing.map((r, i) => (
                    <div key={i} className="mb-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <input
                        className="rounded border px-2 py-1"
                        value={r.operationName}
                        onChange={(e) => {
                          const next = [...routing];
                          next[i] = { ...r, operationName: e.target.value };
                          setRouting(next);
                        }}
                      />
                      <input
                        type="number"
                        className="rounded border px-2 py-1"
                        title="Setup min"
                        value={r.setupTimeMinutes}
                        onChange={(e) => {
                          const next = [...routing];
                          next[i] = { ...r, setupTimeMinutes: parseFloat(e.target.value) || 0 };
                          setRouting(next);
                        }}
                      />
                      <input
                        type="number"
                        className="rounded border px-2 py-1"
                        title="Runtime min/unit"
                        value={r.runtimePerUnitMinutes}
                        onChange={(e) => {
                          const next = [...routing];
                          next[i] = {
                            ...r,
                            runtimePerUnitMinutes: parseFloat(e.target.value) || 0,
                          };
                          setRouting(next);
                        }}
                      />
                      <input
                        type="number"
                        className="rounded border px-2 py-1"
                        title="£/h"
                        value={r.hourlyCostPerHour}
                        onChange={(e) => {
                          const next = [...routing];
                          next[i] = { ...r, hourlyCostPerHour: parseFloat(e.target.value) || 0 };
                          setRouting(next);
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onSaveBomRouting}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium"
                  >
                    Save BOM / routing
                  </button>
                  <button
                    type="button"
                    onClick={onCost}
                    className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
                  >
                    Calculate cost
                  </button>
                </div>
                {session.costResult && (
                  <p className="font-semibold text-slate-900">
                    Total: £{Number(session.costResult.totalCost).toFixed(2)} (qty{" "}
                    {session.costResult.quantity})
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={onScan}
              className="w-full rounded-md bg-[#C8102E] py-3 text-base font-semibold text-white shadow hover:bg-[#a50d25] disabled:opacity-60"
            >
              {loading ? "Working…" : "Scan quote"}
            </button>
          </div>

          {/* Right: AI Assistant */}
          <div className="flex min-h-[420px] lg:min-h-[640px] flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-bold text-slate-900">AI Assistant</h2>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="mb-2 font-semibold text-slate-800">Drawing Received</p>
                <div className="flex gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-[#C8102E]/10 text-[#C8102E]">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1 text-sm text-slate-700">
                    <p className="font-medium text-slate-900 break-words">{session.fileName || "drawing.pdf"}</p>
                    <p>
                      Format: PDF · Size: {formatBytes(session.fileSize)}
                    </p>
                  </div>
                </div>
              </div>

              {(session.chatMessages || []).map((m, i) => (
                <div
                  key={i}
                  className={`max-w-[95%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${
                    m.role === "user"
                      ? "ml-auto bg-[#C8102E] text-white"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {m.content}
                </div>
              ))}
            </div>
            <div className="border-t border-slate-200 p-4">
              <div className="flex gap-2">
                <input
                  value={ask}
                  onChange={(e) => setAsk(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onSend();
                  }}
                  placeholder="Ask anything…"
                  className="flex-1 rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#C8102E]"
                />
                <button
                  type="button"
                  onClick={onSend}
                  disabled={loading || !ask.trim()}
                  className="rounded-md bg-[#C8102E] px-3 text-white disabled:opacity-50"
                  aria-label="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};

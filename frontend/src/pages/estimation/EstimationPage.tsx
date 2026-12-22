import React, { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Upload } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { useEstimation } from "../../hooks/useEstimation";

const MATERIALS = [
  "Duplex",
  "Stainless Steel",
  "Mild Steel",
  "Aluminium",
  "Titanium",
  "Brass",
  "Other",
];

export const EstimationPage: React.FC = () => {
  const navigate = useNavigate();
  const { createSession, loading } = useEstimation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [itemName, setItemName] = useState("");
  const [specification, setSpecification] = useState("");
  const [quantity, setQuantity] = useState("10");
  const [material, setMaterial] = useState("");

  const onPick = useCallback((f: File | null | undefined) => {
    if (!f) return;
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Only PDF drawings are supported");
      return;
    }
    setFile(f);
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    onPick(e.dataTransfer.files?.[0]);
  };

  const onGenerate = async () => {
    if (!file) {
      toast.error("Please choose a PDF drawing");
      return;
    }
    try {
      const session = await createSession({
        file,
        itemName: itemName.trim(),
        specification: specification.trim(),
        quantity: Math.max(1, parseInt(quantity, 10) || 1),
        material: material.trim(),
      });
      toast.success("Drawing uploaded");
      navigate(`/estimation/session/${session.id}`);
    } catch (e: any) {
      toast.error(e?.message || "Upload failed");
    }
  };

  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <DashboardLayout hideHeader>
      <div className="mx-auto max-w-4xl px-4 py-6">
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

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <h1 className="mb-6 text-center text-xl font-bold tracking-wide text-slate-900 md:text-2xl">
            CALCULATION OF PRICES
          </h1>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`mb-8 flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-12 transition ${
              dragOver ? "border-[#C8102E] bg-red-50" : "border-slate-300 bg-slate-50/50"
            }`}
          >
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-lg bg-slate-200/80 text-slate-600">
              <Upload className="h-7 w-7" />
            </div>
            <p className="mb-4 text-sm text-slate-600">
              {file ? (
                <span className="font-medium text-slate-800">{file.name}</span>
              ) : (
                "Drag and drop your drawing here."
              )}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => onPick(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-md bg-[#C8102E] px-6 py-2.5 text-sm font-semibold text-white shadow hover:bg-[#a50d25]"
            >
              Choose File
            </button>
          </div>

          <div className="mb-8 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-slate-700">Item Name</span>
              <input
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g Bracket"
                className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-slate-700">Specification</span>
              <input
                value={specification}
                onChange={(e) => setSpecification(e.target.value)}
                placeholder="e.g dimensions"
                className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-slate-700">Quantity</span>
              <select
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E]"
              >
                {[1, 5, 10, 20, 25, 50, 100].map((n) => (
                  <option key={n} value={String(n)}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-slate-700">Material</span>
              <select
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E]"
              >
                <option value="">Select Material</option>
                {MATERIALS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onGenerate}
            className="w-full rounded-md bg-[#C8102E] py-3.5 text-base font-semibold text-white shadow-md hover:bg-[#a50d25] disabled:opacity-60"
          >
            {loading ? "Uploading…" : "Generate a quote"}
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
};

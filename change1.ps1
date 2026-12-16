# change4.ps1 - Job Details > 3D tab (CAD upload dropzone) - frontend only
# Code2 folder se:  .\change4.ps1        Wapis:  .\change4.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$tabPath = Join-Path $root 'frontend\src\components\jobs\detail\JobCadTab.tsx'
$cssPath = Join-Path $root 'frontend\src\components\jobs\detail\JobCadTab.css'
$pagePath = Join-Path $root 'frontend\src\pages\jobs\JobDetail.tsx'
$bak = Join-Path $root '.change-backups\change84-cad'

if ($Undo) {
  if (-not (Test-Path $bak)) { throw 'Backup nahi mila.' }
  Copy-Item (Join-Path $bak 'JobCadTab.tsx') $tabPath -Force
  $p = [System.IO.File]::ReadAllText($pagePath, $utf8).Replace('<JobCadTab jobId={job.id} catalogItemId={job.catalog_item_id} />', '<JobCadTab jobId={job.id} />')
  [System.IO.File]::WriteAllText($pagePath, $p, $utf8)
  Remove-Item $cssPath -Force -ErrorAction SilentlyContinue
  Remove-Item $bak -Recurse -Force
  Write-Host 'Undo ho gaya.'
  return
}

if (-not (Test-Path $tabPath) -or -not (Test-Path $pagePath)) { throw 'Files nahi milin. Code2 folder se chalao.' }
if ([System.IO.File]::ReadAllText($tabPath, $utf8).Contains('change84:')) { Write-Host '[skip] pehle se applied hai'; return }
$page = [System.IO.File]::ReadAllText($pagePath, $utf8)
$old = '<JobCadTab jobId={job.id} />'
if (-not $page.Contains($old)) { throw 'JobDetail.tsx mein JobCadTab wali line nahi mili. Koi file change nahi hui.' }

$tsx = @'
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Box, CloudUpload, Eye } from "lucide-react";
import toast from "react-hot-toast";
import { Button, ConfigProvider, Spin } from "antd";
import { jobService } from "../../../api/jobService";
import { cadService } from "../../../api/cadService";
import { STEP_ACCEPT, validateStepFile } from "../../../lib/cadUtils";
import "./JobCadTab.css";
import { CadViewerModal } from "../../cad/CadViewerModal";
import type { JobCadItemGroup } from "../../../types/job.types";
import type { CadModel } from "../../../types/cad.types";
import { CadStepViewer } from "../../cad/CadStepViewer";

const formatCadBytes = (bytes?: number) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

interface Props {
  jobId: number;
  catalogItemId?: number | null;
}

type FlatModel = CadModel & { itemName: string; itemCode: string };

export const JobCadTab: React.FC<Props> = ({ jobId, catalogItemId }) => {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<JobCadItemGroup[]>([]);
  const [viewerModel, setViewerModel] = useState<FlatModel | null>(null);
  const [selectedModel, setSelectedModel] = useState<FlatModel | null>(null);

  /* change84: upload linked catalog item par jata hai */
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadError(false);
      try {
        const data = await jobService.getCadModels(jobId);
        if (!cancelled) setGroups(data);
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jobId, reloadKey]);

  const canUpload = !!catalogItemId && !uploading;

  const uploadFiles = async (files: File[]) => {
    if (!catalogItemId || uploading || !files.length) return;
    setUploading(true);
    let done = 0;
    for (const file of files) {
      const invalid = validateStepFile(file);
      if (invalid) {
        toast.error(`${file.name}: ${invalid}`);
        continue;
      }
      try {
        await cadService.uploadItemModel(catalogItemId, file);
        done += 1;
      } catch (err: any) {
        toast.error(err?.response?.data?.message || `${file.name} upload nahi hui`);
      }
    }
    setUploading(false);
    if (done) {
      toast.success(`${done} model upload ho gaya`);
      setReloadKey((k) => k + 1);
    }
  };

  const renderDropzone = (compact: boolean) => (
    <>
      <button
        type="button"
        className={`jcad-drop ${compact ? "is-compact" : ""} ${dragging ? "is-dragging" : ""}`}
        disabled={!canUpload}
        aria-busy={uploading}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (canUpload) setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void uploadFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <span className="jcad-icon">{uploading ? <Spin /> : <CloudUpload size={26} />}</span>
        {!compact && <strong>No 3D model attached</strong>}
        <span className="jcad-hint">
          {uploading
            ? "Uploading..."
            : catalogItemId
              ? "Drop files here or click to add"
              : "Pehle is job ko catalog item se link karo"}
        </span>
        <small>Upload CAD files from the linked catalog item. STEP (.step, .stp), max 200MB.</small>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={STEP_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void uploadFiles(files);
        }}
      />
    </>
  );

  const allModels = useMemo<FlatModel[]>(
    () =>
      groups.flatMap((g) =>
        (g.cadModels || []).map((m) => ({
          id: m.id,
          itemId: g.itemId,
          fileName: m.fileName || "CAD Model",
          rawUrl: m.rawUrl || `/api/items/${g.itemId}/cad-models/${m.id}/raw`,
          thumbnailUrl: m.thumbnailUrl,
          fileSize: m.fileSize,
          uploadedAt: m.uploadedAt,
          itemName: g.itemName,
          itemCode: g.itemCode,
        }))
      ),
    [groups]
  );

  useEffect(() => {
    if (!selectedModel && allModels.length) setSelectedModel(allModels[0]);
  }, [allModels, selectedModel]);

  const viewerSiblings = useMemo(() => {
    if (!viewerModel) return [];
    return allModels.filter((m) => m.itemId === viewerModel.itemId);
  }, [allModels, viewerModel]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spin size="large" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="jcad-drop" role="alert">
        <strong>3D models load nahi hue</strong>
        <Button htmlType="button" onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }}>
          Retry
        </Button>
      </div>
    );
  }

  if (!allModels.length) return renderDropzone(false);

  return (
    <>
      <div className="space-y-4">
        {/* Rotating preview (selected model) */}
        {selectedModel && (
          <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{selectedModel.fileName}</p>
                <p className="text-xs text-gray-500 truncate">{selectedModel.itemName} {"\u00b7"} {selectedModel.itemCode}</p>
              </div>
              <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
                <Button
                  htmlType="button"
                  icon={<Eye className="w-3.5 h-3.5" />}
                  onClick={() => setViewerModel(selectedModel)}
                >
                  Open
                </Button>
              </ConfigProvider>
            </div>
            <CadStepViewer itemId={selectedModel.itemId} model={selectedModel} autoRotate className="h-[320px]" />
          </div>
        )}

        {/* File list */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {allModels.map((model) => {
            const thumb = model.thumbnailUrl;
            const active = selectedModel?.id === model.id && selectedModel?.itemId === model.itemId;
            return (
              <button
                key={`${model.itemId}-${model.id}`}
                type="button"
                onClick={() => setSelectedModel(model)}
                className={`group text-left flex items-center gap-4 p-4 bg-white border rounded-xl hover:border-[#A00000] hover:shadow-md transition-all cursor-pointer ${
                  active ? "border-[#A00000] bg-[#FFF7F7]" : "border-gray-100"
                }`}
              >
                <div className="w-16 h-16 rounded-lg bg-[#F3E8FF] flex items-center justify-center shrink-0 overflow-hidden">
                  {thumb ? (
                    <img src={thumb} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <Box className="w-6 h-6 text-[#7C3AED]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate group-hover:text-[#A00000]">
                    {model.fileName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {model.itemName} {"\u00b7"} {model.itemCode}
                  </p>
                  {model.fileSize != null && (
                    <p className="text-[11px] text-gray-400 mt-0.5">{formatCadBytes(model.fileSize)}</p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {renderDropzone(true)}
      </div>

      <CadViewerModal
        open={!!viewerModel}
        itemId={viewerModel?.itemId || 0}
        model={viewerModel}
        models={viewerSiblings}
        title={viewerModel ? `${viewerModel.itemName} \u2014 3D Model` : undefined}
        readOnly
        onClose={() => setViewerModel(null)}
        onSelectModel={(m) => {
          const match = allModels.find((x) => x.id === m.id && x.itemId === m.itemId);
          if (match) setViewerModel(match);
        }}
      />
    </>
  );
};
'@

$css = @'
/* change84: 3D tab dropzone */
.jcad-drop { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; min-height: 440px; padding: 20px; border: 1px dashed #d9dde2; border-radius: 9px; background: #f3f4f6; font-family: Inter, Arial, sans-serif; text-align: center; color: #202124; cursor: pointer; transition: background 0.15s ease, border-color 0.15s ease; }
.jcad-drop.is-compact { min-height: 150px; }
.jcad-drop:disabled { cursor: default; }
.jcad-drop.is-dragging { background: #fcedee; border: 2px dashed #a30d19; color: #a30d19; }
.jcad-drop.is-dragging .jcad-icon { color: #a30d19; }
.jcad-drop:focus-visible { outline: 2px solid #a30d19; outline-offset: 2px; }
.jcad-icon { display: flex; align-items: center; justify-content: center; width: 57px; height: 57px; margin-bottom: 17px; border: 1px solid #e5e7eb; border-radius: 50%; background: #fff; color: #737983; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04); }
.jcad-drop strong { font-size: 16px; font-weight: 700; line-height: 22px; margin-bottom: 5px; }
.jcad-hint { font-size: 14px; line-height: 20px; color: #777; margin-bottom: 3px; }
.jcad-drop small { font-size: 12px; line-height: 18px; color: #777; }
'@

New-Item -ItemType Directory -Path $bak -Force | Out-Null
Copy-Item $tabPath (Join-Path $bak 'JobCadTab.tsx') -Force
[System.IO.File]::WriteAllText($cssPath, $css, $utf8)
[System.IO.File]::WriteAllText($tabPath, $tsx, $utf8)
[System.IO.File]::WriteAllText($pagePath, $page.Replace($old, '<JobCadTab jobId={job.id} catalogItemId={job.catalog_item_id} />'), $utf8)
Write-Host '[ok] 1. JobCadTab.css'
Write-Host '[ok] 2. JobCadTab.tsx (dropzone + upload)'
Write-Host '[ok] 3. JobDetail.tsx (catalog item id)'
Write-Host 'change4 lag gaya. 3D tab kholo (Ctrl+Shift+R).  Wapis:  .\change4.ps1 -Undo'
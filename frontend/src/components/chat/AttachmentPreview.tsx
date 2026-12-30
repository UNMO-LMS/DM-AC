import React, { useEffect, useRef, useState } from "react";
import { Modal } from "antd";
import { Eye, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";

/** Shows a file before it is sent. */
const FileView: React.FC<{ file: File }> = ({ file }) => {
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const isText = /\.(txt|csv|log)$/i.test(file.name);

  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    if (isText) void file.slice(0, 100_000).text().then(setText);
    return () => URL.revokeObjectURL(next);
  }, [file, isText]);

  if (!url) return null;
  if (file.type.startsWith("image/")) return <img src={url} alt={file.name} className="block mx-auto max-w-full max-h-[70vh] object-contain" />;
  if (file.type.startsWith("video/")) return <video src={url} controls autoPlay className="w-full max-h-[70vh]" />;
  if (file.type.startsWith("audio/")) return <audio src={url} controls autoPlay className="w-full" />;
  if (file.type === "application/pdf") return <iframe src={url} title={file.name} className="w-full h-[70vh] border-0" />;
  if (isText) return <pre className="max-h-[70vh] overflow-auto text-xs whitespace-pre-wrap">{text}</pre>;
  return (
    <p className="text-center py-6">
      This file type cannot be previewed here.{" "}
      <a href={url} download={file.name} className="font-semibold text-[var(--tc-primary)]">
        Download to open
      </a>
    </p>
  );
};

export const AttachmentPreview: React.FC = () => {
  const { pendingAttachments, removeAttachment } = useChat();
  const [viewing, setViewing] = useState<File | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // A file that was removed or sent closes its own preview.
  const open = pendingAttachments.some((a) => a.file === viewing);
  if (!pendingAttachments.length) return null;

  return (
    <div ref={rootRef} className="flex flex-wrap gap-2 px-3 lg:px-[17px] pt-[7px]">
      {pendingAttachments.map((a, i) => (
        <div key={i} className="relative flex items-center gap-2 bg-[var(--tc-canvas)] border border-[var(--tc-border)] rounded-[10px] px-2 py-1.5 text-[length:var(--tc-text-small)] font-semibold">
          <button type="button" title="View" aria-label={`View ${a.file.name}`} onClick={() => setViewing(a.file)} className="flex items-center gap-2 cursor-pointer hover:opacity-80">
            {a.previewUrl ? (
              <img src={a.previewUrl} alt="" className="w-[25px] h-[25px] rounded-md object-cover" />
            ) : (
              <span>{"\u{1F4CE}"}</span>
            )}
            <span className="max-w-[120px] truncate text-[var(--tc-heading)]">{a.file.name}</span>
            <Eye className="w-3.5 h-3.5 text-[var(--tc-primary)]" />
          </button>
          <button type="button" aria-label={`Remove ${a.file.name}`} onClick={() => removeAttachment(i)} className="text-[var(--tc-muted)] hover:text-[var(--tc-heading)]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}

      <Modal
        open={open}
        title={<span className="block truncate pr-6">{viewing?.name}</span>}
        footer={null}
        centered
        destroyOnHidden
        width={720}
        getContainer={() => rootRef.current?.closest<HTMLElement>(".tc-floating") ?? document.body}
        onCancel={() => setViewing(null)}
      >
        {viewing && <FileView file={viewing} />}
      </Modal>
    </div>
  );
};

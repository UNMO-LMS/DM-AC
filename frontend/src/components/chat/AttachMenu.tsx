import React, { useEffect, useRef, useState } from "react";
import { Button, Modal, Popover } from "antd";
import { FileText, Image, Music, Paperclip, UploadCloud, Video, X } from "lucide-react";
import toast from "react-hot-toast";
import { useChat } from "../../contexts/ChatContext";

const MAX_MB = 200;
const KINDS = [
  { key: "photo", label: "Photo", accept: "image/*", hint: "JPG, PNG, GIF or WebP", Icon: Image },
  { key: "video", label: "Video", accept: "video/*", hint: "MP4, MOV or WebM", Icon: Video },
  { key: "audio", label: "Audio", accept: "audio/*", hint: "MP3, M4A, WAV or OGG", Icon: Music },
  { key: "document", label: "Document", accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.dwg,.dxf,.step,.stp", hint: "PDF, Office, CAD or ZIP", Icon: FileText },
] as const;
type Kind = (typeof KINDS)[number];

const size = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

const Preview: React.FC<{ file: File }> = ({ file }) => {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  if (!url) return null;
  if (file.type.startsWith("image/")) return <img src={url} alt="" className="w-full max-h-32 object-contain rounded-md" />;
  if (file.type.startsWith("video/")) return <video src={url} controls className="w-full max-h-32 rounded-md" />;
  if (file.type.startsWith("audio/"))
    return (
      <>
        <div className="tc-wave" aria-hidden="true">
          {Array.from({ length: 36 }, (_, i) => (
            <i key={i} style={{ height: 6 + ((i * 37) % 23), animationDelay: `${i * 15}ms` }} />
          ))}
        </div>
        <audio src={url} controls className="w-full h-8" />
      </>
    );
  return null;
};

/** Paperclip: a list of attachment types, then a drop card for the chosen one. */
export const AttachMenu: React.FC = () => {
  const { addAttachment, activeConversationId } = useChat();
  const [menuOpen, setMenuOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const container = () => buttonRef.current?.closest<HTMLElement>(".tc-floating") ?? document.body;

  const close = () => {
    setKind(null);
    setFiles([]);
    setOver(false);
  };
  useEffect(close, [activeConversationId]);

  const take = (list: FileList | null) => {
    if (!kind) return;
    const picked = Array.from(list ?? []).filter((file) => {
      const fits = kind.key === "document" || file.type.startsWith(kind.accept.replace("*", ""));
      if (!fits) toast.error(`${file.name} is not a ${kind.label.toLowerCase()} file`);
      else if (file.size > MAX_MB * 1048576) toast.error(`${file.name} is larger than ${MAX_MB} MB`);
      else return true;
      return false;
    });
    setFiles((current) => [...current, ...picked]);
  };

  const menu = (
    <div className="tc-actions">
      {KINDS.map((k) => (
        <button
          key={k.key}
          type="button"
          className="tc-act"
          onClick={() => {
            setMenuOpen(false);
            setKind(k);
          }}
        >
          <k.Icon className="w-4 h-4 text-[var(--tc-primary)]" />
          Attach {k.label.toLowerCase()}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen} trigger="click" arrow={false} placement="topLeft" content={menu}>
        <button ref={buttonRef} type="button" aria-label="Attach" aria-expanded={menuOpen} className="tc-tool">
          <Paperclip className="w-4 h-4" strokeWidth={1.8} />
        </button>
      </Popover>

      <Modal
        open={!!kind}
        title={`Attach ${kind?.label.toLowerCase() ?? ""}`}
        width={360}
        centered
        getContainer={container}
        onCancel={close}
        okText="Add to message"
        okButtonProps={{ disabled: files.length === 0 }}
        onOk={() => {
          files.forEach(addAttachment);
          close();
        }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept={kind?.accept}
          onChange={(e) => {
            take(e.target.files);
            e.target.value = "";
          }}
        />
        <div
          className={`tc-drop ${over ? "tc-drop-over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files);
          }}
        >
          <UploadCloud className="w-8 h-8 text-[var(--tc-muted)]" />
          <p className="font-semibold">Drag and drop here</p>
          <p className="text-xs text-[var(--tc-muted)]">
            {kind?.hint}, up to {MAX_MB} MB
          </p>
          <Button size="small" onClick={() => inputRef.current?.click()}>
            Browse files
          </Button>
        </div>

        <ul className="mt-3 flex flex-col gap-2 max-h-[35vh] overflow-y-auto">
          {files.map((file, i) => (
            <li key={`${file.name}-${file.lastModified}-${i}`} className="tc-file">
              <div className="flex items-center gap-2">
                <span className="flex-1 min-w-0 truncate font-semibold">{file.name}</span>
                <span className="text-xs text-[var(--tc-muted)]">{size(file.size)}</span>
                <Button type="text" size="small" aria-label={`Remove ${file.name}`} icon={<X className="w-3.5 h-3.5" />} onClick={() => setFiles((c) => c.filter((_, x) => x !== i))} />
              </div>
              <Preview file={file} />
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
};

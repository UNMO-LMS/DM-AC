import React, { useState, useRef } from "react";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { supportApiService } from "../../api/supportApiService";
import {
  X,
  Send,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
} from "lucide-react";
import toast from "react-hot-toast";

interface SupportCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SUPPORT_CATEGORIES = [
  "Technical / System Issue",
  "Production & Machining Query",
  "Sales & Quotation Support",
  "Billing & Accounting",
  "General Inquiry / Feature Request",
  "Other",
];

export const SupportCenterModal: React.FC<SupportCenterModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user } = useCurrentUser();

  const [email, setEmail] = useState(user?.email || "");
  const [category, setCategory] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    if (selected) {
      if (selected.size > 20 * 1024 * 1024) {
        toast.error("Attachment size must be under 20MB");
        return;
      }
      setFile(selected);
    }
  };

  const handleRemoveFile = () => {
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!message.trim()) {
      toast.error("Please enter your message or query details.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const targetEmail = email.trim();
    const userInfo = {
      name: user?.fullName || "MRP User",
      email: targetEmail,
      role: user?.role || "",
      department: (user as any)?.department || "",
    };

    const res = await supportApiService.sendMessage(
      message.trim(),
      file,
      userInfo,
      null,
      targetEmail,
      {
        category: category || "General Inquiry",
        subject: subject.trim(),
        origin: "form",
        responseChannel: "email",
      }
    );

    setSubmitting(false);

    if (res.ok) {
      setSubmitted(true);
      setCategory("");
      setSubject("");
      setMessage("");
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      toast.success(`Support query submitted! Response will be sent to ${targetEmail}`);
    } else {
      setErrorMsg(res.message || "Failed to send message to support team. Please try again.");
      toast.error(res.message || "Failed to send message");
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setErrorMsg(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Backdrop click to close */}
      <div className="fixed inset-0" onClick={handleClose} />

      {/* Centered Modal Card */}
      <div className="relative w-full max-w-2xl bg-white rounded-2xl md:rounded-3xl shadow-2xl border border-gray-100 overflow-hidden z-10 animate-in zoom-in-95 duration-200">
        
        {/* Top Header */}
        <div className="px-6 md:px-8 pt-6 pb-4 flex items-start justify-between border-b border-gray-100">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">Support</h1>
            <p className="text-xs md:text-sm text-gray-500 mt-0.5">
              We're here to help. Send your queries or issues and we'll back to you.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="p-6 md:p-8 max-h-[calc(85vh-100px)] overflow-y-auto custom-red-scrollbar">
          <div className="mb-5">
            <h2 className="text-base md:text-lg font-bold text-gray-900">Send a Message</h2>
            <p className="text-xs text-gray-500 mt-0.5">Describe your issue or query in detail.</p>
          </div>

          {/* Success feedback notification */}
          {submitted && (
            <div className="mb-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3.5 text-emerald-900 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-sm">
                <p className="font-bold text-emerald-950">Query Sent Successfully!</p>
                <p className="text-emerald-800 text-xs mt-1 leading-relaxed">
                  Your query has been dispatched to the support team. Our representatives will reply directly to your email address (<strong>{email || "your registered email"}</strong>).
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-900"
                  >
                    Send another message
                  </button>
                  <span className="text-emerald-400">•</span>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-900"
                  >
                    Close popup
                  </button>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-rose-800 text-sm">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <p className="text-xs">{errorMsg}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
              <label className="sm:col-span-3 text-xs md:text-sm font-semibold text-gray-900">
                Email Address <span className="text-[#991B1B]">*</span>
              </label>
              <div className="sm:col-span-9">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email for response"
                  className="w-full h-10 px-3.5 rounded-lg border border-gray-300 text-xs md:text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all"
                />
              </div>
            </div>

            {/* Category Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
              <label className="sm:col-span-3 text-xs md:text-sm font-semibold text-gray-900">
                Category
              </label>
              <div className="sm:col-span-9">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg border border-gray-300 bg-white text-xs md:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all cursor-pointer"
                >
                  <option value="" disabled>
                    Select category
                  </option>
                  {SUPPORT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Subject Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
              <label className="sm:col-span-3 text-xs md:text-sm font-semibold text-gray-900">
                Subject
              </label>
              <div className="sm:col-span-9">
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Enter a short subject here"
                  className="w-full h-10 px-3.5 rounded-lg border border-gray-300 text-xs md:text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all"
                />
              </div>
            </div>

            {/* Message Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-start">
              <label className="sm:col-span-3 text-xs md:text-sm font-semibold text-gray-900 pt-2">
                Message
              </label>
              <div className="sm:col-span-9 relative">
                <textarea
                  rows={5}
                  maxLength={1000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type your message here.."
                  className="w-full p-3.5 pb-7 rounded-lg border border-gray-300 text-xs md:text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all resize-none"
                />
                <div className="absolute right-3 bottom-2 text-[11px] text-gray-400 font-medium tabular-nums pointer-events-none">
                  {message.length}/1000
                </div>
              </div>
            </div>

            {/* Bottom Actions Row */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              {/* Attach File Button */}
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-3.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs md:text-sm font-medium flex items-center gap-2 shadow-2xs hover:border-gray-400 transition-all"
                >
                  <Paperclip className="w-4 h-4 text-gray-500" />
                  <span>Attach File (optional)</span>
                </button>

                {file && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 border border-gray-200 text-xs text-gray-700 max-w-[180px]">
                    <span className="truncate" title={file.name}>
                      {file.name}
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="text-gray-400 hover:text-rose-600 transition-colors"
                      title="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting || !message.trim()}
                className="h-10 px-6 rounded-lg bg-[#c01010] hover:bg-[#a00000] active:scale-[0.98] text-white font-semibold text-xs md:text-sm flex items-center gap-2 shadow-md shadow-red-950/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send Message</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Email notice footnote */}
          <div className="mt-6 pt-3 border-t border-gray-100 flex items-center gap-2 text-[11px] text-gray-400">
            <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>
              Queries submitted through this form receive direct replies to your email (
              <strong className="text-gray-600">{email || "account email"}</strong>).
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

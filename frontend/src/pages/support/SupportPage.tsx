import React, { useState, useRef } from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { supportApiService } from "../../api/supportApiService";
import {
  Send,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Mail,
  History,
  MessageSquarePlus,
} from "lucide-react";
import toast from "react-hot-toast";
import type { SupportTicketSummary } from "../../api/supportApiService";

const SUPPORT_CATEGORIES = [
  "Technical / System Issue",
  "Production & Machining Query",
  "Sales & Quotation Support",
  "Billing & Accounting",
  "General Inquiry / Feature Request",
  "Other",
];

export const SupportPage: React.FC = () => {
  const { user } = useCurrentUser();
  const [activeTab, setActiveTab] = useState<"new" | "history">("new");
  const [history, setHistory] = useState<SupportTicketSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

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

  React.useEffect(() => {
    if (activeTab === "history" && user?.email) {
      loadHistory();
    }
  }, [activeTab, user?.email]);

  const loadHistory = async () => {
    if (!user?.email) return;
    setLoadingHistory(true);
    const res = await supportApiService.getConversations(user.email);
    if (res.ok) {
      setHistory(res.conversations);
    }
    setLoadingHistory(false);
  };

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

  return (
    <DashboardLayout hideHeader>
      <div className="w-full min-h-[calc(100vh-120px)] flex flex-col justify-center items-center px-4 py-8">
        {/* Main Centered Card Container */}
        <TagGatedSection entityType="support" sectionKey="support_tickets" className="w-full max-w-2xl">
        <div className="w-full max-w-2xl bg-white rounded-2xl md:rounded-3xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] border border-gray-100 p-6 md:p-8 animate-in fade-in zoom-in-95 duration-200">
          {/* Top Header */}
          <div className="mb-6 pb-4 border-b border-gray-100">
            <h1 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">Support</h1>
            <p className="text-xs md:text-sm text-gray-500 mt-1">
              We're here to help. Send your queries or issues and we'll back to you.
            </p>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-4 border-b border-gray-100 mb-6">
            <button
              onClick={() => setActiveTab("new")}
              className={`pb-3 flex items-center gap-2 text-sm font-semibold transition-colors border-b-2 ${
                activeTab === "new"
                  ? "border-[#c01010] text-[#c01010]"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <MessageSquarePlus className="w-4 h-4" />
              New Query
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`pb-3 flex items-center gap-2 text-sm font-semibold transition-colors border-b-2 ${
                activeTab === "history"
                  ? "border-[#c01010] text-[#c01010]"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <History className="w-4 h-4" />
              Ticket History
            </button>
          </div>

          {activeTab === "new" && (
            <>
              <div className="mb-5">
                <h2 className="text-base md:text-lg font-bold text-gray-900">Send a Message</h2>
                <p className="text-xs text-gray-500 mt-0.5">Describe your issue or query in detail.</p>
              </div>

          {/* Success feedback notification */}
          {submitted && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3.5 text-emerald-900 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-sm">
                <p className="font-bold text-emerald-950">Query Sent Successfully!</p>
                <p className="text-emerald-800 text-xs mt-1 leading-relaxed">
                  Your query has been dispatched to the support team. Because you submitted this from the Help &amp; Support form, our representatives will reply directly to your email address (<strong>{email || "your registered email"}</strong>).
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2.5 text-xs font-semibold text-emerald-700 underline hover:text-emerald-900"
                >
                  Send another message
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-rose-800 text-sm">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <p className="text-xs">{errorMsg}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center">
              <label className="md:col-span-3 text-sm font-semibold text-gray-900">
                Email Address <span className="text-[#991B1B]">*</span>
              </label>
              <div className="md:col-span-9">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full h-10 px-3.5 rounded-lg border border-gray-300 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all"
                />
              </div>
            </div>

            {/* Category Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center">
              <label className="md:col-span-3 text-sm font-semibold text-gray-900">
                Category
              </label>
              <div className="md:col-span-9">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg border border-gray-300 bg-white text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all cursor-pointer"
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
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center">
              <label className="md:col-span-3 text-sm font-semibold text-gray-900">
                Subject
              </label>
              <div className="md:col-span-9">
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Enter a short subject here"
                  className="w-full h-10 px-3.5 rounded-lg border border-gray-300 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all"
                />
              </div>
            </div>

            {/* Message Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-start">
              <label className="md:col-span-3 text-sm font-semibold text-gray-900 pt-2">
                Message
              </label>
              <div className="md:col-span-9 relative">
                <textarea
                  rows={6}
                  maxLength={1000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type your message here.."
                  className="w-full p-3.5 pb-7 rounded-lg border border-gray-300 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B] transition-all resize-none"
                />
                <div className="absolute right-3 bottom-2 text-[11px] text-gray-400 font-medium tabular-nums pointer-events-none">
                  {message.length}/1000
                </div>
              </div>
            </div>

            {/* Bottom Actions Row */}
            <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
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
                  className="h-10 px-4 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium flex items-center gap-2 shadow-2xs hover:border-gray-400 transition-all"
                >
                  <Paperclip className="w-4 h-4 text-gray-500" />
                  <span>Attach File (optional)</span>
                </button>

                {file && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 border border-gray-200 text-xs text-gray-700 max-w-[220px]">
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
                className="h-10 px-6 rounded-lg bg-[#c01010] hover:bg-[#a00000] active:scale-[0.98] text-white font-semibold text-sm flex items-center gap-2 shadow-md shadow-red-950/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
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
          <div className="mt-8 pt-4 border-t border-gray-100 flex items-center gap-2 text-xs text-gray-400">
            <Mail className="w-4 h-4 text-gray-400 shrink-0" />
            <span>
              Queries submitted through this form receive direct replies to your email (
              <strong className="text-gray-600">{email || "account email"}</strong>).
            </span>
          </div>
          </>
          )}

          {activeTab === "history" && (
            <div>
              <div className="mb-5">
                <h2 className="text-base md:text-lg font-bold text-gray-900">Your Tickets</h2>
                <p className="text-xs text-gray-500 mt-0.5">View your past and active support queries.</p>
              </div>

              {loadingHistory ? (
                <div className="py-12 flex items-center justify-center text-gray-400">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
              ) : history.length === 0 ? (
                <div className="py-12 text-center text-gray-500 bg-gray-50 rounded-xl border border-gray-100 border-dashed">
                  <p className="text-sm font-medium">No support tickets found.</p>
                  <button onClick={() => setActiveTab("new")} className="mt-2 text-xs text-[#c01010] hover:underline">
                    Create your first query
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map((ticket) => (
                    <div key={ticket.id} className="p-4 rounded-xl border border-gray-200 hover:border-gray-300 bg-white transition-all shadow-sm">
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <h3 className="font-bold text-gray-900 text-sm truncate min-w-0 flex-1">{ticket.title || `Ticket #${ticket.id}`}</h3>
                        <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded flex-shrink-0 ${
                          ticket.status === 'open' ? 'bg-amber-100 text-amber-800' :
                          ticket.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' :
                          'bg-gray-100 text-gray-600'
                        }`}>
                          {ticket.status}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 line-clamp-2">{ticket.snippet}</p>
                      <div className="mt-3 flex items-center justify-between text-[10px] text-gray-400">
                        <span>Last updated: {new Date(ticket.updatedAt).toLocaleDateString()}</span>
                        <span className="font-medium">#{ticket.id}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};

export default SupportPage;

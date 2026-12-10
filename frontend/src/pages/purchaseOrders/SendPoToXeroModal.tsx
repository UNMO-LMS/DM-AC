import React, { useEffect, useMemo, useState } from "react";
import { Link2, Plus, X } from "lucide-react";
import toast from "react-hot-toast";
import { integrationService } from "../../api/integrationService";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import type { ExternalEntity } from "../../types/integration.types";

type Props = {
  open: boolean;
  onClose: () => void;
  poId: number;
  vendorId: number;
  vendorName: string;
  onSent: (xeroPoId: string) => void;
};

/**
 * Explicit vendor link / create before (or as part of) Send to Xero.
 * Never auto-creates Xero contacts — user must pick or confirm create.
 */
export const SendPoToXeroModal: React.FC<Props> = ({
  open,
  onClose,
  poId,
  vendorId,
  vendorName,
  onSent,
}) => {
  const [contacts, setContacts] = useState<ExternalEntity[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"link" | "confirm-create">("link");

  useEffect(() => {
    if (!open) return;
    setStep("link");
    setSearch("");
    setSelectedId("");
    setLoadingContacts(true);
    integrationService
      .listExternalVendors("xero")
      .then((rows) => setContacts(rows.filter((c) => c.id)))
      .catch((err: any) => {
        toast.error(err?.response?.data?.error || err?.message || "Failed to load Xero contacts");
        setContacts([]);
      })
      .finally(() => setLoadingContacts(false));
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
  }, [contacts, search]);

  if (!open) return null;

  const linkThenSend = async (externalId: string, externalName?: string | null) => {
    setBusy(true);
    try {
      await integrationService.confirmMapping({
        provider: "xero",
        entity_type: "vendor",
        mrp_id: vendorId,
        mrp_name: vendorName,
        external_id: externalId,
        external_name: externalName ?? null,
      });
      const sent = await purchaseOrderService.sendToXero(poId);
      if (!sent?.ok) throw new Error(sent?.error || "Send to Xero failed");
      toast.success("Purchase order sent to Xero");
      onSent(String(sent.xeroPoId || ""));
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to link vendor / send PO");
    } finally {
      setBusy(false);
    }
  };

  const createThenSend = async () => {
    setBusy(true);
    try {
      const created = await purchaseOrderService.createXeroVendorContact(vendorId);
      if (!created?.ok || !created.contactId) {
        throw new Error(created?.error || "Failed to create Xero contact");
      }
      const sent = await purchaseOrderService.sendToXero(poId);
      if (!sent?.ok) throw new Error(sent?.error || "Send to Xero failed");
      toast.success("Vendor created in Xero and PO sent");
      onSent(String(sent.xeroPoId || ""));
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create contact / send PO");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Send to Xero</h3>
            <p className="text-sm text-gray-500 mt-0.5">
              Vendor “{vendorName}” must be linked to a Xero contact first.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full hover:bg-gray-50" disabled={busy}>
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {step === "link" ? (
          <div className="p-5 space-y-4">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Xero contacts…"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
            />
            <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-100 divide-y divide-gray-50">
              {loadingContacts ? (
                <div className="p-4 text-sm text-gray-500">Loading contacts…</div>
              ) : filtered.length === 0 ? (
                <div className="p-4 text-sm text-gray-500">No Xero contacts found.</div>
              ) : (
                filtered.map((c) => (
                  <label
                    key={c.id}
                    className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-gray-50 ${
                      selectedId === c.id ? "bg-[#FDF4F6]" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="xero-contact"
                      checked={selectedId === c.id}
                      onChange={() => setSelectedId(c.id)}
                    />
                    <span className="text-sm font-medium text-gray-900">{c.name}</span>
                  </label>
                ))
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                disabled={busy || !selectedId}
                onClick={() => {
                  const c = contacts.find((x) => x.id === selectedId);
                  void linkThenSend(selectedId, c?.name);
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold disabled:opacity-50"
              >
                <Link2 className="w-4 h-4" />
                {busy ? "Working…" : "Link & send PO"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep("confirm-create")}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-gray-200 text-sm font-semibold hover:bg-gray-50"
              >
                <Plus className="w-4 h-4" />
                Create new Xero contact…
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <p className="text-sm text-gray-700">
              This will create a <strong>new supplier contact</strong> in Xero named{" "}
              <strong>“{vendorName}”</strong>, link it to this AmpraCore vendor, then send the purchase
              order. This is not reversible from AmpraCore — confirm carefully.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void createThenSend()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold disabled:opacity-50"
              >
                {busy ? "Creating…" : `Create “${vendorName}” in Xero & send`}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep("link")}
                className="px-4 py-2.5 rounded-full border border-gray-200 text-sm font-semibold hover:bg-gray-50"
              >
                Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

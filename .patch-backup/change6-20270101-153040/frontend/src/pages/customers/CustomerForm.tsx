import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MessageSquare, UserPlus, X } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import {
  QuotationFileAttachmentsCard,
  type QuotationFileItem,
} from "../../components/quotations/QuotationFileAttachmentsCard";
import { CustomerDetailsCard } from "../../components/customers/CustomerDetailsCard";
import { CustomerAddressesCard } from "../../components/customers/CustomerAddressesCard";
import { CustomerContactsCard } from "../../components/customers/CustomerContactsCard";
import { CustomerShippingAddressCard } from "../../components/customers/CustomerShippingAddressCard";
import { CustomerLinkedItemsDirectory } from "../../components/customers/CustomerLinkedItemsDirectory";
import "../../components/customers/customer-profile.css";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { CommentDrawer } from "../../components/ui/CommentDrawer";
import { ShinyButton } from "../../components/ui/shiny-button";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { isValidPhoneNumber } from "../../components/forms/PhoneInput";
import { TagGate, TagGateProvider } from "../../components/workflow/TagGate";
import { refreshScreenAccess } from "../../hooks/useScreenAccess";
import { normalizeEntityImageUrl } from "../../components/shared/EntityAvatar";
import { useTutorial } from "../../contexts/TutorialContext";
import { TutorialChoicePopup } from "../../components/tutorial/TutorialChoicePopup";
import { useFieldTour } from "../../components/tutorial/useFieldTour";
import { buildEntityFormTutorial } from "../../lib/tutorials/entityForm.tutorial";
import { api } from "../../lib/api";
import { customerService } from "../../api/customerService";
import {
  formatCustomerAddress,
  hydrateCustomerAddresses,
  hydrateCustomerContacts,
  hydrateCustomerPhones,
  resolvePrimaryAddresses,
  resolvePrimaryPhone,
  type CustomerAddressRecord,
  type CustomerContactRecord,
  type CustomerPhoneRecord,
} from "../../lib/customerProfileUtils";

const customerTutorial = buildEntityFormTutorial("Customer");

function parseAttachmentPaths(raw: unknown): string[] {
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      if (raw.includes(",")) {
        return raw.split(",").map((s) => s.trim()).filter(Boolean);
      }
      return raw.trim() ? [raw.trim()] : [];
    }
  }
  const arr = Array.isArray(parsed) ? parsed.flat(2) : [parsed];
  return arr
    .flatMap((item) =>
      typeof item === "string" && item.includes(",")
        ? item.split(",").map((s) => s.trim())
        : item
    )
    .map((x) => String(x || "").trim())
    .filter(Boolean);
}

function toQuotationFileItems(paths: string[]): QuotationFileItem[] {
  return paths.map((rawPath) => {
    const normalized =
      !rawPath.startsWith("http") && !rawPath.startsWith("/")
        ? `/uploads/${rawPath}`
        : rawPath;
    return {
      name: normalized.split("/").pop() || "file",
      original_name: normalized.split("/").pop() || "file",
      path: normalized,
    };
  });
}

export const CustomerForm: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const { cancel } = useTutorial();

  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [uploadingPic, setUploadingPic] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const existingCustomersRef = useRef<{ id: number; name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    customerService
      .getAllCustomers()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.customers) ? res.customers : [];
        existingCustomersRef.current = list
          .map((c) => ({
            id: Number(c.id),
            name: String(c.customerName || "").trim().toLowerCase(),
          }))
          .filter((c) => c.name !== "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const isDuplicateCustomerName = useCallback(
    (name: string) => {
      const normalized = name.trim().toLowerCase();
      if (!normalized) return false;
      return existingCustomersRef.current.some(
        (c) => c.name === normalized && (!isEdit || String(c.id) !== String(id))
      );
    },
    [id, isEdit]
  );

  // Core Customer fields
  const [customerCode, setCustomerCode] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerTier, setCustomerTier] = useState("");
  const [phoneNumbers, setPhoneNumbers] = useState<CustomerPhoneRecord[]>([
    { id: "phone-1", label: "Primary", number: "", isPrimary: true },
  ]);
  const [emailAddress, setEmailAddress] = useState("");
  const [industry, setIndustry] = useState("");
  const [currencyCode, setCurrencyCode] = useState("GBP");
  const [creditLimit, setCreditLimit] = useState<number | null>(null);
  const [paymentTerms, setPaymentTerms] = useState("");
  const [shippingMethod, setShippingMethod] = useState("");
  const [status, setStatus] = useState("Draft");
  const [notes, setNotes] = useState("");
  const [profilePicture, setProfilePicture] = useState<string | null>(null);

  // Addresses, Contacts & Attachments
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddressRecord[]>([]);
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [shippingAddressText, setShippingAddressText] = useState("");
  const [contacts, setContacts] = useState<CustomerContactRecord[]>([]);
  const [files, setFiles] = useState<QuotationFileItem[]>([]);

  // Recent quick-pick tags + edit mode comments
  const [recentTags, setRecentTags] = useState<{
    shippingMethods: string[];
    paymentTerms: string[];
  }>({ shippingMethods: [], paymentTerms: [] });
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentCount, setCommentCount] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);

  useFieldTour(customerTutorial);

  useEffect(() => {
    return () => {
      cancel();
    };
  }, [cancel]);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/api/customers")
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.customers || res.data?.data || (Array.isArray(res.data) ? res.data : []);
        const uniqueShipping = Array.from(
          new Set(list.map((e: any) => e.shippingMethod).filter(Boolean))
        ).slice(0, 5) as string[];
        const uniquePayment = Array.from(
          new Set(list.map((e: any) => e.paymentTerms).filter(Boolean))
        ).slice(0, 5) as string[];
        setRecentTags({ shippingMethods: uniqueShipping, paymentTerms: uniquePayment });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!id) {
      setCustomerCode("");
      setCustomerName("");
      setCustomerTier("");
      setPhoneNumbers([{ id: "phone-1", label: "Primary", number: "", isPrimary: true }]);
      setEmailAddress("");
      setIndustry("");
      setCurrencyCode("GBP");
      setCreditLimit(null);
      setPaymentTerms("");
      setShippingMethod("");
      setStatus("Draft");
      setNotes("");
      setProfilePicture(null);
      setSavedAddresses([]);
      setSameAsBilling(false);
      setShippingAddressText("");
      setContacts([]);
      setFiles([]);
      setCommentCount(0);
      setIsDirty(false);
      setErrors({});
      setInitialLoading(false);
      return;
    }

    let cancelled = false;
    setInitialLoading(true);

    api
      .get(`/api/customers/${id}`)
      .then((res) => {
        if (cancelled || !res.data?.customer) return;
        const c = res.data.customer;
        setCustomerCode(c.customerCode || "");
        setCustomerName(c.customerName || "");
        setCustomerTier(c.customerTier || "");
        setPhoneNumbers(hydrateCustomerPhones(c.phoneNumbers, c.phoneNo));
        setEmailAddress(c.emailAddress || "");
        setIndustry(c.industry || "");
        setCurrencyCode(c.currencyCode || "GBP");
        setCreditLimit(c.creditLimit != null && c.creditLimit !== "" ? Number(c.creditLimit) : null);
        setPaymentTerms(c.paymentTerms || "");
        setShippingMethod(c.shippingMethod || "");
        setStatus(c.status || "Pending");
        setNotes(c.notes || "");
        setProfilePicture(c.profilePicture || null);

        const hydratedAddresses = hydrateCustomerAddresses(
          c.savedAddresses,
          c.billingAddress,
          c.shippingAddress
        );
        setSavedAddresses(hydratedAddresses);

        const hasCombinedPrimary = hydratedAddresses.some(
          (a) => a.primaryBilling && a.primaryShipping
        );
        const billStr = String(c.billingAddress || "").trim();
        const shipStr = String(c.shippingAddress || "").trim();
        const matchedSame =
          hasCombinedPrimary ||
          (Boolean(billStr) && Boolean(shipStr) && billStr.toLowerCase() === shipStr.toLowerCase());
        setSameAsBilling(matchedSame);

        const primaryShipAddr = hydratedAddresses.find((a) => a.primaryShipping);
        setShippingAddressText(
          formatCustomerAddress(primaryShipAddr) || shipStr || ""
        );

        setContacts(hydrateCustomerContacts(c.pointsOfContact));
        setFiles(toQuotationFileItems(parseAttachmentPaths(c.attachments)));
        setIsDirty(false);
        setErrors({});
      })
      .catch((err) => {
        console.error("Failed to fetch customer", err);
        toast.error("Failed to load customer details");
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api
      .get(`/api/comments/${id}`)
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.comments ?? [];
        const total = list.reduce(
          (sum: number, c: any) =>
            sum + 1 + (Array.isArray(c.replies) ? c.replies.length : 0),
          0
        );
        setCommentCount(total);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  const resolvedAddresses = useMemo(() => {
    const primaryBillingRec =
      savedAddresses.find((a) => a.primaryBilling && formatCustomerAddress(a)) ||
      savedAddresses.find((a) => formatCustomerAddress(a));
    const fallbackBilling = formatCustomerAddress(primaryBillingRec);
    return resolvePrimaryAddresses(
      savedAddresses,
      fallbackBilling,
      shippingAddressText,
      sameAsBilling
    );
  }, [savedAddresses, shippingAddressText, sameAsBilling]);

  const clearError = useCallback((key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleProfilePicUpload = async (file: File) => {
    setUploadingPic(true);
    try {
      const formData = new FormData();
      formData.append("entityType", "customer");
      formData.append("file", file);
      const res = await api.post("/api/uploads", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const uploadedPath = res.data?.filePath || "";
      if (!uploadedPath) throw new Error("Upload path missing");
      const fullPath =
        !uploadedPath.startsWith("http") && !uploadedPath.startsWith("/")
          ? `/uploads/${uploadedPath}`
          : uploadedPath;
      setProfilePicture(fullPath);
      setIsDirty(true);
      toast.success("Profile picture updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload image");
    } finally {
      setUploadingPic(false);
    }
  };

  const validateForm = (): Record<string, string> => {
    const next: Record<string, string> = {};
    const req = (v: string) => (v || "").trim() === "";

    if (req(customerName)) {
      next.name = "Customer Name is required";
    } else if (isDuplicateCustomerName(customerName)) {
      next.name = "A customer with this name already exists.";
    }

    const primaryPhone = resolvePrimaryPhone(phoneNumbers);
    if (req(primaryPhone)) {
      next.phoneNumber = "Phone number is required";
    } else if (!isValidPhoneNumber(primaryPhone)) {
      next.phoneNumber = "Enter a valid phone number with country code and 7-15 digits";
    } else {
      const invalidSecondary = phoneNumbers.some(
        (p) => p.number.trim() && !isValidPhoneNumber(p.number)
      );
      if (invalidSecondary) {
        next.phoneNumber = "One or more phone numbers are invalid (use country code and 7-15 digits)";
      }
    }

    if (req(emailAddress)) {
      next.emailAddress = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress.trim())) {
      next.emailAddress = "Enter a valid email address";
    }

    if (req(shippingMethod)) {
      next.shippingMethod = "Shipping method is required";
    }

    if (req(resolvedAddresses.billingAddress)) {
      next.billingAddress = "Primary billing address is required (click Create under Billing Address)";
    }

    if (!sameAsBilling && req(resolvedAddresses.shippingAddress)) {
      next.shippingAddress = "Shipping address is required (or tick Same as Billing Address)";
    }

    const pocIncomplete = contacts.some((c) => {
      const hasName = (c.fullName || "").trim().length > 0;
      const hasPhone = (c.phoneNumber || "").trim().length > 0;
      const hasEmail = (c.email || "").trim().length > 0;
      const anyFilled = hasName || hasPhone || hasEmail;
      const valid = hasName && (hasPhone || hasEmail);
      return anyFilled && !valid;
    });

    if (pocIncomplete) {
      next.pointsOfContact =
        "If a contact is added, Full Name is required and at least Phone or Email must be provided.";
    } else {
      const invalidPocPhone = contacts.some(
        (c) => (c.phoneNumber || "").trim().length > 0 && !isValidPhoneNumber(c.phoneNumber)
      );
      if (invalidPocPhone) {
        next.pointsOfContact =
          "One or more contacts have an invalid phone number. Use country code and 7-15 digits.";
      } else {
        const invalidPocEmail = contacts.some((c) => {
          const email = (c.email || "").trim();
          return Boolean(email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        });
        if (invalidPocEmail) {
          next.pointsOfContact = "One or more contacts have an invalid email address.";
        }
      }
    }

    return next;
  };

  const executeSave = async () => {
    setSaving(true);
    try {
      const normalizedCustomerName = customerName.replace(/\s+/g, " ").trim();
      const primaryPhone = resolvePrimaryPhone(phoneNumbers);
      const validContacts = contacts
        .filter((c) => (c.fullName || "").trim() !== "")
        .map((c) => ({
          fullName: c.fullName.trim(),
          role: c.role?.trim() || undefined,
          phoneNumber: c.phoneNumber.trim(),
          email: c.email.trim(),
          isPrimary: Boolean(c.isPrimary),
        }));
      const attachmentPaths = files.map((f) => f.path).filter(Boolean) as string[];
      const effectiveStatus = !status || status === "Draft" ? "Pending" : status;

      let cleanedAddresses = savedAddresses.filter(
        (a) => formatCustomerAddress(a).length > 0
      );
      if (sameAsBilling && cleanedAddresses.length > 0) {
        const billIdx = cleanedAddresses.findIndex((a) => a.primaryBilling);
        const targetIdx = billIdx >= 0 ? billIdx : 0;
        cleanedAddresses = cleanedAddresses.map((a, idx) => ({
          ...a,
          primaryShipping: idx === targetIdx,
        }));
      }

      const payload = {
        customerName: normalizedCustomerName,
        phoneNo: primaryPhone,
        phoneNumbers: phoneNumbers.filter((p) => p.number.trim().length > 0),
        emailAddress: emailAddress.trim(),
        shippingMethod: shippingMethod.trim(),
        billingAddress: resolvedAddresses.billingAddress,
        shippingAddress: resolvedAddresses.shippingAddress,
        savedAddresses: cleanedAddresses,
        paymentTerms: paymentTerms.trim(),
        industry: industry.trim() || null,
        notes,
        status: effectiveStatus,
        pointsOfContact: validContacts,
        attachments: attachmentPaths,
        profilePicture,
        currencyCode: currencyCode || null,
        customerTier: customerTier || null,
        creditLimit: creditLimit != null && !Number.isNaN(creditLimit) ? creditLimit : null,
        isInitialCreate: !isEdit,
      };

      setIsDirty(false);

      if (id) {
        const res = await api.put(`/api/customers/update/${id}`, payload);
        for (const notice of (res.data?.workflowViolations as string[] | undefined) || []) {
          toast(notice, { icon: "🏷️", id: notice, duration: 6000 });
        }
        void refreshScreenAccess("customer", Number(id));
        showSuccessToast("Customer updated successfully!");
      } else {
        const res = await api.post("/api/customers/add", payload);
        for (const notice of (res.data?.workflowViolations as string[] | undefined) || []) {
          toast(notice, { icon: "🏷️", id: notice, duration: 6000 });
        }
        showSuccessToast("Customer saved successfully!");
      }

      setTimeout(() => navigate("/customers"), 0);
    } catch (e: any) {
      setIsDirty(true);
      const message = e?.response?.data?.message || e?.message || "Failed to save customer";
      toast.error(message);
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const newErrors = validateForm();
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      toast.error(Object.values(newErrors)[0] || "Please fill all required fields.");
      window.setTimeout(() => {
        const errEl = formRef.current?.querySelector(
          '[aria-invalid="true"], .ant-input-status-error, .error-message, .q-quotation-card--missing'
        );
        errEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 80);
      return;
    }

    showConfirmModal({
      title: "Do you want to save the changes?",
      confirmText: "Yes",
      cancelText: "No",
      onConfirm: () => executeSave(),
    });
  };

  const avatarSrc = normalizeEntityImageUrl(profilePicture);

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} />
      <TutorialChoicePopup
        stepCount={customerTutorial.steps.length}
        entityLabel="adding a customer"
      />

      <TagGateProvider entityType="customer" entityId={isEdit && id ? Number(id) : null}>
      <QuotationDesignProvider>
        <form id="quotation-form" ref={formRef} onSubmit={handleSaveSubmit} noValidate>
          <div className="w-full px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-clip">

            {/* Sticky Header Bar — Exact QuotationHeaderTabs rhythm & scale */}
            <div className="sticky top-0 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#e2e8f0] bg-[#F8FAFC]/95 backdrop-blur-sm">
              <div className="flex items-center gap-3 min-w-0">
                <h1 className="q-page-title truncate">
                  {isEdit ? (customerName || "Customer Profile") : "Create Customer"}
                </h1>
                {/* Compact Profile Picture Avatar Badge (preserves profilePicture with zero card clutter) */}
                <div className="relative group shrink-0" data-tutorial="entity-profile-picture">
                  <label
                    title={profilePicture ? "Change profile picture" : "Upload profile picture"}
                    className="w-8 h-8 rounded-full border border-slate-200 bg-white overflow-hidden flex items-center justify-center cursor-pointer hover:border-[#A00000]/60 transition-colors shadow-xs"
                  >
                    {avatarSrc ? (
                      <img src={avatarSrc} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={saving || uploadingPic}
                      className="hidden"
                      onChange={(ev) => {
                        const f = ev.target.files?.[0];
                        if (f) void handleProfilePicUpload(f);
                        ev.target.value = "";
                      }}
                    />
                  </label>
                  {profilePicture ? (
                    <button
                      type="button"
                      disabled={saving}
                      title="Remove profile picture"
                      onClick={() => {
                        setProfilePicture(null);
                        setIsDirty(true);
                      }}
                      className="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-800 text-white items-center justify-center text-[10px]"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  ) : null}
                </div>
                {isEdit && customerCode ? (
                  <span className="text-[12px] font-medium text-slate-500 hidden sm:inline">
                    {customerCode}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-3 sm:gap-4 justify-start sm:justify-end">
                {isEdit && id ? (
                  <>
                    <span className="q-tab q-tab--active whitespace-nowrap">
                      Customer
                    </span>
                    <button
                      type="button"
                      onClick={() => setCommentsOpen(true)}
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600 hover:text-[#A00000] transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Comments ({commentCount})
                    </button>
                  </>
                ) : null}
                <ShinyButton
                  type="submit"
                  form="quotation-form"
                  loading={saving}
                  disabled={initialLoading || saving}
                >
                  {isEdit ? "Save Changes" : "Create Customer"}
                </ShinyButton>
              </div>
            </div>

            {initialLoading ? (
              <div className="flex items-center justify-center min-h-[55vh]">
                <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#A00000]" />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full max-w-full">
                {/* LEFT COLUMN: Details -> File Attachments -> Linked Items (Edit only) */}
                <div className="q-left-col space-y-5 min-w-0">
                  <TagGate sectionKey="customer_information" label="Details" id="customer_information">
                    <CustomerDetailsCard
                      customerName={customerName}
                      customerTier={customerTier}
                      phoneNumbers={phoneNumbers}
                      emailAddress={emailAddress}
                      industry={industry}
                      currencyCode={currencyCode}
                      creditLimit={creditLimit}
                      paymentTerms={paymentTerms}
                      shippingMethod={shippingMethod}
                      status={status}
                      notes={notes}
                      recentShippingMethods={recentTags.shippingMethods}
                      recentPaymentTerms={recentTags.paymentTerms}
                      errors={errors}
                      disabled={saving}
                      onCustomerNameChange={(val) => {
                        setCustomerName(val);
                        setIsDirty(true);
                        if (isDuplicateCustomerName(val)) {
                          setErrors((prev) => ({
                            ...prev,
                            name: "A customer with this name already exists.",
                          }));
                        } else {
                          clearError("name");
                        }
                      }}
                      onCustomerTierChange={(val) => {
                        setCustomerTier(val);
                        setIsDirty(true);
                      }}
                      onPhoneNumbersChange={(next) => {
                        setPhoneNumbers(next);
                        setIsDirty(true);
                        clearError("phoneNumber");
                      }}
                      onEmailChange={(val) => {
                        setEmailAddress(val);
                        setIsDirty(true);
                        clearError("emailAddress");
                      }}
                      onIndustryChange={(val) => {
                        setIndustry(val);
                        setIsDirty(true);
                      }}
                      onCurrencyChange={(val) => {
                        setCurrencyCode(val);
                        setIsDirty(true);
                      }}
                      onCreditLimitChange={(val) => {
                        setCreditLimit(val);
                        setIsDirty(true);
                      }}
                      onPaymentTermsChange={(val) => {
                        setPaymentTerms(val);
                        setIsDirty(true);
                      }}
                      onShippingMethodChange={(val) => {
                        setShippingMethod(val);
                        setIsDirty(true);
                        clearError("shippingMethod");
                      }}
                      onStatusChange={(val) => {
                        setStatus(val);
                        setIsDirty(true);
                      }}
                      onNotesChange={(val) => {
                        setNotes(val);
                        setIsDirty(true);
                      }}
                    />
                  </TagGate>

                  <TagGate sectionKey="customer_attachments" label="File Attachments" id="customer_attachments" data-tutorial="entity-documents-section">
                    <QuotationFileAttachmentsCard
                      files={files}
                      readOnly={saving}
                      defaultCollapsed={!isEdit || files.length === 0}
                      uploadEntityType="customer"
                      onFilesChange={(nextFiles) => {
                        setFiles(nextFiles);
                        setIsDirty(true);
                      }}
                    />
                  </TagGate>

                  {id ? (
                    <CustomerLinkedItemsDirectory
                      customerId={id}
                      keyword={industry}
                      className="q-quotation-card !border-[var(--q-border,#cbd5e1)] !rounded-[var(--q-radius,10px)]"
                    />
                  ) : null}
                </div>

                {/* RIGHT COLUMN: Billing Address -> Point of Contact -> Shipping Address */}
                <div className="q-quotation-right-rail space-y-5 min-w-0">
                  <TagGate sectionKey="customer_billing_address" label="Billing Address" id="customer_billing_address">
                  <CustomerAddressesCard
                    addresses={savedAddresses}
                    error={errors.billingAddress}
                    disabled={saving}
                    onChange={(next) => {
                      setSavedAddresses(next);
                      setIsDirty(true);
                      clearError("billingAddress");
                      const nextPrimaryShip = next.find((a) => a.primaryShipping);
                      if (nextPrimaryShip) {
                        setShippingAddressText(formatCustomerAddress(nextPrimaryShip));
                        clearError("shippingAddress");
                      }
                    }}
                    onSameAsBillingSync={(synced) => setSameAsBilling(synced)}
                  />
                  </TagGate>

                  <TagGate sectionKey="point_of_contact" label="Point of Contact" id="point_of_contact">
                    <CustomerContactsCard
                      contacts={contacts}
                      error={errors.pointsOfContact}
                      disabled={saving}
                      onChange={(next) => {
                        setContacts(next);
                        setIsDirty(true);
                        clearError("pointsOfContact");
                      }}
                    />
                  </TagGate>

                  <TagGate sectionKey="customer_shipping_address" label="Shipping Address" id="customer_shipping_address">
                  <CustomerShippingAddressCard
                    addresses={savedAddresses}
                    sameAsBilling={sameAsBilling}
                    shippingAddressText={shippingAddressText}
                    billingAddressText={resolvedAddresses.billingAddress}
                    error={errors.shippingAddress}
                    disabled={saving}
                    onSameAsBillingChange={(checked) => {
                      setSameAsBilling(checked);
                      setIsDirty(true);
                      clearError("shippingAddress");
                    }}
                    onShippingAddressTextChange={(val) => {
                      setShippingAddressText(val);
                      setIsDirty(true);
                      clearError("shippingAddress");
                    }}
                    onAddressesChange={(next) => {
                      setSavedAddresses(next);
                      setIsDirty(true);
                      clearError("shippingAddress");
                    }}
                  />
                  </TagGate>
                </div>
              </div>
            )}
          </div>
        </form>
      </QuotationDesignProvider>
      </TagGateProvider>

      {isEdit && id ? (
        <CommentDrawer
          open={commentsOpen}
          onClose={() => setCommentsOpen(false)}
          entityId={Number(id)}
          entityType="customer"
          onCountChange={setCommentCount}
        />
      ) : null}
    </DashboardLayout>
  );
};

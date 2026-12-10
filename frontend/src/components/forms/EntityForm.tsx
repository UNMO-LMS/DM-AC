import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Users, Plus, FileText, AlertCircle, MessageSquare, Map
} from "lucide-react";

import { api } from "../../lib/api";
import { FileUpload, type AttachedFile } from "./FileUpload";
import { ContactListEditor } from "./ContactListEditor";
import { UnsavedChangesGuard } from "../ui/UnsavedChangesGuard";
import { FormInput } from "./FormInput";
import { FormSelect } from "./FormSelect";
import { PhoneInput, isValidPhoneNumber } from "./PhoneInput";
import { FormTextarea } from "./FormTextarea";
import { CommentDrawer } from "../ui/CommentDrawer";

import { ProgressRecorder } from "../ui/ProgressRecorder";
import { showConfirmModal } from "../ui/ConfirmModal";
import { buildEntityFormTutorial, getFieldHelpText } from "../../lib/tutorials/entityForm.tutorial";
import { FormFieldLabel } from "./FormFieldLabel";
import { SectionHelpLabel } from "../ui/SectionHelpLabel";
import { TagMultiSelect, type Tag } from "./TagMultiSelect";
import { TagGatedSection } from "../shared/TagGatedSection";
import { WorkflowPageTagsBanner } from "../shared/WorkflowPageTagsBanner";
import { FormHeroShell } from "./FormHeroShell";

export interface PointOfContact {
  fullName: string;
  phoneNumber: string;
  email: string;
}

export interface EntityFormData {
  name: string; // customerName or vendorName
  phoneNumber: string;
  emailAddress: string;
  shippingMethod: string;
  billingAddress: string;
  shippingAddress: string;
  sameAsBilling: boolean;
  paymentTerms: string;
  company: string;
  speciality?: string;
  address?: string;
  industry?: string;
  notes: string;
  status: string;
  pointsOfContact: PointOfContact[];
  attachments: string[]; // Final uploaded paths
  profilePicture?: string | null;
  currencyCode?: string | null;
  customerTier?: string | null;
  leadTimeDays?: number | null;
  creditLimit?: number | null;
}

interface EntityFormProps {
  title: React.ReactNode;
  subtitle: string;
  entityNameLabel: string;
  entityType: "Customer" | "Vendor";
  /** Existing entity id (edit mode). Enables the comment drawer; omit on create. */
  entityId?: number | null;
  /** Set false to hide the comment drawer (e.g. entities with no comment API). */
  enableComments?: boolean;
  onBack: () => void;
  onSubmit: (data: EntityFormData) => Promise<void>;
  onAutoSave?: (data: EntityFormData) => void;
  initialData?: Partial<EntityFormData>;
  loading?: boolean;
  onTutorialClick?: () => void;
  /** Vendor capability tags (shared tag library). */
  vendorTags?: Tag[];
  allTags?: Tag[];
  onVendorTagsChange?: (tags: Tag[]) => void;
  onCreateTag?: (label: string) => Promise<Tag>;
  /** Extra block rendered directly under the save bar, inside the form column. */
  belowContent?: React.ReactNode;
}

export const EntityForm: React.FC<EntityFormProps> = ({
  title,
  subtitle,
  entityNameLabel,
  entityType,
  entityId,
  enableComments = true,
  onBack,
  onSubmit,
  initialData,
  loading: externalLoading,
  onTutorialClick,
  vendorTags = [],
  allTags = [],
  onVendorTagsChange,
  onCreateTag,
  belowContent,
}) => {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const section2Ref = useRef<HTMLDivElement>(null);
  const section3Ref = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const [, setScrollProgress] = useState(0);
  const [recentTags, setRecentTags] = useState<{ shippingMethods: string[], paymentTerms: string[] }>({ shippingMethods: [], paymentTerms: [] });
  const tutorial = useMemo(() => buildEntityFormTutorial(entityType), [entityType]);
  const help = useMemo(
    () => ({
      name: getFieldHelpText(tutorial, "entity-name"),
      phone: getFieldHelpText(tutorial, "entity-phone"),
      email: getFieldHelpText(tutorial, "entity-email"),
      shippingMethod: getFieldHelpText(tutorial, "entity-shipping-method"),
      billingAddress: getFieldHelpText(tutorial, "entity-billing-address"),
      shippingAddress: getFieldHelpText(tutorial, "entity-shipping-address"),
      paymentTerms: getFieldHelpText(tutorial, "entity-payment-terms"),
      profilePicture: getFieldHelpText(tutorial, "entity-profile-picture"),
      poc: getFieldHelpText(tutorial, "entity-poc-section"),
      documents: getFieldHelpText(tutorial, "entity-documents-section"),
      save: getFieldHelpText(tutorial, "entity-save-button"),
    }),
    [tutorial]
  );

  const [formData, setFormData] = useState<EntityFormData>({
    name: initialData?.name || "",
    phoneNumber: initialData?.phoneNumber || "",
    emailAddress: initialData?.emailAddress || "",
    shippingMethod: initialData?.shippingMethod || "",
    billingAddress: initialData?.billingAddress || "",
    shippingAddress: initialData?.shippingAddress || "",
    sameAsBilling: initialData?.sameAsBilling || false,
    paymentTerms: initialData?.paymentTerms || "",
    company: initialData?.company || "",
    speciality: initialData?.speciality || "",
    address: initialData?.address || "",
    industry: initialData?.industry || "",
    notes: initialData?.notes || "",
    status: initialData?.status || "Draft",
    pointsOfContact: [],
    attachments: [],
    profilePicture: initialData?.profilePicture || null,
    currencyCode: initialData?.currencyCode || null,
    customerTier: initialData?.customerTier || null,
    creditLimit: initialData?.creditLimit || null
  });

  const normalizeContacts = (list: PointOfContact[] | undefined | null): PointOfContact[] => {
    if (!list?.length) return [{ fullName: "", phoneNumber: "", email: "" }];
    return list.map((c) => ({
      fullName: c?.fullName ?? "",
      phoneNumber: c?.phoneNumber ?? "",
      email: c?.email ?? "",
    }));
  };

  const [contacts, setContacts] = useState<PointOfContact[]>(
    normalizeContacts(initialData?.pointsOfContact)
  );

  const parseAttachments = (attachments: any): string[] => {
    if (!attachments) return [];

    let parsed = attachments;
    if (typeof attachments === 'string') {
      try {
        parsed = JSON.parse(attachments);
      } catch (e) {
        if (attachments.includes(',')) {
          return attachments.split(',').map((s: string) => s.trim());
        }
        return [attachments];
      }
    }

    let finalArray: any[] = [];
    if (Array.isArray(parsed)) {
      if (parsed.length === 1 && typeof parsed[0] === 'string' && parsed[0].trim().startsWith('[')) {
        try {
          finalArray = JSON.parse(parsed[0]);
        } catch (e) {
          finalArray = parsed;
        }
      } else {
        finalArray = parsed.flat();
      }
    } else {
      finalArray = [parsed];
    }

    return finalArray.flatMap(item => {
      if (typeof item === 'string' && item.includes(',')) {
        return item.split(',').map(s => s.trim());
      }
      return item;
    }).filter(Boolean);
  };

  const [files, setFiles] = useState<AttachedFile[]>(
    parseAttachments(initialData?.attachments).map(rawPath => {
      const path = (!rawPath.startsWith('http') && !rawPath.startsWith('/')) ? `/uploads/${rawPath}` : rawPath;
      return {
        file: new File([], path.split('/').pop() || 'file'),
        progress: 100,
        status: 'uploaded' as const,
        path: path,
        preview: path
      };
    })
  );

  useEffect(() => {
    if (initialData) {
      setFormData(prev => ({
        ...prev,
        name: initialData.name ?? prev.name,
        phoneNumber: initialData.phoneNumber ?? prev.phoneNumber,
        emailAddress: initialData.emailAddress ?? prev.emailAddress,
        shippingMethod: initialData.shippingMethod ?? prev.shippingMethod,
        billingAddress: initialData.billingAddress ?? prev.billingAddress,
        shippingAddress: initialData.shippingAddress ?? prev.shippingAddress,
        sameAsBilling: initialData.sameAsBilling ?? prev.sameAsBilling,
        paymentTerms: initialData.paymentTerms ?? prev.paymentTerms,
        company: initialData.company ?? prev.company,
        speciality: initialData.speciality ?? prev.speciality,
        address: initialData.address ?? prev.address,
        industry: initialData.industry ?? prev.industry,
        notes: initialData.notes ?? prev.notes,
        status: initialData.status ?? prev.status,
        profilePicture: initialData.profilePicture ?? prev.profilePicture,
        currencyCode: initialData.currencyCode ?? prev.currencyCode,
        customerTier: initialData.customerTier ?? prev.customerTier,
        leadTimeDays: initialData.leadTimeDays ?? prev.leadTimeDays,
        creditLimit: initialData.creditLimit ?? prev.creditLimit,
      }));
      if (initialData.pointsOfContact && initialData.pointsOfContact.length > 0) {
        setContacts(normalizeContacts(initialData.pointsOfContact));
      }
      if (initialData.attachments) {
        const parsed = parseAttachments(initialData.attachments);
        setFiles(parsed.map(rawPath => {
          const path = (!rawPath.startsWith('http') && !rawPath.startsWith('/')) ? `/uploads/${rawPath}` : rawPath;
          return {
            file: new File([], path.split('/').pop() || 'file'),
            progress: 100,
            status: 'uploaded' as const,
            path: path,
            preview: path
          };
        }));
      }
    }
  }, [initialData]);

  useEffect(() => {
    const wrapper = document.getElementById('entity-form-wrapper');
    const scrollContainer = wrapper?.closest('.overflow-y-auto') || window;

    const handleScroll = () => {
      let scrollTop, docHeight, winHeight;

      if (scrollContainer === window) {
        scrollTop = window.scrollY || document.documentElement.scrollTop;
        docHeight = document.documentElement.scrollHeight;
        winHeight = window.innerHeight;
      } else {
        const el = scrollContainer as HTMLElement;
        scrollTop = el.scrollTop;
        docHeight = el.scrollHeight;
        winHeight = el.clientHeight;
      }

      if (docHeight > winHeight) {
        const scrollPercent = scrollTop / (docHeight - winHeight);
        setScrollProgress(Math.min(100, Math.max(0, scrollPercent * 100)));
      } else {
        setScrollProgress(0);
      }
    };

    scrollContainer.addEventListener('scroll', handleScroll);
    handleScroll();

    return () => scrollContainer.removeEventListener('scroll', handleScroll);
  }, []);



  useEffect(() => {
    const fetchTags = async () => {
      try {
        const endpoint = entityType === "Customer" ? "/api/customers" : "/api/vendors";
        const res = await api.get(endpoint);
        const entitiesList = res.data?.customers || res.data?.vendors || res.data?.data || (Array.isArray(res.data) ? res.data : []);

        const uniqueShipping = Array.from(new Set(entitiesList.map((e: any) => e.shippingMethod).filter(Boolean))).slice(0, 5) as string[];
        const uniquePayment = Array.from(new Set(entitiesList.map((e: any) => e.paymentTerms).filter(Boolean))).slice(0, 5) as string[];

        setRecentTags({ shippingMethods: uniqueShipping, paymentTerms: uniquePayment });
      } catch (err) {
        console.error("Failed to fetch tags", err);
      }
    };
    fetchTags();
  }, [entityType]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setIsDirty(true);
    const { name, value } = e.target;
    setFormData(prev => {
      const next = { ...prev, [name]: value };
      if (name === "billingAddress" && prev.sameAsBilling) {
        next.shippingAddress = value;
      }
      return next;
    });
    setErrors(prev => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const calculateProgress = () => {
    const hasValidPOC = contacts.some(
      (c) =>
        (c.fullName || "").trim() &&
        ((c.phoneNumber || "").trim() || (c.email || "").trim())
    );
    const hasValidDoc = files.length > 0;

    const fieldsToCheck = [
      { name: `${entityNameLabel}`, value: formData.name },
      { name: 'Phone Number', value: formData.phoneNumber },
      { name: 'Email Address', value: formData.emailAddress },
      { name: 'Shipping Method', value: formData.shippingMethod },
      { name: 'Billing Address', value: formData.billingAddress },
      { name: 'Shipping Address', value: formData.shippingAddress },
      { name: 'Payment Terms', value: formData.paymentTerms },
      { name: 'Notes', value: formData.notes },
      { name: 'Profile Picture', value: formData.profilePicture },
      { name: 'Point of Contact', value: hasValidPOC },
      { name: 'Document', value: hasValidDoc },
      { name: 'Credit Limit', value: formData.creditLimit != null ? String(formData.creditLimit) : '' },
      ...(entityType === "Vendor"
        ? [
          { name: 'Lead Time (Days)', value: formData.leadTimeDays != null && formData.leadTimeDays > 0 ? String(formData.leadTimeDays) : '' },
          { name: 'Speciality', value: formData.speciality || '' },
        ]
        : [
          { name: 'Customer Keyword', value: formData.industry || '' },
          { name: 'Currency Code', value: formData.currencyCode || '' },
          { name: 'Customer Tier', value: formData.customerTier || '' },
        ]),
    ];

    const filledFields = fieldsToCheck.filter(f => {
      if (typeof f.value === 'string') return f.value.trim().length > 0;
      return !!f.value;
    });

    const missingFields = fieldsToCheck.filter(f => {
      if (typeof f.value === 'string') return f.value.trim().length === 0;
      return !f.value;
    }).map(f => f.name);

    return {
      percentage: Math.round((filledFields.length / fieldsToCheck.length) * 100),
      missingFields
    };
  };

  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsDirty(true);
    const { name, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: checked,
      ...(name === "sameAsBilling" && checked ? { shippingAddress: prev.billingAddress } : {})
    }));
  };

  const handleFilesSelect = (selectedFiles: AttachedFile[]) => {
    setIsDirty(true);
    setFiles(prev => [...prev, ...selectedFiles]);
  };

  const handleFileRemove = (index: number) => {
    setIsDirty(true);
    setFiles(files.filter((_, i) => i !== index));
  };

  const validateForm = (): Record<string, string> => {
    const next: Record<string, string> = {};
    const req = (v: string) => (v || "").trim() === "";

    if (req(formData.name)) next.name = `${entityNameLabel} is required`;

    if (req(formData.phoneNumber)) {
      next.phoneNumber = "Phone number is required";
    } else if (!isValidPhoneNumber(formData.phoneNumber)) {
      next.phoneNumber = "Enter a valid phone number with country code and 7-15 digits";
    }

    if (req(formData.emailAddress)) next.emailAddress = "Email address is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.emailAddress.trim()))
      next.emailAddress = "Enter a valid email address";
    if (req(formData.shippingMethod)) next.shippingMethod = "Shipping method is required";
    if (req(formData.billingAddress)) next.billingAddress = "Billing address is required";
    if (!formData.sameAsBilling && req(formData.shippingAddress))
      next.shippingAddress = "Shipping address is required";

    const pocIncomplete = contacts.some((c) => {
      const hasName = (c.fullName || "").trim().length > 0;
      const hasPhone = (c.phoneNumber || "").trim().length > 0;
      const hasEmail = (c.email || "").trim().length > 0;

      const anyFilled = hasName || hasPhone || hasEmail;
      // Name required; phone OR email is enough (not both mandatory).
      const valid = hasName && (hasPhone || hasEmail);

      return anyFilled && !valid;
    });

    if (pocIncomplete) {
      next.pointsOfContact =
        "If a contact is added, Name is required and at least Phone or Email must be provided.";
    } else {
      const invalidPocPhone = contacts.some((c) => {
        if ((c.phoneNumber || "").trim().length > 0) {
          return !isValidPhoneNumber(c.phoneNumber || "");
        }
        return false;
      });
      if (invalidPocPhone) {
        next.pointsOfContact = "One or more contacts have an invalid phone number. Use country code and 7-15 digits.";
      } else {
        const invalidPocEmail = contacts.some((c) => {
          const email = (c.email || "").trim();
          if (!email) return false;
          return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        });
        if (invalidPocEmail) {
          next.pointsOfContact = "One or more contacts have an invalid email address.";
        }
      }
    }

    return next;
  };

  const isSubmitting = loading || externalLoading;

  const performSubmit = async () => {
    setHasAttemptedSubmit(true);
    const newErrors = validateForm();
    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      setTimeout(() => {
        const errorElement = document.querySelector('[aria-invalid="true"], .error-message');
        if (errorElement) {
          errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
      return;
    }

    showConfirmModal({
      title: "Do you want to save the changes?",
      confirmText: "Yes",
      cancelText: "No",
      onConfirm: async () => {
        setErrors({});
        const dataToSubmit = { ...formData };
        if (!dataToSubmit.status || dataToSubmit.status === "Draft") {
          dataToSubmit.status = "Pending";
        }
        setFormData(dataToSubmit);

        setLoading(true);

        try {
          const uploadedFilePaths: string[] = [];

          for (const fileObj of files) {
            // Only upload actual new files (size > 0), retain URLs for existing dummy files
            if (fileObj.file.size > 0) {
              const uploadData = new FormData();
              // Append entityType first so multer sees it before the file stream
              uploadData.append("entityType", entityType.toLowerCase());
              uploadData.append("file", fileObj.file);

              const uploadRes = await api.post("/api/uploads", uploadData, {
                headers: { "Content-Type": "multipart/form-data" }
              });

              if (uploadRes.data?.filePath) {
                uploadedFilePaths.push(uploadRes.data.filePath);
              }
            } else if (fileObj.path) {
              uploadedFilePaths.push(fileObj.path);
            }
          }

          const validContacts = contacts.filter(c => (c.fullName || '').trim() !== "");

          // Clear dirty state BEFORE calling onSubmit so that if onSubmit 
          // triggers navigation (like navigate("/vendors")), the blocker isn't triggered.
          setIsDirty(false);

          try {
            await onSubmit({
              ...dataToSubmit,
              pointsOfContact: validContacts,
              attachments: uploadedFilePaths
            });
          } catch (submitErr) {
            // Restore dirty state if submission failed
            setIsDirty(true);
            throw submitErr;
          }

        } catch (err: any) {
          console.error(err);
          const message = err?.response?.data?.message || err?.message || "An unexpected error occurred during submission.";
          if (message !== "Failed to save customer" && !message.includes("A customer with the name")) {
             // Only show if it's a completely unhandled fallback, otherwise inner forms should handle their own toasts
             // But actually, just don't toast here if we expect inner to toast. 
             // Wait, if inner throws, it already toasted. We shouldn't toast twice!
             // Let's just leave it as console.error and let inner handle toast, BUT not swallow so that the parent knows it failed!
             // The main issue was `onSubmit` NOT throwing. By throwing in `onSubmit`, `setIsDirty(true)` runs and we don't clear the form / navigate!
          }
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleBackClick = () => {
    if (isDirty) {
      const isDraft = !formData.status || formData.status === "Draft";
      const message = isDraft
        ? "You have unsaved changes. Do you want to save them as a Draft?"
        : "You have unsaved changes. Do you want to save them?";

      showConfirmModal({
        title: message,
        confirmText: isDraft ? "Save as Draft" : "Save",
        cancelText: "Discard",
        type: "warning",
        onConfirm: () => performSubmit(),
        onCancel: () => {
          if (onBack) {
            onBack();
          } else {
            window.location.href = `/app/${entityType.toLowerCase()}s`;
          }
        }
      });
    } else {
      if (onBack) onBack();
      else window.location.href = `/app/${entityType.toLowerCase()}s`;
    }
  };


  const handleGlobalKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      const target = e.target as HTMLElement;
      if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') {
        return; // Let Enter work normally on textareas and buttons
      }

      e.preventDefault();

      const focusableElements = Array.from(
        document.querySelectorAll(
          'input:not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly]), button:not([disabled])'
        )
      ) as HTMLElement[];

      const index = focusableElements.indexOf(target);
      if (index > -1 && index < focusableElements.length - 1) {
        focusableElements[index + 1].focus();
      }
    }
  };


  // Seed the header badge with the current comment count (edit mode only). The
  // drawer's CommentPanel keeps it in sync afterwards via onCountChange.
  useEffect(() => {
    if (entityId == null || !enableComments) return;
    let cancelled = false;
    const commentsUrl =
      entityType === "Vendor"
        ? `/api/vendor-comments/${entityId}`
        : `/api/comments/${entityId}`;
    api
      .get(commentsUrl)
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.comments ?? [];
        const total = list.reduce(
          (sum: number, c: any) => sum + 1 + (Array.isArray(c.replies) ? c.replies.length : 0),
          0
        );
        setCommentCount(total);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [entityId, enableComments, entityType]);

  return (
    <>
      <UnsavedChangesGuard isDirty={isDirty} />
      <FormHeroShell
        breadcrumbs={[
          { label: "DASHBOARD", href: `/${entityType.toLowerCase()}s/` },
          { label: `${entityType.toUpperCase()}S`, href: `/${entityType.toLowerCase()}s/` }
        ]}
        title={title}
        subtitle={subtitle}
        historyEntityType={entityType}
        historyEntityId={entityId}
        headerActions={
          enableComments && entityId != null ? (
            <button
              onClick={() => setCommentsOpen(true)}
              className="flex items-center justify-center gap-2 text-[14px] font-medium text-white px-4 py-2.5 bg-black/40 border border-gray-700 backdrop-blur-md rounded-full shadow-lg hover:bg-black/60 transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Comments ({commentCount})</span>
            </button>
          ) : null
        }
      >
        <div id="entity-form-wrapper" className="flex-1 min-w-0 pb-8 relative" onKeyDown={handleGlobalKeyDown}>
          <main className="w-full max-w-[1600px] mx-auto relative px-6">
            {entityType === "Customer" && <WorkflowPageTagsBanner entityType="customer" />}
            <div className="flex flex-col lg:flex-row gap-8 relative">
              <div className="flex-1 min-w-0" id="entity-form-inner">

                {(() => {
                  const progress = calculateProgress();
                  return (
                    <ProgressRecorder
                      title={`${entityType} Profile`}
                      percentage={progress.percentage}
                      missingFields={progress.missingFields}
                    />
                  );
                })()}

                {/* Form Content */}
                <TagGatedSection
                  enabled={entityType === "Customer" || entityType === "Vendor"}
                  entityType={entityType.toLowerCase()}
                  sectionKey={`${entityType.toLowerCase()}_information`}
                >
                  <div className="bg-white rounded-[24px] shadow-sm border border-gray-100 overflow-hidden mb-6">
                    {/* Toolbar */}
                    <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100 shrink-0">
                          <Users className="w-5 h-5 text-gray-600" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-bold text-gray-900 truncate">{entityType} Information</h3>
                          <p className="text-[12px] text-gray-500 truncate">Basic details and contact information</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {onTutorialClick && (
                          <button
                            type="button"
                            onClick={onTutorialClick}
                            className="flex items-center gap-2 px-3.5 py-1.5 text-[13px] font-semibold text-[#A00000] bg-red-50 border border-red-100 rounded-full hover:bg-red-100/80 transition-colors shrink-0"
                          >
                            <Map className="w-3.5 h-3.5" />
                            Take a Tour
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleBackClick}
                          className="px-4 sm:px-6 py-1.5 sm:py-2 text-[14px] font-medium text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={performSubmit}
                          disabled={isSubmitting}
                          style={{ boxShadow: "0px 0px 11px 4px #FF1111 inset" }}
                          className="px-6 sm:px-8 py-1.5 sm:py-2 text-[14px] font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000] transition-colors disabled:opacity-50"
                        >
                          {isSubmitting ? "Saving..." : "Save"}
                        </button>
                        <div className="flex items-center gap-2 px-4 py-1.5 bg-white border border-gray-200 rounded-full text-[13px] font-medium text-gray-600">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                          {formData.status || "Pending"}
                        </div>
                      </div>
                    </div>

                    {/* Profile Picture */}
                    <div className="p-4 sm:p-6 border-b border-gray-100">
                      <div
                        data-tutorial="entity-profile-picture"
                        className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6"
                      >
                        <div className="flex-shrink-0">
                          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-4 border-white shadow-md overflow-hidden bg-gray-50 flex items-center justify-center">
                            {formData.profilePicture ? (
                              <img src={formData.profilePicture} alt="Profile" className="w-full h-full object-cover" />
                            ) : (
                              <Users className="w-8 h-8 text-gray-400" />
                            )}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <SectionHelpLabel
                            title="Profile Picture"
                            subtitle={`Upload a profile picture for this ${entityType.toLowerCase()}. Used in dashboards and cards.`}
                            help={help.profilePicture}
                          />
                          <div className="mt-3 flex flex-wrap gap-2">
                            <label className="cursor-pointer px-4 py-1.5 bg-[#A00000] text-white text-xs font-medium rounded-full hover:bg-[#8A0000] transition-colors inline-block">
                              Upload Image
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const uploadData = new FormData();
                                  uploadData.append("entityType", entityType.toLowerCase());
                                  uploadData.append("file", file);
                                  try {
                                    const res = await api.post("/api/uploads", uploadData, {
                                      headers: { "Content-Type": "multipart/form-data" }
                                    });
                                    const uploadedPath = res.data.filePath;
                                    const fullPath = (!uploadedPath.startsWith('http') && !uploadedPath.startsWith('/'))
                                      ? `/uploads/${uploadedPath}`
                                      : uploadedPath;
                                    setFormData(prev => ({ ...prev, profilePicture: fullPath }));
                                    setIsDirty(true);
                                  } catch (err) {
                                    console.error("Upload failed", err);
                                  } finally {
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </label>
                            {formData.profilePicture && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData(prev => ({ ...prev, profilePicture: null }));
                                  setIsDirty(true);
                                }}
                                className="px-4 py-1.5 bg-gray-100 text-gray-600 text-xs font-medium rounded-full hover:bg-gray-200 transition-colors"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Fields Grid */}
                    <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-x-6 sm:gap-x-8 gap-y-5 sm:gap-y-6">
                      <FormInput
                        data-tutorial="entity-name"
                        label={entityNameLabel}
                        required
                        name="name"
                        value={formData.name}
                        onChange={handleInputChange}
                        error={errors.name}
                        help={help.name}
                        placeholder={entityNameLabel === "Customer Name" ? "e.g. John Doe" : "e.g. Steel Industry"}
                      />
                      <div data-tutorial="entity-phone">
                        <PhoneInput
                          label="Phone Number"
                          required
                          name="phoneNumber"
                          value={formData.phoneNumber}
                          help={help.phone}
                          onChange={(val) => {
                            setFormData(prev => ({ ...prev, phoneNumber: val }));
                            setIsDirty(true);
                            if (errors.phoneNumber) {
                              setErrors(prev => {
                                const next = { ...prev };
                                delete next.phoneNumber;
                                return next;
                              });
                            }
                          }}
                          error={errors.phoneNumber}
                          placeholder="e.g. 1234567890"
                        />
                      </div>
                      <FormInput
                        data-tutorial="entity-email"
                        label="Email Address"
                        required
                        type="email"
                        name="emailAddress"
                        value={formData.emailAddress}
                        onChange={handleInputChange}
                        error={errors.emailAddress}
                        help={help.email}
                        placeholder="e.g. contact@company.com"
                      />
                      <FormInput
                        data-tutorial="entity-shipping-method"
                        label="Shipping Method"
                        required
                        name="shippingMethod"
                        value={formData.shippingMethod}
                        onChange={handleInputChange}
                        error={errors.shippingMethod}
                        help={help.shippingMethod}
                        placeholder="Select shipping method"
                        tags={recentTags.shippingMethods}
                        onTagClick={(tag) => {
                          setIsDirty(true);
                          setFormData(prev => ({ ...prev, shippingMethod: tag }));
                          setErrors(prev => {
                            if (!prev.shippingMethod) return prev;
                            const next = { ...prev };
                            delete next.shippingMethod;
                            return next;
                          });
                        }}
                      />
                      <FormTextarea
                        data-tutorial="entity-billing-address"
                        label="Billing Address"
                        required
                        name="billingAddress"
                        value={formData.billingAddress}
                        onChange={handleInputChange}
                        error={errors.billingAddress}
                        help={help.billingAddress}
                        placeholder="City, Street, Zip, Country"
                        rows={4}
                      />
                      <div className="flex flex-col gap-1.5" data-tutorial="entity-shipping-address">
                        <FormFieldLabel
                          label="Shipping Address"
                          required
                          help={help.shippingAddress}
                        />
                        <div className="border border-gray-200 rounded-lg overflow-hidden flex flex-col focus-within:border-[#A00000] focus-within:ring-4 focus-within:ring-[#A00000]/20 transition-shadow">
                          <div className="bg-gray-50 border-b border-gray-200 px-4 py-2.5 flex items-center justify-between">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                name="sameAsBilling"
                                checked={formData.sameAsBilling}
                                onChange={handleCheckboxChange}
                                className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                              />
                              <span className="text-sm text-gray-700">Same as Billing Address</span>
                            </label>
                            <span className="text-[11px] text-gray-400">Tap to enter separately</span>
                          </div>
                          <textarea
                            name="shippingAddress"
                            value={formData.shippingAddress}
                            onChange={handleInputChange}
                            disabled={formData.sameAsBilling}
                            placeholder="City, Street, Zip, Country"
                            rows={3}
                            className="w-full px-4 py-3 border-none text-sm focus:outline-none resize-none disabled:bg-gray-50 disabled:text-gray-500"
                          />
                        </div>
                        {errors.shippingAddress && (
                          <span className="text-[12px] text-red-500 font-medium error-message">{errors.shippingAddress}</span>
                        )}
                      </div>
                      <FormInput
                        data-tutorial="entity-payment-terms"
                        label="Payment Terms"
                        name="paymentTerms"
                        value={formData.paymentTerms}
                        onChange={handleInputChange}
                        help={help.paymentTerms}
                        placeholder="Select payment terms"
                        tags={recentTags.paymentTerms}
                        onTagClick={(tag) => {
                          setIsDirty(true);
                          setFormData(prev => ({ ...prev, paymentTerms: tag }));
                        }}
                      />
                      <FormTextarea
                        label="Notes"
                        name="notes"
                        value={formData.notes}
                        onChange={handleInputChange}
                        placeholder="special instruction"
                        rows={4}
                      />

                      {entityType === "Vendor" && (
                        <>
                          <FormInput
                            label="Speciality"
                            name="speciality"
                            value={formData.speciality || ""}
                            onChange={handleInputChange}
                            placeholder="e.g. CNC machining, sheet metal, fabrication"
                          />
                          <FormTextarea
                            label="Vendor Address"
                            name="address"
                            value={formData.address || ""}
                            onChange={handleInputChange}
                            placeholder="Street, city, postcode"
                            rows={3}
                          />
                        </>
                      )}

                      {entityType === "Customer" && (
                        <>
                          <FormInput
                            label="Keyword"
                            name="industry"
                            value={formData.industry || ""}
                            disabled={loading || externalLoading}
                            onChange={(e) => {
                              setIsDirty(true);
                              const keyword = e.target.value.replace(/[,;]+/g, " ").trim().slice(0, 3);
                              setFormData((prev) => ({ ...prev, industry: keyword }));
                            }}
                            maxLength={3}
                            placeholder="Keyword"
                          />
                          <FormInput
                            label="Currency Code"
                            name="currencyCode"
                            value={formData.currencyCode || ""}
                            onChange={handleInputChange}
                            placeholder="e.g. GBP, USD, EUR"
                          />
                          <FormSelect
                            label="Customer Tier"
                            value={formData.customerTier || ""}
                            onChange={(val) => {
                              setFormData((prev) => ({ ...prev, customerTier: val }));
                              setIsDirty(true);
                            }}
                            options={["Bronze", "Silver", "Gold", "Platinum", "VIP"]}
                            placeholder="Select Tier"
                          />
                          <FormInput
                            label="Credit Limit"
                            name="creditLimit"
                            type="number"
                            value={formData.creditLimit?.toString() || ""}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : null;
                              setFormData((prev) => ({ ...prev, creditLimit: val }));
                              setIsDirty(true);
                            }}
                            placeholder="e.g. 5000"
                          />
                        </>
                      )}

                      {entityType === "Vendor" && (
                        <>
                          <FormInput
                            label="Lead Time (Days)"
                            name="leadTimeDays"
                            type="number"
                            value={formData.leadTimeDays?.toString() || ""}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : null;
                              setFormData((prev) => ({ ...prev, leadTimeDays: val }));
                              setIsDirty(true);
                            }}
                            placeholder="e.g. 15"
                          />
                          <FormInput
                            label="Credit Limit"
                            name="creditLimit"
                            type="number"
                            value={formData.creditLimit?.toString() || ""}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : null;
                              setFormData((prev) => ({ ...prev, creditLimit: val }));
                              setIsDirty(true);
                            }}
                            placeholder="e.g. 10000"
                          />
                        </>
                      )}

                      {entityType === "Vendor" && onVendorTagsChange && onCreateTag && (
                        <div className="col-span-full">
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Vendor Tags
                          </label>
                          <p className="text-xs text-gray-500 mb-2">
                            3-letter codes such as WOO or GRA. Inventory that starts with a tag is listed below, and those vendors are suggested on subcontract quotations.
                          </p>
                          <TagMultiSelect
                            selectedTags={vendorTags}
                            allTags={allTags}
                            onChange={(tags) => {
                              onVendorTagsChange(tags);
                              setIsDirty(true);
                            }}
                            onCreateTag={onCreateTag}
                            disabled={loading || externalLoading}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </TagGatedSection>

                <TagGatedSection
                  enabled={entityType === "Customer"}
                  entityType="customer"
                  sectionKey="point_of_contact"
                  className="mb-0"
                >
                  <div ref={section2Ref} data-section="2" data-tutorial="entity-poc-section" className="bg-white rounded-xl border-2 border-gray-300 shadow-md overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both ease-out delay-200">
                    <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100 shrink-0">
                          <Users className="w-5 h-5 text-gray-600" />
                        </div>
                        <div className="min-w-0">
                          <SectionHelpLabel
                            title="Point of Contact"
                            subtitle="People you can reach at this account"
                            help={help.poc}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setContacts([...contacts, { fullName: "", phoneNumber: "", email: "" }]);
                          setIsDirty(true);
                        }}
                        className="flex items-center gap-1.5 bg-[#FFF1F2] text-[#E11D48] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold hover:bg-[#FFE4E6] transition-colors shrink-0"
                      >
                        <Plus className="w-4 h-4" /> Add Additional Contact
                      </button>
                    </div>
                    <div className="p-6">
                      <ContactListEditor contacts={contacts} onChange={(c) => { setContacts(c); setIsDirty(true); }} />
                      {errors.pointsOfContact && (
                        <div className="mt-3 px-4 text-[12px] text-red-500 font-medium flex items-center gap-1.5 error-message">
                          <AlertCircle className="w-4 h-4" /> {errors.pointsOfContact}
                        </div>
                      )}
                    </div>
                  </div>
                </TagGatedSection>

                <div ref={section3Ref} data-section="3" data-tutorial="entity-documents-section" className="bg-white rounded-xl border-2 border-gray-300 shadow-md overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both ease-out delay-300">
                  <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100">
                      <FileText className="w-5 h-5 text-gray-600" />
                    </div>
                    <div>
                      <SectionHelpLabel
                        title="Documents & Files"
                        subtitle="Contracts, agreement, or supporting documents"
                        help={help.documents}
                      />
                    </div>
                  </div>

                  <div className="p-6">
                    <FileUpload
                      files={files}
                      onFilesSelect={handleFilesSelect}
                      onFileRemove={handleFileRemove}
                      previewOnHover
                    />
                  </div>
                </div>
                {/* Bottom Action Bar */}
                <div ref={submitRef} data-section="4" className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 pb-8 gap-4 mt-4 bg-[#F8FAFC]">
                  <div className="w-full sm:flex-1 order-3 sm:order-1 flex items-center justify-start">
                    <div className="text-[12px] text-gray-500 flex items-center gap-1 hidden sm:flex">
                      <span className="text-red-500">*</span> Required fields marked with *
                    </div>
                  </div>

                  <div className={`flex items-center justify-center gap-2 text-[13px] font-medium transition-opacity duration-300 order-1 sm:order-2 sm:flex-1 ${hasAttemptedSubmit && Object.keys(errors).length > 0 ? 'text-red-500 opacity-100' : 'text-gray-500 opacity-0'}`}>
                    <AlertCircle className="w-4 h-4" /> All required fields must be completed before saving
                  </div>

                  <div className="w-full sm:flex-1 flex justify-center sm:justify-end order-2 sm:order-3">
                    <button
                      type="button"
                      data-tutorial="entity-save-button"
                      onClick={performSubmit}
                      disabled={isSubmitting}
                      className="flex items-center justify-center gap-2 px-8 py-2.5 rounded-lg bg-[#A00000] text-white text-sm font-bold hover:bg-[#8A0000] transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm whitespace-nowrap"
                    >
                      {isSubmitting ? "Saving..." : `Save \u2192`}
                    </button>
                  </div>
                </div>
                {belowContent}
              </div>
            </div>
          </main>
        </div>
      </FormHeroShell>

      {enableComments && entityId != null && (
        <CommentDrawer
          open={commentsOpen}
          onClose={() => setCommentsOpen(false)}
          entityId={entityId}
          entityType={entityType}
          onCountChange={setCommentCount}
        />
      )}
    </>
  );
};

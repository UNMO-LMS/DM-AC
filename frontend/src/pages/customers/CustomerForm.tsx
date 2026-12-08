import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { EntityForm, type EntityFormData } from "../../components/forms/EntityForm";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { CustomerLinkedItemsDirectory } from "../../components/customers/CustomerLinkedItemsDirectory";
import { api } from "../../lib/api";
import toast from "react-hot-toast";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { useTutorial } from "../../contexts/TutorialContext";
import { TutorialChoicePopup } from "../../components/tutorial/TutorialChoicePopup";
import { useFieldTour } from "../../components/tutorial/useFieldTour";
import { buildEntityFormTutorial } from "../../lib/tutorials/entityForm.tutorial";

const customerTutorial = buildEntityFormTutorial("Customer");

export const CustomerForm: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { startTutorial, cancel } = useTutorial();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [draftId, setDraftId] = useState<number | null>(null);
  const [initialData, setInitialData] = useState<Partial<EntityFormData> | undefined>();

  useEffect(() => {
    if (!id) {
      setDraftId(null);
      setInitialData(undefined);
      setInitialLoading(false);
      return;
    }

    let cancelled = false;
    setDraftId(Number(id));
    setInitialData(undefined);
    setInitialLoading(true);

    api.get(`/api/customers/${id}`)
      .then(res => {
        if (cancelled || !res.data?.customer) return;
        const c = res.data.customer;
        setInitialData({
          name: c.customerName,
          phoneNumber: c.phoneNo,
          emailAddress: c.emailAddress,
          shippingMethod: c.shippingMethod,
          billingAddress: c.billingAddress,
          shippingAddress: c.shippingAddress,
          paymentTerms: c.paymentTerms,
          notes: c.notes,
          status: c.status,
          pointsOfContact: c.pointsOfContact ? (typeof c.pointsOfContact === 'string' ? JSON.parse(c.pointsOfContact) : c.pointsOfContact) : [],
          attachments: c.attachments ? (Array.isArray(c.attachments) ? c.attachments : [c.attachments]) : [],
          profilePicture: c.profilePicture || null,
          currencyCode: c.currencyCode || null,
          customerTier: c.customerTier || null,
          industry: c.industry || null,
          creditLimit: c.creditLimit || null,
        });
      })
      .catch(err => console.error("Failed to fetch customer", err))
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useFieldTour(customerTutorial);

  useEffect(() => {
    return () => {
      cancel();
    };
  }, [cancel]);

  const handleAutoSave = async (data: EntityFormData) => {
    if (!data.name?.trim() || !data.phoneNumber?.trim()) return;

    try {
      const normalizedCustomerName = String(data.name ?? "").replace(/\s+/g, " ").trim();
      const payload = {
        customerName: normalizedCustomerName,
        phoneNo: data.phoneNumber,
        emailAddress: data.emailAddress,
        shippingMethod: data.shippingMethod,
        billingAddress: data.billingAddress,
        shippingAddress: data.shippingAddress,
        paymentTerms: data.paymentTerms,
        industry: data.industry || null,
        notes: data.notes,
        status: data.status || "Pending",
        pointsOfContact: data.pointsOfContact,
        attachments: data.attachments,
        profilePicture: data.profilePicture,
        currencyCode: data.currencyCode,
        customerTier: data.customerTier,
        creditLimit: data.creditLimit,
        isInitialCreate: !id,
      };

      if (draftId) {
        await api.put(`/api/customers/update/${draftId}`, payload);
      } else {
        const res = await api.post("/api/customers/add", payload);
        if (res.data?.customer?.id) {
          setDraftId(res.data.customer.id);
        }
      }
    } catch (e: any) {
      const message = e?.response?.data?.message || "Autosave failed";
      toast.error(message);
      console.error("Autosave failed", e);
    }
  };

  const handleSubmit = async (data: EntityFormData) => {
    setLoading(true);
    try {
      const normalizedCustomerName = String(data.name ?? "").replace(/\s+/g, " ").trim();
      const payload = {
        customerName: normalizedCustomerName,
        phoneNo: data.phoneNumber,
        emailAddress: data.emailAddress,
        shippingMethod: data.shippingMethod,
        billingAddress: data.billingAddress,
        shippingAddress: data.shippingAddress,
        paymentTerms: data.paymentTerms,
        industry: data.industry || null,
        notes: data.notes,
        status: data.status,
        pointsOfContact: data.pointsOfContact,
        attachments: data.attachments,
        profilePicture: data.profilePicture,
        currencyCode: data.currencyCode,
        customerTier: data.customerTier,
        creditLimit: data.creditLimit,
        isInitialCreate: !id,
      };

      if (draftId) {
        const res = await api.put(`/api/customers/update/${draftId}`, payload);
        if (res.data?.workflowViolations?.length) {
          toast.error(
            "You edited this customer without the required workflow tag. The assigned team has been notified.",
            { duration: 6000 }
          );
        }
        showSuccessToast("Customer updated successfully!");
      } else {
        const res = await api.post("/api/customers/add", payload);
        if (res.data?.workflowViolations?.length) {
          toast.error(
            "You saved this customer without the required workflow tag. The assigned team has been notified.",
            { duration: 6000 }
          );
        }
        showSuccessToast("Customer saved successfully!");
      }
      setTimeout(() => navigate("/customers"), 0);
    } catch (e: any) {
      const message = e?.response?.data?.message || e?.message || "Failed to save customer";
      toast.error(message);
      console.error(e);
      throw e;
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout hideHeader>
      <TutorialChoicePopup
        stepCount={customerTutorial.steps.length}
        entityLabel="adding a customer"
      />
      {initialLoading ? (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]"></div>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <EntityForm 
            key={id ?? "new"}
            title={id ? (initialData?.name || "Edit Customer") : "Add New Customer"}
            subtitle={id ? "Edit Customer Profile" : "Fill in customer details to create new account"}
            entityNameLabel="Customer Name"
            entityType="Customer"
            entityId={id ? Number(id) : (draftId ? Number(draftId) : null)}
            initialData={id ? initialData : undefined}
            onBack={() => navigate("/customers")}
            onSubmit={handleSubmit}
            onAutoSave={handleAutoSave}
            loading={loading}
            onTutorialClick={() =>
              startTutorial(customerTutorial.screenId, { force: true, skipChoice: true })
            }
          />
          {id ? (
            <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 pb-10">
              <CustomerLinkedItemsDirectory
                customerId={id}
                keyword={initialData?.industry}
              />
            </div>
          ) : null}
        </div>
      )}
    </DashboardLayout>
  );
};

import type { Customer } from "../types/customer.types";
import type { Vendor } from "../types/vendor.types";

function hasValidPOC(pocData: any): boolean {
  if (!pocData) return false;
  try {
    const arr = typeof pocData === 'string' ? JSON.parse(pocData) : pocData;
    if (!Array.isArray(arr) || arr.length === 0) return false;
    // Check if at least one POC has name and (phone or email)
    return arr.some(poc => 
      poc?.fullName?.trim() && 
      (poc?.phoneNumber?.trim() || poc?.phone?.trim() || poc?.email?.trim())
    );
  } catch {
    return false;
  }
}

function hasValidDocument(attachmentsData: any): boolean {
  if (!attachmentsData) return false;
  try {
    if (typeof attachmentsData === 'string') {
      // Could be comma separated or JSON
      if (attachmentsData.trim().startsWith('[')) {
        const arr = JSON.parse(attachmentsData);
        return Array.isArray(arr) && arr.length > 0;
      }
      return attachmentsData.trim().length > 0;
    }
    if (Array.isArray(attachmentsData)) {
      return attachmentsData.length > 0;
    }
    return false;
  } catch {
    return false;
  }
}

export function calculateCustomerProgress(c: Customer): { percentage: number, missingFields: string[] } {
  const fields = [
    { name: 'Customer Name', value: c.customerName },
    { name: 'Phone Number', value: c.phoneNo },
    { name: 'Email Address', value: c.emailAddress },
    { name: 'Shipping Method', value: c.shippingMethod },
    { name: 'Billing Address', value: c.billingAddress },
    { name: 'Shipping Address', value: c.shippingAddress },
    { name: 'Payment Terms', value: c.paymentTerms },
    { name: 'Customer Keyword', value: c.industry },
    { name: 'Currency Code', value: c.currencyCode },
    { name: 'Customer Tier', value: c.customerTier },
    { name: 'Notes', value: c.notes },
    { name: 'Profile Picture', value: c.profilePicture },
    { name: 'Credit Limit', value: c.creditLimit != null ? String(c.creditLimit) : '' },
    { name: 'Point of Contact', value: hasValidPOC(c.pointsOfContact) },
    { name: 'Document', value: hasValidDocument(c.attachments) }
  ];
  
  const filledFields = fields.filter(f => typeof f.value === 'string' ? f.value.trim().length > 0 : !!f.value);
  const missingFields = fields.filter(f => !(typeof f.value === 'string' ? f.value.trim().length > 0 : !!f.value)).map(f => f.name);
  
  return {
    percentage: Math.round((filledFields.length / fields.length) * 100),
    missingFields
  };
}

export function calculateVendorProgress(v: Vendor): { percentage: number, missingFields: string[] } {
  const fields = [
    { name: 'Vendor Name', value: v.vendorName },
    { name: 'Phone Number', value: v.phoneNo },
    { name: 'Email Address', value: v.emailAddress },
    { name: 'Shipping Method', value: v.shippingMethod },
    { name: 'Billing Address', value: v.billingAddress },
    { name: 'Shipping Address', value: v.shippingAddress },
    { name: 'Payment Terms', value: v.paymentTerms },
    { name: 'Speciality', value: v.speciality },
    { name: 'Lead Time Days', value: (v.leadTimeDays ?? v.lead_time_days) ? String(v.leadTimeDays ?? v.lead_time_days) : '' },
    { name: 'Notes', value: v.notes },
    { name: 'Profile Picture', value: v.profilePicture },
    { name: 'Credit Limit', value: v.creditLimit != null ? String(v.creditLimit) : '' },
    { name: 'Point of Contact', value: hasValidPOC(v.pointsOfContact) },
    { name: 'Document', value: hasValidDocument(v.attachments) }
  ];
  
  const filledFields = fields.filter(f => typeof f.value === 'string' ? f.value.trim().length > 0 : !!f.value);
  const missingFields = fields.filter(f => !(typeof f.value === 'string' ? f.value.trim().length > 0 : !!f.value)).map(f => f.name);
  
  return {
    percentage: Math.round((filledFields.length / fields.length) * 100),
    missingFields
  };
}

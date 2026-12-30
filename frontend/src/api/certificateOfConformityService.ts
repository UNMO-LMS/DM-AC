import { api } from "../lib/api";
import { shareInFlight } from "../lib/shareInFlight";

export type CocEligibleShipment = {
  despatchNoteId: number;
  despatchNumber: string;
  invoiceNumber: string | null;
  shipmentSeq?: number;
  multipleDespatchNotes?: boolean;
  useShipmentDocumentSuffix?: boolean;
  cocNumberPrefix?: string;
  defaultCocSuffix?: string;
  cocNumber: string;
  dropdownLabel: string;
};

export type CocApprover = {
  name: string;
  role: string;
};

export type CertificateOfConformityDto = {
  id: number;
  salesOrderId: number;
  despatchNoteId: number;
  despatchNumber: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  cocNumber: string;
  customerName: string | null;
  customerPo: string | null;
  poLineNo: string | null;
  deviationRef: string | null;
  deviationDescription: string | null;
  materialCertification: boolean;
  treatmentCocs: boolean;
  materialAllocation: boolean;
  partIdentification: boolean;
  inspectionReport: boolean;
  testing: boolean;
  qcRole: string;
  qcName: string | null;
  qcDate: string | null;
  status: string;
};

export type CreateCertificatePayload = {
  despatchNoteId: number;
  cocNumber?: string;
  materialCertification?: boolean;
  treatmentCocs?: boolean;
  materialAllocation?: boolean;
  partIdentification?: boolean;
  inspectionReport?: boolean;
  testing?: boolean;
  qcName?: string;
  qcDate?: string;
  deviationRef?: string;
  deviationDescription?: string;
  poLineNo?: string;
};

export const certificateOfConformityService = {
  async list(salesOrderId: number): Promise<{
    certificates: CertificateOfConformityDto[];
    eligible: CocEligibleShipment[];
    approver: CocApprover;
  }> {
    const res = await shareInFlight(`certificates:${salesOrderId}`, () =>
      api.get(`/api/sales-orders/${salesOrderId}/certificates`).then((r) => ({ data: r.data }))
    );
    return {
      certificates: res.data?.certificates || [],
      eligible: res.data?.eligible || [],
      approver: {
        name: res.data?.approver?.name || "",
        role: res.data?.approver?.role || "",
      },
    };
  },

  async create(salesOrderId: number, payload: CreateCertificatePayload): Promise<CertificateOfConformityDto> {
    const res = await api.post(`/api/sales-orders/${salesOrderId}/certificates`, payload);
    if (!res.data?.ok) throw new Error(res.data?.message || "Failed to create certificate");
    return res.data.certificate;
  },

  async downloadPdf(salesOrderId: number, certId: number): Promise<Blob> {
    const res = await api.get(`/api/sales-orders/${salesOrderId}/certificates/${certId}/pdf`, {
      responseType: "blob",
    });
    return res.data;
  },
};

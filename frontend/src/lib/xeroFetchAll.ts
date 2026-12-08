import toast from "react-hot-toast";
import { askConfirm } from "./askConfirm";
import { integrationService } from "../api/integrationService";

/** Interactive Fetch All Vendors from Xero with per-name duplicate prompts. */
export async function runFetchAllXeroVendors(): Promise<{ imported: number; skipped: number; linked: number }> {
  const preview = await integrationService.previewXeroVendorsFetch();
  if (!preview?.ok) {
    throw new Error(preview?.error || "Failed to load Xero vendors");
  }

  let imported = 0;
  let skipped = 0;
  let linked = 0;

  for (const row of preview.vendors || []) {
    if (row.status === "already_linked") {
      skipped += 1;
      continue;
    }

    if (row.status === "name_match") {
      const existing = row.ampraMatches[0];
      const duplicate = await askConfirm({
        title: "This vendor is already in AmpraCore",
        message: `“${row.external_name}” matches AmpraCore vendor “${existing?.vendorName || row.external_name}”. Do you want to duplicate it?`,
        confirmText: "Yes, duplicate",
        cancelText: "No, use existing",
        type: "warning",
      });
      const result = await integrationService.importOneXeroVendor({
        external_id: row.external_id,
        external_name: row.external_name,
        action: duplicate ? "duplicate" : "link",
        mrp_vendor_id: duplicate ? null : existing?.id ?? null,
      });
      if (!result?.ok) {
        toast.error(result?.error || `Failed for ${row.external_name}`);
        continue;
      }
      if (duplicate) imported += 1;
      else linked += 1;
      continue;
    }

    // new
    const result = await integrationService.importOneXeroVendor({
      external_id: row.external_id,
      external_name: row.external_name,
      action: "create",
    });
    if (!result?.ok) {
      toast.error(result?.error || `Failed for ${row.external_name}`);
      continue;
    }
    imported += 1;
  }

  return { imported, skipped, linked };
}

/** Interactive Fetch All POs from Xero — skips duplicates; prompts on warehouse item conflicts. */
export async function runFetchAllXeroPurchaseOrders(): Promise<{
  imported: number;
  skipped: number;
  errors: number;
}> {
  const preview = await integrationService.previewXeroPurchaseOrdersFetch();
  if (!preview?.ok) {
    throw new Error(preview?.error || "Failed to load Xero purchase orders");
  }

  let imported = 0;
  let skipped = 0;
  let errors = 0;

  for (const po of preview.purchase_orders || []) {
    if (po.status === "already_synced") {
      skipped += 1;
      continue;
    }

    const item_decisions: Array<{
      line_index: number;
      action: "use_existing" | "duplicate" | "create";
      mrp_item_id?: number | null;
    }> = [];

    for (const line of po.lines || []) {
      if (!line.ampraMatch) {
        item_decisions.push({ line_index: line.line_index, action: "create" });
        continue;
      }

      const useSame = await askConfirm({
        title: "This item is already in your warehouse",
        message: `Xero line “${line.description}” matches AmpraCore item “${line.ampraMatch.itemName}” (${line.ampraMatch.itemId}). Do you want to use the same one, or create a duplicate?`,
        confirmText: "Use same item",
        cancelText: "Create duplicate",
        type: "warning",
      });

      if (useSame) {
        item_decisions.push({
          line_index: line.line_index,
          action: "use_existing",
          mrp_item_id: line.ampraMatch.id,
        });
      } else {
        item_decisions.push({ line_index: line.line_index, action: "duplicate" });
      }
    }

    try {
      const result = await integrationService.importOneXeroPurchaseOrder({
        xero_po_id: po.xero_po_id,
        item_decisions,
      });
      if (result?.skipped) {
        skipped += 1;
      } else if (result?.ok) {
        imported += 1;
      } else {
        errors += 1;
        toast.error(result?.error || `Failed PO ${po.po_number || po.xero_po_id}`);
      }
    } catch (err: any) {
      errors += 1;
      toast.error(err?.response?.data?.error || err?.message || `Failed PO ${po.po_number || po.xero_po_id}`);
    }
  }

  return { imported, skipped, errors };
}

/** Interactive Fetch All Invoices from Xero — imports new ACCREC invoices; prompts to connect SO. */
export async function runFetchAllXeroInvoices(): Promise<{
  imported: number;
  skipped: number;
  errors: number;
  linked: number;
}> {
  const { invoiceService } = await import("../api/invoiceService");
  const preview = await invoiceService.previewXeroFetch();
  if (!preview?.ok) {
    throw new Error(preview?.error || "Failed to load Xero invoices");
  }

  let imported = 0;
  let skipped = 0;
  let errors = 0;
  let linked = 0;

  for (const inv of preview.invoices || []) {
    if (inv.status === "already_synced") {
      skipped += 1;
      continue;
    }

    try {
      // Import without auto-linking — then ask how to connect
      const result = await invoiceService.importOneFromXero({
        xero_invoice_id: inv.xero_invoice_id,
        sales_order_id: null,
      });
      if (!result?.ok || !result.invoiceId) {
        errors += 1;
        toast.error(result?.error || `Failed invoice ${inv.invoice_number || inv.xero_invoice_id}`);
        continue;
      }
      imported += 1;

      const label = inv.invoice_number || inv.xero_invoice_id;
      let didLink = false;

      if (inv.suggested_sales_order_id) {
        const connectSuggested = await askConfirm({
          title: "Connect this Xero invoice to a Sales Order?",
          message: `Invoice “${label}” (${inv.customer_name || "no customer"}) looks related to a sales order (id ${inv.suggested_sales_order_id}${inv.reference ? `, ref ${inv.reference}` : ""}). Connect it? This sets the SO to Paid.`,
          confirmText: "Yes, connect",
          cancelText: "Not this SO",
          type: "info",
        });
        if (connectSuggested) {
          const linkedRes = await invoiceService.connectToSalesOrder(
            result.invoiceId,
            inv.suggested_sales_order_id
          );
          if (linkedRes?.ok) {
            linked += 1;
            didLink = true;
          } else {
            toast.error(linkedRes?.error || "Failed to connect sales order");
          }
        }
      }

      if (!didLink) {
        const createSo = await askConfirm({
          title: "This Sales Order does not exist in AmpraCore",
          message: `Invoice “${label}” does not have a corresponding Sales Order in AmpraCore. Would you like to create it, or would you like to connect this Invoice to another existing Sales Order?`,
          confirmText: "Create Sales Order",
          cancelText: "Leave unlinked",
          type: "info",
        });
        if (createSo) {
          const created = await invoiceService.createSalesOrderFromInvoice(result.invoiceId);
          if (created?.ok) {
            linked += 1;
            toast.success(`Created ${created.sales_order_number} for ${label}`);
          } else {
            toast.error(created?.error || "Failed to create sales order");
          }
        }
      }
    } catch (err: any) {
      errors += 1;
      toast.error(
        err?.response?.data?.error || err?.message || `Failed invoice ${inv.invoice_number || inv.xero_invoice_id}`
      );
    }
  }

  return { imported, skipped, errors, linked };
}

import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import {
  isContractRejected,
  normalizePartKey,
  resolvePartNoForSalesOrderItem,
} from "./contractSalesOrderGateService";

async function resolveSalesOrderItemForContract(contract: Contract): Promise<SalesOrderItem | null> {
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);

  if (contract.salesOrderItemId) {
    return itemRepo.findOne({
      where: { id: Number(contract.salesOrderItemId) },
      relations: ["salesOrder"],
    });
  }

  if (!contract.quotationId || !contract.partNo) return null;

  const soRepo = AppDataSource.getRepository(SalesOrder);
  const orders = await soRepo.find({ where: { quotation_id: Number(contract.quotationId) } });
  const partKey = normalizePartKey(contract.partNo);
  if (!partKey) return null;

  for (const order of orders) {
    const items = await itemRepo.find({
      where: { salesOrder: { id: order.id } },
      relations: ["salesOrder"],
    });
    for (const item of items) {
      const label = await resolvePartNoForSalesOrderItem(item);
      if (normalizePartKey(label) === partKey) return item;
    }
  }
  return null;
}

function roundMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function recalculateSalesOrderTotals(orderId: number): Promise<void> {
  const orderRepo = AppDataSource.getRepository(SalesOrder);
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);
  const order = await orderRepo.findOne({ where: { id: orderId } });
  if (!order) return;

  const items = await itemRepo.find({ where: { salesOrder: { id: orderId } } });
  const subtotal = items.reduce((sum, it) => sum + Number(it.total || 0), 0);
  const shipping = Number(order.shipping_cost || 0);
  const cert = Number(order.certifications_charge || 0);
  const discount = Number(order.discount || 0);
  const taxable = Math.max(0, subtotal + shipping + cert - discount);
  order.subtotal = roundMoney(subtotal);
  order.tax_amount = order.include_tax === false ? 0 : roundMoney(taxable * 0.2);
  order.total_amount = roundMoney(subtotal + Number(order.tax_amount || 0) + shipping + cert - discount);
  await orderRepo.save(order);
}

/** Zero line qty/price and refresh order totals when a contract review is rejected. */
export async function applyContractRejectionToLinkedSalesOrderItem(contract: Contract): Promise<void> {
  if (!isContractRejected(contract)) return;

  const item = await resolveSalesOrderItemForContract(contract);
  if (!item?.id) return;

  const itemRepo = AppDataSource.getRepository(SalesOrderItem);
  item.quantity = 0;
  item.price = 0;
  item.total = 0;
  await itemRepo.save(item);

  const orderId = item.salesOrder?.id;
  if (orderId) await recalculateSalesOrderTotals(orderId);
}

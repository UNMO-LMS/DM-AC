import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrder } from "../entity/SalesOrder";

export const addSalesOrderItem = async (req: Request, res: Response) => {
  try {
    const { sales_order_id, item_title, item_subtitle, quantity, price } = req.body;

    const orderRepo = AppDataSource.getRepository(SalesOrder);
    const itemRepo = AppDataSource.getRepository(SalesOrderItem);

    const order = await orderRepo.findOneBy({ id: sales_order_id });
    if (!order) return res.status(404).json({ message: "Sales order not found" });

    if (order.status === "In Progress") {
      return res.status(422).json({ message: "Cannot add items to an In Progress sales order" });
    }

    const qty = Number(quantity) || 0;
    const unitPrice = Number(price) || 0;

    const newItem = itemRepo.create({
      salesOrder: order,
      itemTitle: item_title,
      itemSubtitle: item_subtitle,
      quantity: qty,
      price: unitPrice,
      total: qty * unitPrice,
    });

    const saved = await itemRepo.save(newItem);
    res.status(201).json({ message: "Item added successfully", item: saved });
  } catch (error) {
    console.error("❌ ERROR ADDING ITEM:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getSalesOrderItems = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.sales_order_id);
    const itemRepo = AppDataSource.getRepository(SalesOrderItem);

    const items = await itemRepo.find({
      where: { salesOrder: { id } },
      order: { id: "ASC" },
    });

    res.json({ message: "Items fetched successfully", items });
  } catch (error) {
    console.error("❌ ERROR FETCHING ITEMS:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

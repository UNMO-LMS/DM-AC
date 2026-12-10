import express from "express";
import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { sortBySearchRelevance } from "../utils/searchRelevance";

const router = express.Router();

router.get("/search", async (req, res) => {
  try {
    const rawQuery = (req.query.q as string) || (req.query.name as string) || "";
    const query = rawQuery.trim();
    if (!query && req.query.recent === "1") {
      const recent = await AppDataSource.getRepository(Customer)
        .createQueryBuilder("customer")
        .where("LOWER(COALESCE(customer.status,'active')) <> 'inactive'")
        .select(["customer.id", "customer.customerName", "customer.customerCode", "customer.phoneNo", "customer.address", "customer.billingAddress", "customer.paymentTerms", "customer.emailAddress", "customer.pointsOfContact", "customer.profilePicture", "customer.company", "customer.status"])
        .orderBy("customer.id", "DESC")
        .take(20)
        .getMany();
      return res.json(recent);
    }
    if (!query) return res.json([]);

    const cleanNum = Number(query.replace(/^#|^cust-?/i, "").trim());
    const hasNum = !Number.isNaN(cleanNum) && cleanNum > 0;
    const lowerQ = query.toLowerCase();

    const qb = AppDataSource.getRepository(Customer)
      .createQueryBuilder("customer")
      .andWhere("LOWER(COALESCE(customer.status,'active')) <> 'inactive'");

    if (hasNum) {
      qb.andWhere(
        "(customer.id = :idNum OR customer.customerName LIKE :like OR customer.company LIKE :like OR customer.customerCode LIKE :like OR customer.emailAddress LIKE :like)",
        { idNum: cleanNum, like: `%${query}%` }
      );
    } else {
      qb.andWhere(
        "(customer.customerName LIKE :like OR customer.company LIKE :like OR customer.customerCode LIKE :like OR customer.emailAddress LIKE :like)",
        { like: `%${query}%` }
      );
    }

    qb.select([
      "customer.id",
      "customer.customerName",
      "customer.customerCode",
      "customer.phoneNo",
      "customer.address",
      "customer.billingAddress",
      "customer.paymentTerms",
      "customer.emailAddress",
      "customer.pointsOfContact",
      "customer.profilePicture",
      "customer.company",
      "customer.status",
    ]);

    // SQL-level prioritization
    qb.addOrderBy(
      `CASE
        WHEN LOWER(customer.customerName) = :lowerQ THEN 1
        WHEN LOWER(customer.customerName) LIKE :startsWith THEN 2
        WHEN LOWER(customer.customerName) LIKE :wordStarts THEN 3
        WHEN LOWER(COALESCE(customer.company, '')) LIKE :startsWith THEN 4
        WHEN LOWER(COALESCE(customer.customerCode, '')) LIKE :startsWith THEN 5
        WHEN LOWER(customer.customerName) LIKE :like THEN 6
        ELSE 7
      END`,
      "ASC"
    );
    qb.addOrderBy("customer.id", "DESC");
    qb.setParameters({
      lowerQ,
      startsWith: `${lowerQ}%`,
      wordStarts: `% ${lowerQ}%`,
      like: `%${query}%`,
    });

    const customers = await qb.take(50).getMany();

    // TypeScript fine-grained relevance ranking
    const sorted = sortBySearchRelevance(customers, query, (c) => [
      { text: c.customerName, weight: 1.0 },
      { text: c.customerCode, weight: 0.9 },
      { text: c.company, weight: 0.8 },
      { text: c.emailAddress, weight: 0.5 },
    ]);

    res.json(sorted);
  } catch (err) {
    console.error("❌ Error fetching customers:", err);
    res.status(500).json({ message: "Server error while fetching customers" });
  }
});

export default router;

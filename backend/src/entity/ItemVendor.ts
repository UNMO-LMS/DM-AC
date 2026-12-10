import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { Item } from "./Item";
import { Vendor } from "./Vendor";

@Entity("item_vendors")
export class ItemVendor {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "vendor_id", type: "int" })
  vendorId!: number;

  @ManyToOne(() => Vendor, { onDelete: "CASCADE" })
  @JoinColumn({ name: "vendor_id" })
  vendor!: Vendor;

  @Column({ name: "unit_price", type: "decimal", precision: 10, scale: 2 })
  unitPrice!: number;

  @Column({ name: "lead_time_days", type: "int", nullable: true })
  leadTimeDays!: number | null;

  @Column({ name: "is_primary", type: "boolean", default: false })
  isPrimary!: boolean;

  @Column({ name: "minimum_order_quantity", type: "int", nullable: true })
  minimumOrderQuantity!: number | null;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}


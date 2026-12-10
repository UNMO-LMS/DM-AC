import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { Item } from "./Item";

@Entity("item_transactions")
export class ItemTransaction {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @Column({
    name: "transaction_type",
    type: "enum",
    enum: ["received", "made", "used", "shipped", "adjusted", "transferred"],
  })
  transactionType!: string;

  @Column({ name: "quantity_change", type: "int" })
  quantityChange!: number;

  @Column({ name: "source_type", type: "varchar", length: 50, nullable: true })
  sourceType!: string | null;

  @Column({ name: "source_id", type: "int", nullable: true })
  sourceId!: number | null;

  @Column({ name: "location_id", type: "int", nullable: true })
  locationId!: number | null;

  @Column({ name: "lot_number", type: "varchar", length: 100, nullable: true })
  lotNumber!: string | null;

  @Column({ name: "transaction_date", type: "datetime" })
  transactionDate!: Date;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "created_by", type: "int", nullable: true })
  createdBy!: number | null;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;
}


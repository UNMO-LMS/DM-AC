import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Unique,
  Index,
} from "typeorm";
import { Item } from "./Item";
import { Customer } from "./Customer";

@Entity("item_customers")
@Unique(["itemId", "customerId"])
export class ItemCustomer {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index()
  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Index()
  @Column({ name: "customer_id", type: "int" })
  customerId!: number;

  @ManyToOne(() => Customer, { onDelete: "CASCADE" })
  @JoinColumn({ name: "customer_id" })
  customer!: Customer;

  @Column({ name: "matched_keyword", type: "varchar", length: 64, nullable: true })
  matchedKeyword!: string | null;

  @Column({ name: "source", type: "varchar", length: 16, default: "auto" })
  source!: "auto" | "manual";

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

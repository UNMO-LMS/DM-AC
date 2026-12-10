import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  UpdateDateColumn,
} from "typeorm";
import { Item } from "./Item";

@Entity("item_inventory")
export class ItemInventory {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @Column({ name: "location_id", type: "int", nullable: true })
  locationId!: number | null;

  @Column({ name: "job_id", type: "int", nullable: true })
  jobId!: number | null;

  @Column({ name: "quantity_on_hand", type: "int", default: 0 })
  quantityOnHand!: number;

  @Column({ name: "quantity_available", type: "int", default: 0 })
  quantityAvailable!: number;

  @Column({ name: "quantity_reserved", type: "int", default: 0 })
  quantityReserved!: number;

  @Column({ name: "quantity_incoming", type: "int", default: 0 })
  quantityIncoming!: number;

  @Column({ name: "quantity_demand", type: "int", default: 0 })
  quantityDemand!: number;

  @Column({ name: "last_transaction_date", type: "datetime", nullable: true })
  lastTransactionDate!: Date | null;

  @UpdateDateColumn({ name: "updated_at", type: "timestamp" })
  updatedAt!: Date;
}


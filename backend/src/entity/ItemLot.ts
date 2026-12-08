import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { Item } from "./Item";

@Entity("item_lots")
export class ItemLot {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @Column({ name: "lot_number", type: "varchar", length: 100, unique: true })
  lotNumber!: string;

  @Column({ type: "int" })
  quantity!: number;

  @Column({ name: "received_date", type: "date" })
  receivedDate!: Date;

  @Column({ name: "expiry_date", type: "date", nullable: true })
  expiryDate!: Date | null;

  @Column({ name: "location_id", type: "int", nullable: true })
  locationId!: number | null;

  @Column({ name: "certification_document", type: "text", nullable: true })
  certificationDocument!: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;
}


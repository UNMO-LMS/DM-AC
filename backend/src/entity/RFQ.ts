import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn
} from "typeorm";

@Entity({ name: "rfqs" })
export class RFQ {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "rfqNumber", length: 50, unique: true })
  rfqNumber!: string;

  @Column({ name: "scope", length: 50 })
  scope!: string; // 'item' or 'inventory'

  @Column({ name: "status", length: 50, default: "Draft" })
  status!: string; // 'Draft', 'Sent', 'Answered', 'Closed'

  @Column({ name: "dueDate", type: "varchar", length: 50, nullable: true })
  dueDate!: string | null;

  @Column({ name: "items", type: "longtext", nullable: true })
  items!: string | null; // JSON string of items/inventory and target prices

  @Column({ name: "vendors", type: "longtext", nullable: true })
  vendors!: string | null; // JSON string of selected vendor IDs or emails

  @Column({ name: "internalNotes", type: "longtext", nullable: true })
  internalNotes!: string | null;

  @Column({ name: "attachments", type: "longtext", nullable: true })
  attachments!: string | null; // JSON array of attachment file paths

  @Column({ name: "subject", type: "varchar", length: 255, nullable: true })
  subject!: string | null;

  @Column({ name: "message", type: "longtext", nullable: true })
  message!: string | null;

  @CreateDateColumn({ name: "createdAt", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updatedAt", type: "datetime" })
  updatedAt!: Date;
}

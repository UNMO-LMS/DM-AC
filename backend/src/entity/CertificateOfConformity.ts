import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";
import { SalesOrder } from "./SalesOrder";
import { DespatchNote } from "./DespatchNote";
import { Invoice } from "./Invoice";

export type CocLineSnapshot = {
  qty: number;
  partNo: string;
  rev: string;
  batchRef: string;
  poLine: string;
};

@Entity("certificates_of_conformity")
@Index("UQ_COC_DESPATCH_NOTE", ["despatchNoteId"], { unique: true })
@Index("IDX_COC_SALES_ORDER", ["salesOrderId"])
export class CertificateOfConformity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "sales_order_id", type: "int" })
  salesOrderId!: number;

  @ManyToOne(() => SalesOrder, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder?: SalesOrder;

  @Column({ name: "despatch_note_id", type: "int" })
  despatchNoteId!: number;

  @ManyToOne(() => DespatchNote, { onDelete: "CASCADE" })
  @JoinColumn({ name: "despatch_note_id" })
  despatchNote?: DespatchNote;

  @Column({ name: "invoice_id", type: "int", nullable: true })
  invoiceId!: number | null;

  @ManyToOne(() => Invoice, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "invoice_id" })
  invoice?: Invoice | null;

  @Column({ name: "coc_number", type: "varchar", length: 100 })
  cocNumber!: string;

  @Column({ name: "customer_name", type: "varchar", length: 255, nullable: true })
  customerName!: string | null;

  @Column({ name: "customer_po", type: "varchar", length: 255, nullable: true })
  customerPo!: string | null;

  @Column({ name: "po_line_no", type: "varchar", length: 255, nullable: true })
  poLineNo!: string | null;

  @Column({ name: "lines_json", type: "text", nullable: true })
  linesJson!: string | null;

  @Column({ name: "deviation_ref", type: "varchar", length: 255, nullable: true })
  deviationRef!: string | null;

  @Column({ name: "deviation_description", type: "text", nullable: true })
  deviationDescription!: string | null;

  @Column({ name: "material_certification", type: "boolean", default: false })
  materialCertification!: boolean;

  @Column({ name: "treatment_cocs", type: "boolean", default: false })
  treatmentCocs!: boolean;

  @Column({ name: "material_allocation", type: "boolean", default: false })
  materialAllocation!: boolean;

  @Column({ name: "part_identification", type: "boolean", default: false })
  partIdentification!: boolean;

  @Column({ name: "inspection_report", type: "boolean", default: false })
  inspectionReport!: boolean;

  @Column({ name: "testing", type: "boolean", default: false })
  testing!: boolean;

  @Column({ name: "qc_role", type: "varchar", length: 100, default: "Quality Manager" })
  qcRole!: string;

  @Column({ name: "qc_name", type: "varchar", length: 255, nullable: true })
  qcName!: string | null;

  @Column({ name: "qc_date", type: "date", nullable: true })
  qcDate!: string | null;

  @Column({ name: "status", type: "varchar", length: 32, default: "issued" })
  status!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}

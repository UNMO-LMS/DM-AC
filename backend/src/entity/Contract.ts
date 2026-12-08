import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity("contracts")
export class Contract {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "varchar", length: 50 })
  contractNo!: string;

  @Column({ type: "varchar", length: 255 })
  customerName!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  partNo!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  orderNo!: string;

  @Column({ name: "quotation_id", type: "int", nullable: true })
  quotationId!: number | null;

  @Column({ name: "sales_order_id", type: "int", nullable: true })
  salesOrderId!: number | null;

  @Column({ name: "sales_order_item_id", type: "int", nullable: true })
  salesOrderItemId!: number | null;

  @Column({ name: "has_customer_po", type: "enum", enum: ["Yes", "No"], default: "No" })
  has_customer_po!: "Yes" | "No";

  @Column({ name: "customer_rfq", type: "varchar", length: 255, nullable: true })
  customer_rfq!: string | null;

  @Column({ name: "section_workflow_states", type: "json", nullable: true })
  sectionWorkflowStates!: Record<string, string> | null;

  @Column({ type: "date", nullable: true })
  date!: string; // Using string to match your form's date input

  @Column({ type: "text", nullable: true })
  supplementaryInfo!: string;

  @Column({ type: "date", nullable: true })
  finalApprovalDate!: string; // Using string to match your form's date input

  @Column({ type: "varchar", length: 255, nullable: true })
  approvedBy!: string;

  @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
  cancellation!: string;

  @Column({ type: "json", nullable: true })
  attachments!: any;

  @Column({ type: "varchar", length: 100, default: "Pending" })
  status!: string;

  @Column({ type: "int", nullable: true })
  cr_template_version_id!: number | null;

  @Column({ type: "json", nullable: true })
  commercial_dynamic_responses!: any;

  @Column({ type: "json", nullable: true })
  production_dynamic_responses!: any;

  @Column({ type: "json", nullable: true })
  quality_dynamic_responses!: any;

  @Column({ type: "json", nullable: true })
  supply_chain_dynamic_responses!: any;

  @Column({ type: "json", nullable: true })
  cr_custom_schema!: any;

  @Column({ type: "boolean", default: false })
  is_completed!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { PurchaseOrder } from "./PurchaseOrder";
import { PurchaseOrderItem } from "./PurchaseOrderItem";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { SalesOrder } from "./SalesOrder";
import { SalesOrderItem } from "./SalesOrderItem";
import { Item } from "./Item";
import { User } from "./User";
import { QualityInspectionChecklist } from "./QualityInspectionChecklist";
import { QualityInspectionTest } from "./QualityInspectionTest";
import { QualityNonConformance } from "./QualityNonConformance";

@Entity("quality_inspections")
export class QualityInspection {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true, length: 50 })
  inspectionNumber!: string;

  @Column({
    type: "enum",
    enum: ["Incoming", "In-Process", "Final", "Outgoing"],
    name: "inspection_type",
  })
  inspectionType!: string;

  @Column({
    type: "enum",
    enum: ["Draft", "Pending", "In Progress", "Passed", "Failed", "Rejected"],
    default: "Draft",
  })
  status!: string;

  @Column({
    type: "enum",
    enum: ["Low", "Medium", "High", "Critical"],
    default: "Medium",
    nullable: true,
  })
  priority!: string;

  @Column({ name: "inspector_name", length: 255 })
  inspectorName!: string;

  @Column({ name: "inspected_by_user_id", type: "int", nullable: true })
  inspectedByUserId!: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "inspected_by_user_id" })
  inspectedByUser!: User | null;

  @Column({ name: "inspection_date", type: "datetime" })
  inspectionDate!: Date;

  @Column({ name: "scheduled_date", type: "datetime", nullable: true })
  scheduledDate!: Date | null;

  @Column({ name: "completion_date", type: "datetime", nullable: true })
  completionDate!: Date | null;

  // Source Document Links (nullable - only one will be populated)
  @Column({ name: "related_purchase_order_id", type: "int", nullable: true })
  relatedPurchaseOrderId!: number | null;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: "related_purchase_order_id" })
  relatedPurchaseOrder!: PurchaseOrder | null;

  @Column({ name: "related_purchase_order_item_id", type: "int", nullable: true })
  relatedPurchaseOrderItemId!: number | null;

  @ManyToOne(() => PurchaseOrderItem, { nullable: true })
  @JoinColumn({ name: "related_purchase_order_item_id" })
  relatedPurchaseOrderItem!: PurchaseOrderItem | null;

  @Column({ name: "related_job_id", type: "int", nullable: true })
  relatedJobId!: number | null;

  @ManyToOne(() => SalesOrderItemJob, { nullable: true })
  @JoinColumn({ name: "related_job_id" })
  relatedJob!: SalesOrderItemJob | null;

  @Column({ name: "related_sales_order_id", type: "int", nullable: true })
  relatedSalesOrderId!: number | null;

  @ManyToOne(() => SalesOrder, { nullable: true })
  @JoinColumn({ name: "related_sales_order_id" })
  relatedSalesOrder!: SalesOrder | null;

  @Column({ name: "related_sales_order_item_id", type: "int", nullable: true })
  relatedSalesOrderItemId!: number | null;

  @ManyToOne(() => SalesOrderItem, { nullable: true })
  @JoinColumn({ name: "related_sales_order_item_id" })
  relatedSalesOrderItem!: SalesOrderItem | null;

  @Column({ name: "related_item_id", type: "int", nullable: true })
  relatedItemId!: number | null;

  @ManyToOne(() => Item, { nullable: true })
  @JoinColumn({ name: "related_item_id" })
  relatedItem!: Item | null;

  // Quality Data
  @Column({ name: "item_number", length: 255 })
  itemNumber!: string;

  @Column({ name: "item_description", type: "text", nullable: true })
  itemDescription!: string | null;

  @Column({ name: "batch_number", length: 100, nullable: true })
  batchNumber!: string | null;

  @Column({ name: "lot_number", length: 100, nullable: true })
  lotNumber!: string | null;

  @Column({ name: "quantity_inspected", type: "int", default: 0 })
  quantityInspected!: number;

  @Column({ name: "quantity_passed", type: "int", default: 0 })
  quantityPassed!: number;

  @Column({ name: "quantity_failed", type: "int", default: 0 })
  quantityFailed!: number;

  @Column({ name: "sample_size", type: "int", default: 0 })
  sampleSize!: number;

  @Column({ name: "sample_method", length: 100, nullable: true })
  sampleMethod!: string | null;

  // Inspection Results
  @Column({
    type: "enum",
    enum: ["Pass", "Fail", "Conditional"],
    name: "overall_result",
    nullable: true,
  })
  overallResult!: string | null;

  @Column({ name: "defect_count", type: "int", default: 0 })
  defectCount!: number;

  @Column({ name: "critical_defects", type: "int", default: 0 })
  criticalDefects!: number;

  @Column({ name: "major_defects", type: "int", default: 0 })
  majorDefects!: number;

  @Column({ name: "minor_defects", type: "int", default: 0 })
  minorDefects!: number;

  // Notes & Attachments
  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "text", nullable: true })
  recommendations!: string | null;

  @Column({ name: "corrective_actions", type: "text", nullable: true })
  correctiveActions!: string | null;

  @Column({ type: "text", nullable: true })
  attachments!: string | null; // JSON array of file paths

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;

  @OneToMany(() => QualityInspectionChecklist, (checklist) => checklist.inspection, {
    cascade: true,
  })
  checklistItems!: QualityInspectionChecklist[];

  @OneToMany(() => QualityInspectionTest, (test) => test.inspection, { cascade: true })
  tests!: QualityInspectionTest[];

  @OneToMany(() => QualityNonConformance, (ncr) => ncr.inspection, { cascade: true })
  nonConformances!: QualityNonConformance[];
}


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
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { User } from "./User";

@Entity({ name: "job_ncrs" })
@Index("idx_job_ncrs_job_id", ["jobId"])
export class JobNcr {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "job_id", type: "int" })
  jobId!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "CASCADE" })
  @JoinColumn({ name: "job_id" })
  job!: SalesOrderItemJob;

  @Column({ name: "ncr_no", type: "varchar", length: 32, unique: true })
  ncrNo!: string;

  @Column({ name: "ncr_type", type: "varchar", length: 64, default: "Internal" })
  ncrType!: string;

  @Column({ name: "rma_sdr_no", type: "varchar", length: 255, nullable: true })
  rmaSdrNo!: string | null;

  @Column({ name: "raised_by", type: "varchar", length: 255, nullable: true })
  raisedBy!: string | null;

  @Column({ name: "raised_by_user_id", type: "int", nullable: true })
  raisedByUserId!: number | null;

  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "raised_by_user_id" })
  raisedByUser!: User | null;

  @Column({ name: "raised_date", type: "varchar", length: 32, nullable: true })
  raisedDate!: string | null;

  @Column({ name: "customer_ncr_no", type: "varchar", length: 128, nullable: true })
  customerNcrNo!: string | null;

  @Column({ name: "job_no", type: "varchar", length: 64, nullable: true })
  jobNo!: string | null;

  @Column({ name: "part_drg_no", type: "text", nullable: true })
  partDrgNo!: string | null;

  @Column({ name: "part_description", type: "text", nullable: true })
  partDescription!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  customer!: string | null;

  @Column({ name: "customer_po", type: "varchar", length: 128, nullable: true })
  customerPo!: string | null;

  @Column({ name: "customer_contact", type: "varchar", length: 255, nullable: true })
  customerContact!: string | null;

  @Column({ name: "quantity_affected", type: "varchar", length: 64, nullable: true })
  quantityAffected!: string | null;

  @Column({ name: "nc_class", type: "varchar", length: 128, nullable: true })
  ncClass!: string | null;

  @Column({ name: "quantity_in_batch", type: "varchar", length: 64, nullable: true })
  quantityInBatch!: string | null;

  @Column({ name: "detailed_description", type: "text", nullable: true })
  detailedDescription!: string | null;

  @Column({ name: "containment_actions", type: "text", nullable: true })
  containmentActions!: string | null;

  @Column({ name: "root_causes", type: "text", nullable: true })
  rootCauses!: string | null;

  @Column({ name: "corrective_actions", type: "text", nullable: true })
  correctiveActions!: string | null;

  @Column({ name: "verification_name", type: "varchar", length: 255, nullable: true })
  verificationName!: string | null;

  @Column({ name: "verification_date", type: "varchar", length: 32, nullable: true })
  verificationDate!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

export interface RoutingSequenceTemplateStep {
  operationName: string;
  operationSequence: number;
  workCenterId?: number | null;
  machineType?: string | null;
  machineWorkCategoryId?: number | null;
  setupTimeMinutes: number;
  runtimePerUnitMinutes: number;
  firstOffRequired?: boolean;
  firstOffDurationMinutes?: number;
  firstOffCost?: number;
  notes?: string | null;
  imageUrl?: string | null;
  isSubcontracted?: boolean;
  vendorId?: number | null;
  expectedLeadTimeDays?: number | null;
}

@Entity("routing_sequence_templates")
export class RoutingSequenceTemplate {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "varchar", length: 255 })
  name!: string;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ name: "routing_notes", type: "text", nullable: true })
  routingNotes!: string | null;

  @Column({ type: "json" })
  steps!: RoutingSequenceTemplateStep[];

  @Column({ name: "source_item_id", type: "int", nullable: true })
  sourceItemId!: number | null;

  @Column({ name: "created_by", type: "int", nullable: true })
  createdBy!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

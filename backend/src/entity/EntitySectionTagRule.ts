import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { WorkflowTag } from "./WorkflowTag";

export type WorkflowEntityType =
  | "customer"
  | "quotation"
  | "vendor"
  | "contract"
  | "sales_order"
  | "purchase_order"
  | "sales_invoice";

@Entity("entity_section_tag_rules")
@Unique(["entityType", "sectionKey", "requiredTagId"])
export class EntitySectionTagRule {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "entity_type", type: "varchar", length: 50 })
  entityType!: WorkflowEntityType;

  @Column({ name: "section_key", type: "varchar", length: 100 })
  sectionKey!: string;

  @Column({ name: "required_tag_id", type: "int" })
  requiredTagId!: number;

  @ManyToOne(() => WorkflowTag, { onDelete: "CASCADE" })
  @JoinColumn({ name: "required_tag_id" })
  requiredTag!: WorkflowTag;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

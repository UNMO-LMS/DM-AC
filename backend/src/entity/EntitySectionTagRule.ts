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

/** warn = anyone may edit, owners are told. strict = only tag members may edit. */
export type WorkflowEnforcementMode = "warn" | "strict";

export type WorkflowEntityType =
  | "customer"
  | "quotation"
  | "vendor"
  | "contract"
  | "sales_order"
  | "purchase_order"
  | "sales_invoice"
  | "rfq";

@Entity("entity_section_tag_rules")
@Unique("UQ_estr_target_tag", ["entityType", "sectionKey", "fieldKey", "requiredTagId"])
export class EntitySectionTagRule {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "entity_type", type: "varchar", length: 50 })
  entityType!: WorkflowEntityType;

  @Column({ name: "section_key", type: "varchar", length: 100 })
  sectionKey!: string;

  /** Empty string = the rule covers the whole section. */
  @Column({ name: "field_key", type: "varchar", length: 100, default: "" })
  fieldKey!: string;

  @Column({ name: "enforcement_mode", type: "varchar", length: 16, default: "warn" })
  enforcementMode!: WorkflowEnforcementMode;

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

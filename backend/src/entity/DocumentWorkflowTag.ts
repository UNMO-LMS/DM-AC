import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { WorkflowTag } from "./WorkflowTag";

export type DocumentTagEntityType =
  | "quotation"
  | "contract"
  | "sales_order"
  | "sales_invoice";

@Entity("document_workflow_tags")
@Index("IDX_dwt_entity", ["entityType", "entityId"])
@Index("IDX_dwt_entity_tag", ["entityType", "entityId", "tagId"], { unique: true })
export class DocumentWorkflowTag {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "entity_type", type: "varchar", length: 50 })
  entityType!: DocumentTagEntityType;

  @Column({ name: "entity_id", type: "int" })
  entityId!: number;

  @Column({ name: "tag_id", type: "int" })
  tagId!: number;

  @ManyToOne(() => WorkflowTag, { onDelete: "CASCADE" })
  @JoinColumn({ name: "tag_id" })
  tag!: WorkflowTag;

  @Column({ name: "created_by", type: "int", nullable: true })
  createdBy!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

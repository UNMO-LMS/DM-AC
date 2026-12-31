import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Unique,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

export type WorkflowEntityType =
  | "customer"
  | "quotation"
  | "vendor"
  | "contract"
  | "sales_order"
  | "purchase_order"
  | "sales_invoice"
  | "rfq";

/** Workflow order for gated sections — earlier sections must complete before later ones unlock. */
@Entity("entity_section_sequences")
@Unique(["entityType", "sectionKey"])
export class EntitySectionSequence {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "entity_type", type: "varchar", length: 50 })
  entityType!: WorkflowEntityType;

  @Column({ name: "section_key", type: "varchar", length: 100 })
  sectionKey!: string;

  @Column({ name: "sort_order", type: "int" })
  sortOrder!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

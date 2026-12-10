import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { WorkflowTagMembership } from "./WorkflowTagMembership";
import { Machine } from "./Machine";

export type WorkflowTagType = "machine" | "process" | "other";

@Entity("workflow_tags")
export class WorkflowTag {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "varchar", length: 100, unique: true })
  name!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  description!: string | null;

  @Column({
    name: "tag_type",
    type: "enum",
    enum: ["machine", "process", "other"],
    default: "other",
  })
  tagType!: WorkflowTagType;

  /** Linked machine or process resource when tagType is machine|process. */
  @Column({ name: "resource_id", type: "int", nullable: true })
  resourceId!: number | null;

  @ManyToOne(() => Machine, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "resource_id" })
  resource!: Machine | null;

  @OneToMany(() => WorkflowTagMembership, (m) => m.tag)
  memberships!: WorkflowTagMembership[];

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

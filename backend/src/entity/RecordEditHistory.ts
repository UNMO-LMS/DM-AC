import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from "typeorm";

@Entity("record_edit_history")
export class RecordEditHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "record_type", length: 50 })
  recordType!: string;

  @Column({ name: "record_id", type: "int" })
  recordId!: number;

  @Column({ name: "action", length: 40 })
  action!: string;

  @Column({ name: "updated_by", length: 255, nullable: true })
  updatedBy!: string | null;

  @Column({ name: "updated_by_user_id", type: "int", nullable: true })
  updatedByUserId!: number | null;

  @Column({ name: "section_key", length: 100, nullable: true })
  sectionKey!: string | null;

  @Column({ name: "field_key", type: "varchar", length: 100, nullable: true })
  fieldKey!: string | null;

  @Column({ name: "required_tag_id", type: "int", nullable: true })
  requiredTagId!: number | null;

  @Column({ name: "was_tag_violation", type: "boolean", default: false })
  wasTagViolation!: boolean;

  @Column({ name: "summary", length: 500, nullable: true })
  summary!: string | null;

  @CreateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

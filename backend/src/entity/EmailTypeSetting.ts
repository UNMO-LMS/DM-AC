import { Entity, PrimaryColumn, Column, UpdateDateColumn } from "typeorm";

@Entity("email_type_settings")
export class EmailTypeSetting {
  @PrimaryColumn({ name: "type_key", type: "varchar", length: 64 })
  typeKey!: string;

  @Column({ type: "tinyint", width: 1, default: 1 })
  enabled!: boolean;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "updated_by_user_id", type: "int", nullable: true })
  updatedByUserId!: number | null;
}

import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from "typeorm";

@Entity("user_profile_history")
export class UserProfileHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ name: "field_name", type: "varchar", length: 100 })
  fieldName!: string;

  @Column({ name: "old_value", type: "text", nullable: true })
  oldValue!: string | null;

  @Column({ name: "new_value", type: "text", nullable: true })
  newValue!: string | null;

  @Column({ name: "changed_by_user_id", type: "int", nullable: true })
  changedByUserId!: number | null;

  @Column({ name: "changed_by_name", type: "varchar", length: 150, nullable: true })
  changedByName!: string | null;

  @CreateDateColumn({ name: "changed_at", type: "datetime" })
  changedAt!: Date;
}

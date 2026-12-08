import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from "typeorm";

@Entity("user_profile_change_requests")
export class UserProfileChangeRequest {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ name: "manager_id", type: "int", nullable: true })
  managerId!: number | null;

  @Column({ name: "status", type: "varchar", length: 20, default: "pending" })
  status!: "pending" | "approved" | "rejected";

  @Column({ name: "proposed_changes", type: "text" })
  proposedChanges!: string; // JSON string of proposed profile fields

  @Column({ name: "rejection_reason", type: "text", nullable: true })
  rejectionReason!: string | null;

  @Column({ name: "reviewed_by_user_id", type: "int", nullable: true })
  reviewedByUserId!: number | null;

  @Column({ name: "reviewed_by_name", type: "varchar", length: 150, nullable: true })
  reviewedByName!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

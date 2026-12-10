import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { User } from "./User";

@Entity("estimation_sessions")
@Index("IDX_estimation_sessions_user", ["userId"])
export class EstimationSession {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ name: "file_name", type: "varchar", length: 255, nullable: true })
  fileName!: string | null;

  @Column({ name: "file_path", type: "varchar", length: 512, nullable: true })
  filePath!: string | null;

  @Column({ name: "file_mime", type: "varchar", length: 100, nullable: true })
  fileMime!: string | null;

  @Column({ name: "file_size", type: "int", nullable: true })
  fileSize!: number | null;

  @Column({ name: "item_name", type: "varchar", length: 255, nullable: true })
  itemName!: string | null;

  @Column({ name: "specification", type: "text", nullable: true })
  specification!: string | null;

  @Column({ type: "int", default: 1 })
  quantity!: number;

  @Column({ type: "varchar", length: 120, nullable: true })
  material!: string | null;

  @Column({ type: "varchar", length: 120, nullable: true })
  grade!: string | null;

  @Column({ type: "json", nullable: true })
  extraction!: Record<string, unknown> | null;

  @Column({ name: "extraction_confirmed", type: "boolean", default: false })
  extractionConfirmed!: boolean;

  @Column({ name: "confirmed_fields", type: "json", nullable: true })
  confirmedFields!: Record<string, unknown> | null;

  @Column({ name: "proposed_bom", type: "json", nullable: true })
  proposedBom!: unknown[] | null;

  @Column({ name: "proposed_routing", type: "json", nullable: true })
  proposedRouting!: unknown[] | null;

  @Column({ name: "cost_result", type: "json", nullable: true })
  costResult!: Record<string, unknown> | null;

  @Column({ name: "chat_messages", type: "json", nullable: true })
  chatMessages!: Array<{ role: string; content: string; at?: string }> | null;

  @Column({ type: "varchar", length: 40, default: "draft" })
  status!: string;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 6 })
  updatedAt!: Date;
}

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

@Entity("ai_chat_sessions")
@Index("IDX_ai_chat_sessions_user_updated", ["userId", "updatedAt"])
export class AiChatSession {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ type: "varchar", length: 120, nullable: true })
  title!: string | null;

  /** Session topic + optional list pagination (JSON). See AiSessionTopicContext. */
  @Column({ name: "last_list_context", type: "json", nullable: true })
  lastListContext!: import("../services/aiListPagination").AiSessionTopicContext | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 6 })
  updatedAt!: Date;
}

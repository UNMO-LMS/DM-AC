import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { User } from "./User";

export type AiContextType =
  | "greeting"
  | "quick"
  | "job"
  | "machine"
  | "quotation"
  | "sales_order"
  | "invoice"
  | "delivery"
  | "purchase_order"
  | "customer"
  | "vendor"
  | "general";

@Entity("ai_chat_history")
@Index("IDX_ai_chat_history_user_created", ["userId", "createdAt"])
export class AiChatHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ name: "session_id", type: "varchar", length: 36, nullable: true })
  sessionId!: string | null;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ type: "text" })
  message!: string;

  @Column({ type: "text", nullable: true })
  response!: string | null;

  @Column({
    name: "context_type",
    type: "enum",
    enum: [
      "greeting",
      "quick",
      "job",
      "machine",
      "quotation",
      "sales_order",
      "invoice",
      "delivery",
      "purchase_order",
      "customer",
      "vendor",
      "general",
    ],
    default: "general",
  })
  contextType!: AiContextType;

  @Column({ name: "tokens_used", type: "int", nullable: true })
  tokensUsed!: number | null;

  @Column({ name: "feedback", type: "varchar", length: 20, nullable: true })
  feedback!: "thumbs_up" | "thumbs_down" | null;

  @Column({ name: "confidence_score", type: "decimal", precision: 4, scale: 2, nullable: true })
  confidenceScore!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;
}

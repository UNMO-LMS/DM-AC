import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { SupportConversation } from "./SupportConversation";

@Entity({ name: "support_messages" })
export class SupportMessage {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => SupportConversation, (conversation) => conversation.messages, {
    onDelete: "CASCADE",
  })
  conversation!: SupportConversation;

  @Column({ type: "int" })
  conversationId!: number;

  @Column({ type: "varchar", length: 32 })
  senderType!: "user" | "support" | "system";

  @Column({ type: "text" })
  body!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  emailMessageId!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}

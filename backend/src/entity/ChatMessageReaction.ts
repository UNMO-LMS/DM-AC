import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity({ name: "chat_message_reactions" })
export class ChatMessageReaction {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "message_id", type: "int" })
  messageId!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ type: "varchar", length: 20 })
  emoji!: string;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

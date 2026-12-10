import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity({ name: "chat_messages" })
export class ChatMessage {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "room_id", type: "int" })
  roomId!: number;

  @Column({ name: "sender_id", type: "int" })
  senderId!: number;

  @Column({ type: "text" })
  body!: string;

  /** User IDs mentioned in this message (e.g. [1, 2]) */
  @Column({ name: "mention_user_ids", type: "json", nullable: true })
  mentionUserIds!: number[] | null;

  @Column({ name: "reply_to_message_id", type: "int", nullable: true })
  replyToMessageId!: number | null;

  @Column({ name: "attachment_url", type: "varchar", length: 512, nullable: true })
  attachmentUrl!: string | null;

  @Column({ name: "attachment_file_name", type: "varchar", length: 255, nullable: true })
  attachmentFileName!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

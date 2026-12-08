import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

export type EmailRecipientRole = "to" | "cc";

@Entity("email_type_recipients")
@Index(["typeKey", "email", "recipientRole"], { unique: true })
export class EmailTypeRecipient {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "type_key", type: "varchar", length: 64 })
  typeKey!: string;

  @Column({ type: "varchar", length: 255 })
  email!: string;

  @Column({ name: "recipient_role", type: "enum", enum: ["to", "cc"], default: "to" })
  recipientRole!: EmailRecipientRole;

  @Column({ type: "tinyint", width: 1, default: 1 })
  enabled!: boolean;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @Column({ name: "created_by_user_id", type: "int", nullable: true })
  createdByUserId!: number | null;
}

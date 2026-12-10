import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { SupportMessage } from "./SupportMessage";

@Entity({ name: "support_conversations" })
export class SupportConversation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "int", nullable: true })
  userId!: number | null;

  @Column({ type: "varchar", length: 64, nullable: true, unique: true })
  guestToken!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  guestName!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  guestEmail!: string | null;

  @Column({ type: "varchar", length: 32, default: "open" })
  status!: string;

  @OneToMany(() => SupportMessage, (message) => message.conversation)
  messages!: SupportMessage[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

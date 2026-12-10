import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("email_unsubscribes")
@Index(["email", "topic"], { unique: true })
export class EmailUnsubscribe {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "varchar", length: 255 })
  email!: string;

  @Column({ type: "varchar", length: 100, default: "weekly_attendance_email" })
  topic!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  token!: string | null;

  @CreateDateColumn({ name: "unsubscribed_at" })
  unsubscribedAt!: Date;
}

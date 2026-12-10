import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { User } from "./User";

@Entity("clock_records")
@Unique(["userId", "date"])
export class ClockRecord {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ type: "date" })
  date!: string;

  @Column({ name: "clock_in_at", type: "datetime", nullable: true })
  clockInAt!: Date | null;

  @Column({ name: "clock_out_at", type: "datetime", nullable: true })
  clockOutAt!: Date | null;

  @Column({ name: "total_minutes", type: "int", nullable: true })
  totalMinutes!: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}

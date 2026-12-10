import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { User } from "./User";

/**
 * One row per clock-in/clock-out session. Multiple sessions per user per day are allowed.
 * Daily total = sum of (clock_out_at - clock_in_at) for all completed sessions that day.
 */
@Entity("clock_sessions")
export class ClockSession {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ name: "clock_in_at", type: "datetime" })
  clockInAt!: Date;

  @Column({ name: "clock_out_at", type: "datetime", nullable: true })
  clockOutAt!: Date | null;

  @Column({ name: "clock_in_location", type: "varchar", length: 500, nullable: true })
  clockInLocation!: string | null;

  @Column({ name: "clock_in_photo_url", type: "varchar", length: 255, nullable: true })
  clockInPhotoUrl!: string | null;

  @Column({ name: "clock_out_location", type: "varchar", length: 500, nullable: true })
  clockOutLocation!: string | null;

  @Column({ name: "clock_out_photo_url", type: "varchar", length: 255, nullable: true })
  clockOutPhotoUrl!: string | null;

  /** attendance = normal shift session; machine_check = one-off machine check (no clock-out step). */
  @Column({ name: "entry_type", type: "varchar", length: 32, default: "attendance" })
  entryType!: "attendance" | "machine_check";

  /**
   * Break minutes deducted on this session (set only for the first clock-out of the UK day).
   * Null = no break applied to this session.
   */
  @Column({ name: "break_minutes_applied", type: "int", nullable: true })
  breakMinutesApplied!: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}

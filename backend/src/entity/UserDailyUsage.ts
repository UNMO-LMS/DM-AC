import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Unique,
} from "typeorm";

/**
 * Precomputed daily usage rollup per employee.
 * Safe to recompute from UserSessionLog if aggregation logic changes.
 */
@Entity("user_daily_usage")
@Unique(["userId", "usageDate"])
export class UserDailyUsage {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "int" })
  userId!: number;

  /** Calendar date (YYYY-MM-DD) in Europe/London. */
  @Column({ type: "date" })
  usageDate!: string;

  @Column({ type: "int", default: 0 })
  totalActiveMinutes!: number;

  @Column({ type: "int", default: 0 })
  loginCount!: number;

  @Column({ type: "datetime", nullable: true })
  firstLoginAt!: Date | null;

  @Column({ type: "datetime", nullable: true })
  lastActivityAt!: Date | null;
}

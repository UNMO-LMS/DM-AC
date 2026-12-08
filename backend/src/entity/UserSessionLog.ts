import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

/**
 * Append-only audit trail of login / logout / heartbeat sessions.
 * Never update historical fields other than logoutAt / lastHeartbeatAt on the open row.
 * Never delete except via the retention cleanup job.
 */
@Entity("user_session_logs")
@Index(["userId", "loginAt"])
@Index(["userId", "logoutAt"])
export class UserSessionLog {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "int" })
  userId!: number;

  @Column({ type: "datetime" })
  loginAt!: Date;

  @Column({ type: "datetime", nullable: true })
  logoutAt!: Date | null;

  @Column({ type: "datetime", nullable: true })
  lastHeartbeatAt!: Date | null;

  @Column({ type: "varchar", length: 64, nullable: true })
  ipAddress!: string | null;

  @Column({ type: "varchar", length: 512, nullable: true })
  userAgent!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}

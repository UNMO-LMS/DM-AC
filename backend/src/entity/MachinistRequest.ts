import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { User } from "./User";

@Entity("machinist_requests")
export class MachinistRequest {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ type: "varchar", length: 20, default: "pending" })
  status!: "pending" | "approved" | "rejected";

  @Column({ name: "requested_machine_ids", type: "json", nullable: true })
  requestedMachineIds!: number[] | null;

  @Column({ name: "pin_hash", type: "varchar", length: 255, nullable: true })
  pinHash!: string | null;

  @CreateDateColumn({ name: "requested_at" })
  requestedAt!: Date;

  @Column({ name: "approved_at", type: "datetime", nullable: true })
  approvedAt!: Date | null;

  @Column({ name: "approved_by_id", type: "int", nullable: true })
  approvedById!: number | null;

  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "approved_by_id" })
  approvedBy!: User | null;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { Machine } from "./Machine";

@Entity("machine_maintenance")
export class MachineMaintenance {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Machine, (machine) => machine.maintenanceRecords, { onDelete: "CASCADE" })
  @JoinColumn({ name: "machine_id" })
  machine!: Machine;

  @Column({
    name: "maintenance_type",
    type: "enum",
    enum: ["scheduled", "breakdown", "preventive", "upgrade"],
  })
  maintenanceType!: string;

  @Column({ name: "start_datetime", type: "datetime" })
  startDatetime!: Date;

  @Column({ name: "end_datetime", type: "datetime" })
  endDatetime!: Date;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  /** scheduled | in_progress | completed | cancelled */
  @Column({ type: "varchar", length: 32, default: "scheduled" })
  status!: string;

  @Column({ name: "completed_at", type: "datetime", nullable: true })
  completedAt!: Date | null;

  @Column({ name: "created_by", type: "int", nullable: true })
  createdBy!: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}


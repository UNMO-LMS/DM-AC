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

@Entity("machine_shifts")
export class MachineShift {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Machine, (machine) => machine.shifts, { onDelete: "CASCADE" })
  @JoinColumn({ name: "machine_id" })
  machine!: Machine;

  @Column({ name: "shift_name" })
  shiftName!: string;

  @Column({
    name: "day_of_week",
    type: "enum",
    enum: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
  })
  dayOfWeek!: string;

  @Column({ name: "start_time", type: "time" })
  startTime!: string;

  @Column({ name: "end_time", type: "time" })
  endTime!: string;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}


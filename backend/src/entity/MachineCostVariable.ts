import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { Machine } from "./Machine";

@Entity("machine_cost_variables")
export class MachineCostVariable {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "machine_id", type: "int" })
  machineId!: number;

  @ManyToOne(() => Machine, { onDelete: "CASCADE" })
  @JoinColumn({ name: "machine_id" })
  machine!: Machine;

  @Column({ name: "variable_name", type: "varchar", length: 100 })
  variableName!: string;

  @Column({ name: "price", type: "decimal", precision: 12, scale: 2, default: 0 })
  price!: number;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("operation_templates")
export class OperationTemplate {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "operation_name", type: "varchar", length: 255 })
  operationName!: string;

  @Column({ name: "machine_type", type: "varchar", length: 100, nullable: true })
  machineType!: string | null;

  @Column({ name: "default_setup_time_minutes", type: "int", default: 0 })
  defaultSetupTimeMinutes!: number;

  @Column({ name: "default_runtime_per_unit_minutes", type: "decimal", precision: 10, scale: 2, default: 0 })
  defaultRuntimePerUnitMinutes!: number;

  @Column({ name: "created_by", type: "int", nullable: true })
  createdBy!: number | null;

  @Column({ name: "is_system_default", type: "boolean", default: false })
  isSystemDefault!: boolean;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}


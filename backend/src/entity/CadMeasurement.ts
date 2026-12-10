import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { ItemCadModel } from "./ItemCadModel";

@Entity("cad_measurements")
export class CadMeasurement {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "cad_model_id", type: "int" })
  cadModelId!: number;

  @ManyToOne(() => ItemCadModel, { onDelete: "CASCADE" })
  @JoinColumn({ name: "cad_model_id" })
  cadModel!: ItemCadModel;

  @Column({ type: "enum", enum: ["point_to_point"], default: "point_to_point" })
  mode!: "point_to_point";

  @Column({ type: "simple-json" })
  point1!: { x: number; y: number; z: number };

  @Column({ type: "simple-json" })
  point2!: { x: number; y: number; z: number };

  @Column({ name: "distance_mm", type: "decimal", precision: 12, scale: 4 })
  distanceMm!: number;

  @CreateDateColumn({ name: "measured_at" })
  measuredAt!: Date;

  @Column({ name: "measured_by", type: "int", nullable: true })
  measuredBy!: number | null;
}

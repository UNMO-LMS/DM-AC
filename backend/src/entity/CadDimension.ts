import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { ItemCadModel } from "./ItemCadModel";

export type CadDimensionType =
  | "hole"
  | "edge"
  | "radius"
  | "face"
  | "thickness"
  | "bounding"
  | "material"
  | "volume"
  | "area"
  | "annotation";

export type CadDimensionSource = "step_entity" | "geometry" | "manual";

@Entity("cad_dimensions")
export class CadDimension {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "cad_model_id", type: "int" })
  cadModelId!: number;

  @ManyToOne(() => ItemCadModel, { onDelete: "CASCADE" })
  @JoinColumn({ name: "cad_model_id" })
  cadModel!: ItemCadModel;

  @Column({ type: "varchar", length: 32 })
  type!: CadDimensionType;

  @Column({ type: "decimal", precision: 14, scale: 4 })
  value!: number;

  @Column({ type: "varchar", length: 16, default: "mm" })
  unit!: string;

  @Column({ type: "int", default: 1 })
  count!: number;

  @Column({ type: "varchar", length: 128, nullable: true })
  location!: string | null;

  @Column({ type: "varchar", length: 64, nullable: true })
  tolerance!: string | null;

  @Column({ name: "feature_name", type: "varchar", length: 255, nullable: true })
  featureName!: string | null;

  @Column({ type: "varchar", length: 24, default: "geometry" })
  source!: CadDimensionSource;

  @Column({ type: "json", nullable: true })
  meta!: Record<string, unknown> | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { Item } from "./Item";
import { CadMeasurement } from "./CadMeasurement";
import { CadDimension } from "./CadDimension";

@Entity("item_cad_models")
export class ItemCadModel {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "file_name", type: "varchar", length: 255 })
  fileName!: string;

  @Column({ name: "step_path", type: "varchar", length: 512 })
  stepPath!: string;

  @Column({ type: "varchar", length: 100, nullable: true })
  revision!: string | null;

  @Column({ name: "file_size", type: "bigint", default: 0 })
  fileSize!: number;

  @Column({ name: "thumbnail_path", type: "varchar", length: 512, nullable: true })
  thumbnailPath!: string | null;

  @CreateDateColumn({ name: "uploaded_at" })
  uploadedAt!: Date;

  @Column({ name: "uploaded_by", type: "int", nullable: true })
  uploadedBy!: number | null;

  @OneToMany(() => CadMeasurement, (m) => m.cadModel)
  measurements!: CadMeasurement[];

  @OneToMany(() => CadDimension, (d) => d.cadModel)
  dimensions!: CadDimension[];
}

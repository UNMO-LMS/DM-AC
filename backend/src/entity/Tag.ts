import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity("tags")
export class Tag {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "varchar", length: 100, unique: true })
  label!: string;

  @Column({ type: "varchar", length: 20, default: "#A00000" })
  color!: string;
}

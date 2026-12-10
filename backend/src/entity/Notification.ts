import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "notifications" })
export class Notification {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "int" })
  userId!: number;

  @Column({ type: "varchar", length: 255 })
  message!: string;

  @Column({ type: "varchar", length: 50, nullable: true })
  type!: string | null;

  @Column({ type: "varchar", length: 20, nullable: true })
  icon!: string | null;

  @Column({ type: "json", nullable: true })
  meta!: Record<string, any> | null;

  @Column({ type: "tinyint", width: 1, default: 0 })
  isRead!: number;

  @CreateDateColumn({ type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "datetime" })
  updatedAt!: Date;
}



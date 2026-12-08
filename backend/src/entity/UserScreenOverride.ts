import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

/** Per-user override for a screen — wins over ScreenAccessRule. */
@Entity("user_screen_overrides")
@Index(["userId", "screenKey"], { unique: true })
export class UserScreenOverride {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ name: "screen_key", type: "varchar", length: 100 })
  screenKey!: string;

  @Column({ type: "varchar", length: 20 })
  access!: "granted" | "denied";

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("user_signature_templates")
@Index("IDX_USER_SIG_TEMPLATES_USER", ["userId"])
export class UserSignatureTemplate {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ type: "varchar", length: 128 })
  label!: string;

  @Column({ type: "varchar", length: 16 })
  kind!: "drawn" | "typed";

  /** Drawn: PNG data URI. Typed: plain name (font applied at render). */
  @Column({ type: "longtext" })
  payload!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  JoinColumn,
} from "typeorm";
import { Quotation } from "./Quotation";

@Entity("quotation_comments")
export class QuotationComment {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Quotation, (quotation) => quotation.comments, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "quotation_id" })
  quotation!: Quotation;

  @Column({ type: "text" })
  comment!: string;

  @Column({ length: 100 })
  created_by!: string;

  @Column({ type: "text", nullable: true })
  attachment_path!: string | null;

  @CreateDateColumn()
  created_at!: Date;
}

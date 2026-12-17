import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
} from "typeorm";
import { Contract } from "./Contract";
import { User } from "./User";

@Entity("contract_comments")
export class ContractComment {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "text" })
  commentText!: string;

  @Column({ type: "varchar", length: 500, nullable: true })
  attachmentPath?: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  attachmentName?: string | null;

  @ManyToOne(() => Contract, { onDelete: "CASCADE" })
  contract!: Contract;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  @ManyToOne(() => ContractComment, (comment) => comment.replies, {
    onDelete: "CASCADE",
    nullable: true,
  })
  parentComment?: ContractComment;

  @OneToMany(() => ContractComment, (comment) => comment.parentComment)
  replies?: ContractComment[];

  @CreateDateColumn()
  createdAt!: Date;
}
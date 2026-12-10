import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
} from "typeorm";
import { Customer } from "./Customer";
import { User } from "./User";

@Entity("customer_comments")
export class CustomerComment {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "text" })
  commentText!: string;

  @Column({ type: "varchar", length: 500, nullable: true })
  attachmentPath?: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  attachmentName?: string | null;

  @ManyToOne(() => Customer, (customer) => customer.comments, {
    onDelete: "CASCADE",
  })
  customer!: Customer;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  @ManyToOne(() => CustomerComment, (comment) => comment.replies, {
    onDelete: "CASCADE",
    nullable: true,
  })
  parentComment?: CustomerComment;

  @OneToMany(() => CustomerComment, (comment) => comment.parentComment)
  replies?: CustomerComment[];

  @CreateDateColumn()
  createdAt!: Date;
}

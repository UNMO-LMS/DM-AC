import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
} from "typeorm";
import { Vendor } from "./Vendor";
import { User } from "./User";

@Entity("vendor_comments")
export class VendorComment {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "text" })
  commentText!: string;

  @Column({ type: "varchar", length: 500, nullable: true })
  attachmentPath?: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  attachmentName?: string | null;

  @ManyToOne(() => Vendor, (vendor) => vendor.comments, {
    onDelete: "CASCADE",
  })
  vendor!: Vendor;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  @ManyToOne(() => VendorComment, (comment) => comment.replies, {
    onDelete: "CASCADE",
    nullable: true,
  })
  parentComment?: VendorComment;

  @OneToMany(() => VendorComment, (comment) => comment.parentComment)
  replies?: VendorComment[];

  @CreateDateColumn()
  createdAt!: Date;
}

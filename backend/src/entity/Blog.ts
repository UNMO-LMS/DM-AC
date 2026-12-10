import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("blogs")
export class Blog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 255 })
  title!: string;

  @Column({ type: "longtext" })
  content!: string;

  @Column({ type: "text", nullable: true })
  excerpt!: string;

  @Column({ unique: true, length: 255 })
  slug!: string;

  @Column({ type: "longtext", nullable: true })
  featuredImage!: string; // Base64 or URL

  @Column({ type: "json", nullable: true })
  images!: string[]; // Gallery images

  @Column({ length: 255, nullable: true })
  category!: string;

  @Column({ type: "json", nullable: true })
  tags!: string[];

  @Column({ length: 255, nullable: true })
  metaTitle!: string;

  @Column({ type: "text", nullable: true })
  metaDescription!: string;

  @Column({ default: false })
  isPublished!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "quickbooks_connections" })
export class QuickBooksConnection {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "realm_id", length: 50, unique: true })
  realmId!: string;

  @Column({ name: "refresh_token", type: "text" })
  refreshToken!: string;

  @Column({ name: "company_name", length: 255, nullable: true })
  companyName!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

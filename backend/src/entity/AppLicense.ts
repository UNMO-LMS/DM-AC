import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

export type LicenseBrandKey = "ampracore" | "strategic";

@Entity({ name: "app_licenses" })
export class AppLicense {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 64 })
  licenseKey!: string;

  @Column({ type: "varchar", length: 120 })
  companyName!: string;

  @Column({ type: "varchar", length: 40 })
  companySlug!: string;

  @Column({ type: "varchar", length: 40 })
  brandKey!: LicenseBrandKey;

  @Column({ type: "varchar", length: 255 })
  apiBaseUrl!: string;

  @Column({ type: "tinyint", width: 1, default: 1 })
  isActive!: number;

  @Column({ type: "datetime", nullable: true })
  activatedAt!: Date | null;

  @Column({ type: "datetime", nullable: true })
  lastValidatedAt!: Date | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  notes!: string | null;

  @CreateDateColumn({ type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "datetime" })
  updatedAt!: Date;
}

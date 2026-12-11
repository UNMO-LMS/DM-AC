import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from "typeorm";
import { VendorComment } from "./VendorComment";

@Entity("vendors")
export class Vendor {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 64, unique: true })
  vendorCode!: string;

  @Column({ length: 150 })
  vendorName!: string;

  @Column({ length: 150, nullable: true })
  pointOfContact!: string | null;

  @Column({ name: "points_of_contact", type: "text", nullable: true })
  pointsOfContact!: string | null;

  @Column({ name: "saved_addresses", type: "text", nullable: true })
  savedAddresses!: string | null;

  @Column({ name: "phone_numbers", type: "text", nullable: true })
  phoneNumbers!: string | null;

  @Column({ length: 255 })
  phoneNo!: string;

  @Column({ length: 150, nullable: true })
  emailAddress!: string | null;

  @Column({ length: 100, nullable: true })
  shippingMethod!: string | null;

  @Column({ type: "text", nullable: true })
  address!: string | null;

  @Column({ type: "text", nullable: true })
  shippingAddress!: string | null;

  @Column({ type: "text", nullable: true })
  billingAddress!: string | null;

  @Column({ length: 100, nullable: true })
  paymentTerms!: string | null;

  @Column({ length: 50, nullable: true })
  status!: string | null;

  @Column({ type: "text", nullable: true })
  speciality!: string | null;

  @Column({ type: "text", nullable: true })
  attachments!: string | null;

  @Column({ name: "lead_time_days", type: "int", nullable: true })
  lead_time_days!: number | null;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true, default: null })
  creditLimit!: number | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "text", nullable: true })
  profilePicture!: string | null;

  @Column({ type: "text", nullable: true })
  tags!: string | null;

  @OneToMany(() => VendorComment, (comment) => comment.vendor)
  comments!: VendorComment[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}


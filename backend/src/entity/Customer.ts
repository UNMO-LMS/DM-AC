import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany
} from "typeorm";
import { CustomerComment } from "./CustomerComment";

@Entity("customers")
export class Customer {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 64, unique: true })
  customerCode!: string;

  @Column({ name: "free_issue_tag", length: 32, nullable: true })
  freeIssueTag!: string | null;

  @Column({ length: 150, unique: true })
  customerName!: string;

  @Column({ length: 255 })
  phoneNo!: string;

  @Column({ length: 150, nullable: true })
  emailAddress!: string;

  @Column({ length: 100, nullable: true })
  shippingMethod!: string;

  @Column({ type: "text", nullable: true })
  address!: string;

  @Column({ type: "text", nullable: true })
  billingAddress!: string;

  @Column({ type: "text", nullable: true })
  shippingAddress!: string;

  @Column({ length: 100, nullable: true })
  paymentTerms!: string;

  @Column({ type: "text", nullable: true })
  notes!: string;

  @Column({ name: "points_of_contact", type: "text", nullable: true })
  pointsOfContact!: string | null;

  @Column({ name: "saved_addresses", type: "text", nullable: true })
  savedAddresses!: string | null;

  @Column({ name: "phone_numbers", type: "text", nullable: true })
  phoneNumbers!: string | null;

  @Column({ type: "text", nullable: true })
  attachments!: string | null;

  @Column({ type: "text", nullable: true })
  profilePicture!: string | null;

  @Column({ length: 50, nullable: true, default: "Active" })
  status!: string;

  @Column({ length: 150, nullable: true })
  industry!: string;

  @Column({ length: 150, nullable: true })
  company!: string;

  @Column({ length: 10, nullable: true })
  currencyCode!: string;

  @Column({ length: 50, nullable: true })
  customerTier!: string;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true, default: null })
  creditLimit!: number | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;


  @OneToMany(() => CustomerComment, (comment) => comment.customer)
  comments!: CustomerComment[];
  salesOrders: any;
}

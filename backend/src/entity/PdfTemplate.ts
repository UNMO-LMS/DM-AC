import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from "typeorm";

export type PdfDocumentType =
  | "sales_order"
  | "purchase_order"
  | "quotation"
  | "invoice"
  | "job_traveler"
  | "despatch_note";

export interface PdfHeaderConfig {
  showLogo?: boolean;
  website?: string;
  companyAddress?: string;
  phone?: string;
  showBankDetails?: boolean;
  showLegalDetails?: boolean;
}

export interface PdfTableColumn {
  key: string;
  label: string;
  visible: boolean;
  width?: string;
  align?: "left" | "center" | "right";
}

export interface PdfTotalsConfig {
  subtotalLabel?: string;
  discountLabel?: string;
  taxLabel?: string;
  shippingLabel?: string;
  grandTotalLabel?: string;
}

@Entity("pdf_templates")
@Unique(["pdfType"])
export class PdfTemplate {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "varchar", length: 64 })
  pdfType!: PdfDocumentType;

  @Column({ type: "varchar", length: 128 })
  name!: string;

  @Column({ type: "varchar", length: 128, default: "" })
  title!: string;

  @Column({ type: "varchar", length: 255, default: "" })
  subtitle!: string;

  @Column({ type: "varchar", length: 64, default: "" })
  docCode!: string;

  @Column({ type: "varchar", length: 32, default: "#BF0B1B" })
  primaryColor!: string;

  @Column({ type: "varchar", length: 32, default: "#F3D0D3" })
  secondaryColor!: string;

  @Column({ type: "varchar", length: 64, default: '"Inter", Arial, sans-serif' })
  fontFamily!: string;

  @Column({ type: "varchar", length: 32, default: "11px" })
  fontSize!: string;

  @Column({ type: "json", nullable: true })
  headerConfig!: PdfHeaderConfig | null;

  @Column({ type: "json", nullable: true })
  infoFieldsConfig!: Record<string, any> | null;

  @Column({ type: "json", nullable: true })
  tableColumnsConfig!: PdfTableColumn[] | null;

  @Column({ type: "json", nullable: true })
  totalsConfig!: PdfTotalsConfig | null;

  @Column({ type: "text", nullable: true })
  termsAndConditions!: string | null;

  @Column({ type: "text", nullable: true })
  footerNotes!: string | null;

  @Column({ type: "text", nullable: true })
  customCss!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

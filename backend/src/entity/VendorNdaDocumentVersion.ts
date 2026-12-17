import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("vendor_nda_document_versions")
export class VendorNdaDocumentVersion {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "int" })
  version!: number;

  @Column({ type: "varchar", length: 255, default: "Vendor NDA" })
  title!: string;

  @Column({ name: "body_html", type: "mediumtext" })
  bodyHtml!: string;

  @Column({ name: "form_schema_json", type: "json" })
  formSchemaJson!: Record<string, unknown>;

  @Column({ name: "effective_at", type: "datetime", nullable: true })
  effectiveAt!: Date | null;

  @Column({ name: "is_active", type: "tinyint", width: 1, default: 1 })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
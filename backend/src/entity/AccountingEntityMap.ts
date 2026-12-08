import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

export type AccountingProvider = "quickbooks" | "xero";
export type AccountingEntityType = "item" | "vendor" | "customer";
export type AccountingMappedBy = "auto" | "manual";

@Entity({ name: "accounting_entity_map" })
@Index("uq_map", ["provider", "entityType", "mrpId"], { unique: true })
export class AccountingEntityMap {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: "enum", enum: ["quickbooks", "xero"] })
  provider!: AccountingProvider;

  @Column({ name: "entity_type", type: "enum", enum: ["item", "vendor", "customer"] })
  entityType!: AccountingEntityType;

  @Column({ name: "mrp_id", type: "int" })
  mrpId!: number;

  @Column({ name: "mrp_code", type: "varchar", length: 100, nullable: true })
  mrpCode!: string | null;

  @Column({ name: "mrp_name", type: "varchar", length: 255, nullable: true })
  mrpName!: string | null;

  @Column({ name: "external_id", type: "varchar", length: 255 })
  externalId!: string;

  @Column({ name: "external_name", type: "varchar", length: 255, nullable: true })
  externalName!: string | null;

  @Column({ name: "mapped_by", type: "enum", enum: ["auto", "manual"], default: "manual" })
  mappedBy!: AccountingMappedBy;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

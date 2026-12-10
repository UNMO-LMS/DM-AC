import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("sales_order_item_edit_history")
export class SalesOrderItemEditHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index("idx_so_item_hist_so")
  @Column({ name: "sales_order_id", type: "int" })
  salesOrderId!: number;

  /** Groups field changes from one save into a single restoreable version entry. */
  @Index("idx_so_item_hist_version")
  @Column({ name: "version_group_id", type: "varchar", length: 36 })
  versionGroupId!: string;

  @Column({ name: "sales_order_item_id", type: "int", nullable: true })
  salesOrderItemId!: number | null;

  @Column({ name: "item_title", type: "varchar", length: 255, nullable: true })
  itemTitle!: string | null;

  /** add | update | remove | restore */
  @Column({ name: "change_type", type: "varchar", length: 20 })
  changeType!: string;

  @Column({ name: "field_name", type: "varchar", length: 64, nullable: true })
  fieldName!: string | null;

  @Column({ name: "old_value", type: "text", nullable: true })
  oldValue!: string | null;

  @Column({ name: "new_value", type: "text", nullable: true })
  newValue!: string | null;

  @Column({ name: "updated_by", type: "varchar", length: 255, nullable: true })
  updatedBy!: string | null;

  @Column({ name: "updated_by_user_id", type: "int", nullable: true })
  updatedByUserId!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

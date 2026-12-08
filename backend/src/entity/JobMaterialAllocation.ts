import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { GoodsReceiptItem } from "./GoodsReceiptItem";
import { Item } from "./Item";

@Entity({ name: "job_material_allocations" })
export class JobMaterialAllocation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "job_id", type: "int" })
  jobId!: number;

  @ManyToOne("SalesOrderItemJob", "allocations")
  @JoinColumn({ name: "job_id" })
  job!: any;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item)
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "grn_item_id", type: "int", nullable: true })
  grnItemId!: number | null;

  @Column({ name: "finished_goods_lot_id", type: "int", nullable: true })
  finishedGoodsLotId!: number | null;

  @ManyToOne(() => GoodsReceiptItem, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "grn_item_id" })
  grnItem!: GoodsReceiptItem | null;

  @Column({ name: "quantity_allocated", type: "decimal", precision: 10, scale: 2 })
  quantityAllocated!: number;

  @Column({ name: "original_quantity_allocated", type: "decimal", precision: 10, scale: 2, default: 0 })
  originalQuantityAllocated!: number;

  @Column({ name: "quantity_reused", type: "decimal", precision: 10, scale: 2, default: 0 })
  quantityReused!: number;

  @Column({ name: "quantity_destroyed", type: "decimal", precision: 10, scale: 2, default: 0 })
  quantityDestroyed!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

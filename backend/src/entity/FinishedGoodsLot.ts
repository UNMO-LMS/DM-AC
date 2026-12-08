import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { Item } from "./Item";

@Entity("finished_goods_lots")
@Index("IDX_fg_lot_item", ["itemId"])
@Index("IDX_fg_lot_job", ["productionJobId"])
export class FinishedGoodsLot {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "production_job_id", type: "int" })
  productionJobId!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "CASCADE" })
  @JoinColumn({ name: "production_job_id" })
  productionJob!: SalesOrderItemJob;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "qty_produced", type: "int", default: 0 })
  qtyProduced!: number;

  @Column({ name: "qty_available", type: "int", default: 0 })
  qtyAvailable!: number;

  @Column({ name: "qty_reserved", type: "int", default: 0 })
  qtyReserved!: number;

  @Column({ name: "qty_shipped", type: "int", default: 0 })
  qtyShipped!: number;

  @Column({ name: "posted_at", type: "datetime", nullable: true })
  postedAt!: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
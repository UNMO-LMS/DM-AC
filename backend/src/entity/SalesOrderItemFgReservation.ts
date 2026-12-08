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
import { SalesOrderItem } from "./SalesOrderItem";
import { FinishedGoodsLot } from "./FinishedGoodsLot";

@Entity("sales_order_item_fg_reservations")
@Index("IDX_so_fg_res_so_item", ["salesOrderItemId"])
@Index("IDX_so_fg_res_lot", ["finishedGoodsLotId"])
export class SalesOrderItemFgReservation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "sales_order_item_id", type: "int" })
  salesOrderItemId!: number;

  @ManyToOne(() => SalesOrderItem, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sales_order_item_id" })
  salesOrderItem!: SalesOrderItem;

  @Column({ name: "finished_goods_lot_id", type: "int" })
  finishedGoodsLotId!: number;

  @ManyToOne(() => FinishedGoodsLot, { onDelete: "CASCADE" })
  @JoinColumn({ name: "finished_goods_lot_id" })
  finishedGoodsLot!: FinishedGoodsLot;

  @Column({ type: "int" })
  quantity!: number;

  @Column({ name: "shipped_at", type: "datetime", nullable: true })
  shippedAt!: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    CreateDateColumn
  } from "typeorm";
  import { SalesOrder } from "./SalesOrder";
  import { SalesOrderItem } from "./SalesOrderItem";
  
  @Entity("sales_order_item_attachments")
  export class SalesOrderItemAttachment {
    @PrimaryGeneratedColumn()
    id!: number;
  
    @ManyToOne(() => SalesOrder, { onDelete: "CASCADE" })
    @JoinColumn({ name: "sales_order_id" })
    salesOrder!: SalesOrder;
  
    @ManyToOne(() => SalesOrderItem, { onDelete: "CASCADE" })
    @JoinColumn({ name: "sales_order_item_id" })
    item!: SalesOrderItem;
  
    @Column()
    fileName!: string;
  
    @Column()
    filePath!: string;
  
    @Column({ nullable: true })
    fileType!: string;
  
    @Column({ nullable: true })
    uploadedBy!: string;
  
    @CreateDateColumn()
    createdAt!: Date;
  }
  
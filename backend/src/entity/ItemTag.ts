import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { Item } from "./Item";

@Entity("item_tags")
export class ItemTag {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @Column({ name: "tag_name", type: "varchar", length: 100 })
  tagName!: string;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;
}


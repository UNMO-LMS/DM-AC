import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity({ name: "chat_rooms" })
export class ChatRoom {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Display name for group chats; null for 1:1 */
  @Column({ type: "varchar", length: 255, nullable: true })
  name!: string | null;

  /** External "Room ID" for group chats (e.g. machine/area identifier) */
  @Column({ name: "room_id", type: "varchar", length: 100, nullable: true })
  roomId!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

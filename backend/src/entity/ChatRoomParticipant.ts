import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity({ name: "chat_room_participants" })
export class ChatRoomParticipant {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "room_id", type: "int" })
  roomId!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  /** When the user last read messages in this room */
  @Column({ name: "last_seen_at", type: "datetime", nullable: true })
  lastSeenAt!: Date | null;

  @CreateDateColumn({ name: "joined_at", type: "datetime" })
  joinedAt!: Date;
}

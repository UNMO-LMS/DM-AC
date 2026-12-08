import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("internal_note_reactions")
@Index(["noteId", "noteType", "userId"], { unique: true })
export class InternalNoteReaction {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "note_id", type: "int" })
  noteId!: number;

  @Column({ name: "note_type", type: "varchar", length: 30 })
  noteType!: string;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @Column({ name: "emoji", type: "varchar", length: 20 })
  emoji!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}

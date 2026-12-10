import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from "typeorm";

@Entity("user_role_history")
export class UserRoleHistory {
    @PrimaryGeneratedColumn()
    id!: number;

    @Index()
    @Column({ name: "user_id", type: "int" })
    userId!: number;

    @Column({ name: "old_role", type: "varchar", length: 30, nullable: true })
    oldRole!: string | null;

    @Column({ name: "new_role", type: "varchar", length: 30 })
    newRole!: string;

    @Column({ name: "changed_by_user_id", type: "int", nullable: true })
    changedByUserId!: number | null;

    @CreateDateColumn({ name: "changed_at", type: "datetime" })
    changedAt!: Date;
}

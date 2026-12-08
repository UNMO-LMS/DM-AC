import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Unique,
} from "typeorm";

@Entity({ name: "customer_free_issue_sequences" })
@Unique(["customerId"])
export class CustomerFreeIssueSequence {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ name: "customer_id", type: "int" })
    customerId!: number;

    @Column({ name: "tag", type: "varchar", length: 32 })
    tag!: string;

    @Column({ name: "next_sequence", type: "int", default: 1 })
    nextSequence!: number;

    @CreateDateColumn({ name: "created_at", type: "datetime" })
    createdAt!: Date;

    @UpdateDateColumn({ name: "updated_at", type: "datetime" })
    updatedAt!: Date;
}

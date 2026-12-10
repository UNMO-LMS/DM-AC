import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    CreateDateColumn,
    UpdateDateColumn,
} from "typeorm";
import { Contract } from "./Contract";

@Entity("contract_commercial_review")
export class ContractCommercialReview {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ type: "int" })
    contractId!: number;

    @ManyToOne(() => Contract, { onDelete: "CASCADE" })
    @JoinColumn({ name: "contractId" })
    contract!: Contract;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    doneBefore!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    poMatch!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    drawingMatch!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    drawingSupplied!: string;

    @Column({ type: "varchar", length: 50, nullable: true })
    revisionNo!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    partsInStock!: string;

    @Column({ name: "parts_in_stock_quantity", type: "int", nullable: true })
    partsInStockQuantity!: number | null;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    inspectionRequired!: string;

    @Column({ type: "int", nullable: true })
    scrappage!: number;

    @Column({ type: "text", nullable: true })
    notes!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    reviewedBy!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    status!: string;

    @Column({ name: "comm_approved_by", type: "int", nullable: true })
    commApprovedBy!: number | null;



    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    isCompleted!: string;

    @Column({ type: "datetime", nullable: true })
    completedAt!: Date | null;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
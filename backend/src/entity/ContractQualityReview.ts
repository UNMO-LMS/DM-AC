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

@Entity("contract_quality_review")
export class ContractQualityReview {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ type: "int" })
    contractId!: number;

    @ManyToOne(() => Contract, { onDelete: "CASCADE" })
    @JoinColumn({ name: "contractId" })
    contract!: Contract;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    additionalDocs!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    additionalSpecs!: string;

    @Column({ type: "text", nullable: true })
    additionalDocsDetails!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    docsReceived!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    equipmentAvailable!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    inspectionReportRequired!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    inspectionRequired!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    require100Inspection!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    platingCoatingSpecs!: string;

    @Column({ type: "enum", enum: ["Yes", "No", "N/A"], default: "N/A" })
    platingCoatingSpecsRequired!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    testingCaptured!: string;

    @Column({ type: "enum", enum: ["Yes", "No", "N/A"], default: "N/A" })
    testingSpecsRequired!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    coatingsCaptured!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "riskFlag" })
    riskFlag!: string;

    @Column({ type: "text", nullable: true })
    markingDetails!: string;

    @Column({ type: "text", nullable: true })
    notes!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    reviewedBy!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    status!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    isCompleted!: string;

    @Column({ type: "datetime", nullable: true })
    completedAt!: Date | null;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
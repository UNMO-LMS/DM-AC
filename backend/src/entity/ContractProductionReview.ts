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
import { Vendor } from "./Vendor";

@Entity("contract_production_review")
export class ContractProductionReview {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ type: "int" })
    contractId!: number;

    @ManyToOne(() => Contract, { onDelete: "CASCADE" })
    @JoinColumn({ name: "contractId" })
    contract!: Contract;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    routingRequired!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    routingCorrect!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    programmeAvailable!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    customerReqMet!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    capacityGivenLeadTime!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    coating!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    coatingRequired!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    testing!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    testingRequired!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    rawMaterialSize!: string;

    @Column({ type: "int", nullable: true })
    partsPerPiece!: number;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    specialTolling!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No" })
    toolingAvailable!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    subConOperationsRequired!: string;

    @Column({ type: "text", nullable: true })
    operationsNotes!: string;

    @Column({ type: "enum", enum: ["Yes", "No"] })
    timescaleDelivery!: string;


    @Column({ type: "text", nullable: true })
    routingDetails!: string;

    @Column({ type: "text", nullable: true })
    programmeDetails!: string;

    @Column({ type: "text", nullable: true })
    customerReqDetails!: string;

    @Column({ type: "text", nullable: true }) // Capacity details
    capacityDetails!: string;

    @Column({ type: "varchar", length: 255, nullable: true })
    coatingType!: string;

    @Column({ type: "text", nullable: true })
    testingDetails!: string;

    @Column({ type: "text", nullable: true })
    specialToolingDetails!: string;

    @Column({ type: "text", nullable: true })
    subConDetails!: string;

    @Column({ type: "text", nullable: true })
    deliveryTimescaleDetails!: string;

    @Column({ type: "text", nullable: true })
    notes!: string;

    @Column({ type: "int", nullable: true })
    coatingSupplierId!: number | null;

    @ManyToOne(() => Vendor, { nullable: true })
    @JoinColumn({ name: "coatingSupplierId" })
    coatingSupplier!: Vendor | null;

    @Column({ type: "int", nullable: true })
    subConSupplierId!: number | null;

    @ManyToOne(() => Vendor, { nullable: true })
    @JoinColumn({ name: "subConSupplierId" })
    subConSupplier!: Vendor | null;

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
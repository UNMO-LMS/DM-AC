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

@Entity("contract_supply_chain_review")
export class ContractSupplyChainReview {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ type: "int" })
    contractId!: number;

    @ManyToOne(() => Contract, { onDelete: "CASCADE" })
    @JoinColumn({ name: "contractId" })
    contract!: Contract;

    // Match DB Column: supplierAvailable
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "supplierAvailable" })
    supplierAvailable!: string;

    // Match DB Column: costVerified
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "costVerified" })
    costVerified!: string;

    // Match DB Column: logisticsClear
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "logisticsClear" })
    logisticsClear!: string;

    // Match DB Column: supplyLeadTime
    @Column({ type: "varchar", length: 255, nullable: true, name: "supplyLeadTime" })
    supplyLeadTime!: string;

    // Match DB Column: contractsCheck
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "contractsCheck" })
    contractsCheck!: string;

    // Match DB Column: inventoryBuffer
    @Column({ type: "varchar", length: 255, nullable: true, name: "inventoryBuffer" })
    inventoryBuffer!: string;

    // Match DB Column: itemCodesOk
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "itemCodesOk" })
    itemCodesOk!: string;

    // Match DB Column: warehouseAvailable
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "warehouseAvailable" })
    warehouseAvailable!: string;

    // New fields from Excel Mapping
    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "materialAvailableFromStock" })
    materialAvailableFromStock!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "approvedSuppliersAvailable" })
    approvedSuppliersAvailable!: string;

    @Column({ type: "enum", enum: ["Yes", "No"], default: "No", name: "quotationsReceived" })
    quotationsReceived!: string;

    // Common Fields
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
import "reflect-metadata";
import { DataSource } from "typeorm";
import { SalesOrderItemJobSubconAuditSubscriber } from "../subscribers/salesOrderItemJobSubconAuditSubscriber";
import { SalesOrderItemJobInProgressSubscriber } from "../subscribers/salesOrderItemJobInProgressSubscriber";
import { User } from "../entity/User";
import { UserRoleHistory } from "../entity/UserRoleHistory";
import { Customer } from "../entity/Customer";
import { CustomerComment } from "../entity/CustomerComment";
import { VendorComment } from "../entity/VendorComment";
import { ContractComment } from "../entity/ContractComment";
import { Quotation } from "../entity/Quotation";
import { QuotationComment } from "../entity/QuotationComment";
import { QuotationItem } from "../entity/QuotationItem";
import { Vendor } from "../entity/Vendor";
import { VendorNdaDocumentVersion } from "../entity/VendorNdaDocumentVersion";
import { VendorNdaRequest } from "../entity/VendorNdaRequest";
import { VendorNdaSubmission } from "../entity/VendorNdaSubmission";
import { VendorNdaEvent } from "../entity/VendorNdaEvent";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { PurchaseComment } from "../entity/PurchaseComment";
import { PurchaseAttachment } from "../entity/PurchaseAttachment";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { CustomerFreeIssueSequence } from "../entity/CustomerFreeIssueSequence";


import { Contract } from "../entity/Contract";
import { ContractCommercialReview } from "../entity/ContractCommercialReview";
import { ContractProductionReview } from "../entity/ContractProductionReview";
import { ContractQualityReview } from "../entity/ContractQualityReview";
import { ContractSupplyChainReview } from "../entity/ContractSupplyChainReview";


import { CalendarEvent } from "../entity/CalendarEvent";
import { Notification } from "../entity/Notification";
import { SupportConversation } from "../entity/SupportConversation";
import { SupportMessage } from "../entity/SupportMessage";


import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderComment } from "../entity/SalesOrderComment";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Invoice } from "../entity/Invoice";
import { InvoiceItem } from "../entity/InvoiceItem";
import { DespatchNote } from "../entity/DespatchNote";
import { DespatchNoteHistory } from "../entity/DespatchNoteHistory";
import { DespatchNoteLine } from "../entity/DespatchNoteLine";
import { CertificateOfConformity } from "../entity/CertificateOfConformity";
import { Item } from "../entity/Item";
import { ItemCadModel } from "../entity/ItemCadModel";
import { CadMeasurement } from "../entity/CadMeasurement";
import { CadDimension } from "../entity/CadDimension";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTransaction } from "../entity/ItemTransaction";
import { ItemTag } from "../entity/ItemTag";
import { Tag } from "../entity/Tag";
import { WorkflowTag } from "../entity/WorkflowTag";
import { WorkflowTagMembership } from "../entity/WorkflowTagMembership";
import { DocumentWorkflowTag } from "../entity/DocumentWorkflowTag";
import { EntitySectionTagRule } from "../entity/EntitySectionTagRule";
import { WorkflowTask } from "../entity/WorkflowTask";
import { WorkflowTaskEvent } from "../entity/WorkflowTaskEvent";
import { EntitySectionSequence } from "../entity/EntitySectionSequence";
import { StatusTransitionRule } from "../entity/StatusTransitionRule";
import { VendorTagAssignment } from "../entity/VendorTagAssignment";
import { ItemLot } from "../entity/ItemLot";
import { ItemVendor } from "../entity/ItemVendor";
import { ItemCustomer } from "../entity/ItemCustomer";
import { Machine } from "../entity/Machine";
import { MachineShift } from "../entity/MachineShift";
import { UserMachine } from "../entity/UserMachine";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobProductionPart } from "../entity/JobProductionPart";
import { MachineMaintenance } from "../entity/MachineMaintenance";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { OperationTemplate } from "../entity/OperationTemplate";
import { RoutingSequenceTemplate } from "../entity/RoutingSequenceTemplate";
import { QualityInspection } from "../entity/QualityInspection";
import { QualityInspectionChecklist } from "../entity/QualityInspectionChecklist";
import { QualityInspectionTest } from "../entity/QualityInspectionTest";
import { QualityNonConformance } from "../entity/QualityNonConformance";
import { RecordEditHistory } from "../entity/RecordEditHistory";
import { SalesOrderItemEditHistory } from "../entity/SalesOrderItemEditHistory";
import { QuotationItemEditHistory } from "../entity/QuotationItemEditHistory";
import { PurchaseOrderItemEditHistory } from "../entity/PurchaseOrderItemEditHistory";
import { InternalNoteReaction } from "../entity/InternalNoteReaction";
import { QuickBooksConnection } from "../entity/QuickBooksConnection";
import { XeroConnection } from "../entity/XeroConnection";
import { AccountingEntityMap } from "../entity/AccountingEntityMap";
import { ChatRoom } from "../entity/ChatRoom";
import { ChatRoomParticipant } from "../entity/ChatRoomParticipant";
import { ChatMessage } from "../entity/ChatMessage";
import { ChatMessageReaction } from "../entity/ChatMessageReaction";
import { ClockRecord } from "../entity/ClockRecord";
import { ClockSession } from "../entity/ClockSession";
import { EmployeeBreakTimeAudit } from "../entity/EmployeeBreakTimeAudit";
import { MachinistRequest } from "../entity/MachinistRequest";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { FinishedGoodsLot } from "../entity/FinishedGoodsLot";
import { SalesOrderItemFgReservation } from "../entity/SalesOrderItemFgReservation";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import { Blog } from "../entity/Blog";
import { RFQ } from "../entity/RFQ";
import { MachinistAbsence } from "../entity/MachinistAbsence";
import { VisitorLogbookEntry } from "../entity/VisitorLogbookEntry";
import { AiChatHistory } from "../entity/AiChatHistory";
import { AiChatSession } from "../entity/AiChatSession";
import { UserSessionLog } from "../entity/UserSessionLog";
import { UserDailyUsage } from "../entity/UserDailyUsage";
import { SecurityAuditLog } from "../entity/SecurityAuditLog";
import { OrgRole } from "../entity/OrgRole";
import { ScreenAccessRule } from "../entity/ScreenAccessRule";
import { UserScreenOverride } from "../entity/UserScreenOverride";
import { EmployeePayslip } from "../entity/EmployeePayslip";
import { WeeklyOvertimeApproval } from "../entity/WeeklyOvertimeApproval";
import { MachineAssignmentRequest } from "../entity/MachineAssignmentRequest";
import { EmailUnsubscribe } from "../entity/EmailUnsubscribe";
import { EmailPolicy } from "../entity/EmailPolicy";
import { EmailTypeSetting } from "../entity/EmailTypeSetting";
import { EmailTypeRecipient } from "../entity/EmailTypeRecipient";
import { EmailLog } from "../entity/EmailLog";
import { EmailSendDedupe } from "../entity/EmailSendDedupe";
import { EmailEventDedupe } from "../entity/EmailEventDedupe";
import { AppLicense } from "../entity/AppLicense";
import { UserProfileHistory } from "../entity/UserProfileHistory";
import { UserSignatureTemplate } from "../entity/UserSignatureTemplate";
import { UserProfileChangeRequest } from "../entity/UserProfileChangeRequest";
import { EstimationSession } from "../entity/EstimationSession";
import { MachineWorkCategory } from "../entity/MachineWorkCategory";
import { MachineCategoryAssignmentLog } from "../entity/MachineCategoryAssignmentLog";
import { PdfTemplate } from "../entity/PdfTemplate";
import { JobDimensionalPlan } from "../entity/JobDimensionalPlan";
import { JobDimensionalPlanVersion } from "../entity/JobDimensionalPlanVersion";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import { JobDimensionalClickRegion } from "../entity/JobDimensionalClickRegion";
import { JobDimensionalExtractionRun } from "../entity/JobDimensionalExtractionRun";
import { JobDimensionalRowChangeHistory } from "../entity/JobDimensionalRowChangeHistory";
import { JobNcr } from "../entity/JobNcr";

import { loadEnv } from "./loadEnv";
import dotenv from "dotenv";
import path from "path";

// Execute generic load mechanism
loadEnv();

// Force strict resolution using absolute __dirname paths (Ensures server migration CLI runs can always locate .env regardless of PM2/CLI cwd contexts)
dotenv.config({ path: path.resolve(__dirname, "../../.env"), override: true });

export const AppDataSource = new DataSource({
  type: "mysql",
  host: (process.env.DB_HOST === "localhost" || !process.env.DB_HOST) ? "127.0.0.1" : process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  username: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "mrp_db",
  poolSize: 50,
  extra: {
    connectionLimit: 50,
    waitForConnections: true,
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  },
  // Control schema sync and logging via environment in production
  synchronize: false,
  logging: false,
  migrations: [
    __dirname + "/../migrations/*.{ts,js}",
  ],
  entities: [
    User,
    UserRoleHistory,
    Customer,
    CustomerComment,
    Quotation,
    QuotationComment,
    QuotationItem,
    Contract,
    ContractCommercialReview,
    ContractProductionReview,
    ContractQualityReview,
    ContractSupplyChainReview,

    CalendarEvent,
    Notification,
    SupportConversation,
    SupportMessage,


    SalesOrder,
    SalesOrderItem,
    SalesOrderComment,
    SalesOrderItemAttachment,
    SalesOrderItemJob,
    Invoice,
    InvoiceItem,
    DespatchNote,
    DespatchNoteHistory,
    DespatchNoteLine,
    CertificateOfConformity,
    Vendor,
    VendorNdaDocumentVersion,
    VendorNdaRequest,
    VendorNdaSubmission,
    VendorNdaEvent,
    VendorComment,
    ContractComment,
    PurchaseOrder,
    PurchaseOrderItem,
    PurchaseComment,
    PurchaseAttachment,
    GoodsReceipt,
    GoodsReceiptItem,
    CustomerFreeIssueSequence,
    Item,
    ItemCadModel,
    CadMeasurement,
    CadDimension,
    ItemInventory,
    ItemTransaction,
    ItemTag,
    Tag,
    WorkflowTag,
    WorkflowTagMembership,
    DocumentWorkflowTag,
    EntitySectionTagRule,
    WorkflowTask,
    WorkflowTaskEvent,
    EntitySectionSequence,
    StatusTransitionRule,
    VendorTagAssignment,
    ItemLot,
    ItemVendor,
    ItemCustomer,
    Machine,
    MachineShift,
    UserMachine,
    JobScheduleAssignment,
    JobProductionPart,
    MachineMaintenance,
    MachineCostVariable,
    MachineWorkCategory,
    MachineCategoryAssignmentLog,
    BOM,
    Routing,
    OperationTemplate,
    RoutingSequenceTemplate,
    QualityInspection,
    QualityInspectionChecklist,
    QualityInspectionTest,
    QualityNonConformance,
    RecordEditHistory,
    SalesOrderItemEditHistory,
    QuotationItemEditHistory,
    PurchaseOrderItemEditHistory,
    InternalNoteReaction,
    QuickBooksConnection,
    XeroConnection,
    AccountingEntityMap,
    ChatRoom,
    ChatRoomParticipant,
    ChatMessage,
    ChatMessageReaction,
    ClockRecord,
    ClockSession,
    EmployeeBreakTimeAudit,
    MachinistRequest,
    JobMaterialAllocation,
    FinishedGoodsLot,
    SalesOrderItemFgReservation,
    JobComponentConditionLog,
    Blog,
    RFQ,
    MachinistAbsence,
    VisitorLogbookEntry,
    AiChatHistory,
    AiChatSession,
    UserSessionLog,
    UserDailyUsage,
    SecurityAuditLog,
    OrgRole,
    ScreenAccessRule,
    UserScreenOverride,
    EmployeePayslip,
    WeeklyOvertimeApproval,
    MachineAssignmentRequest,
    EmailUnsubscribe,
    EmailPolicy,
    EmailTypeSetting,
    EmailTypeRecipient,
    EmailLog,
    EmailSendDedupe,
    EmailEventDedupe,
    AppLicense,
    UserProfileHistory,
    UserSignatureTemplate,
    UserProfileChangeRequest,
    EstimationSession,
    PdfTemplate,
    JobDimensionalPlan,
    JobDimensionalPlanVersion,
    JobDimensionalPlanRow,
    JobDimensionalClickRegion,
    JobDimensionalExtractionRun,
    JobDimensionalRowChangeHistory,
    JobNcr,
  ],
  subscribers: [SalesOrderItemJobSubconAuditSubscriber, SalesOrderItemJobInProgressSubscriber],
});

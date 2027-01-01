export const DEFAULT_CONTRACT_REVIEW_TEMPLATE = {
    commercial: {
        title: "Commercial Review",
        fields: [
            { id: "haveWeManufacturedThesePartsBefore", label: "Have we manufactured these parts before?", type: "yes_no" },
            { id: "quantityAvailableFromStock", label: "Quantity available from stock?", type: "number" },
            { id: "purchaseOrderMatchesQuotation", label: "Does Purchase Order match the quotation provided?", type: "yes_no", actionIfNo: "Discuss discrepancies with customer and requote if necessary" },
            { id: "drawingSupplied", label: "Has drawing been supplied?", type: "yes_no", actionIfNo: "Request copy of current drawing(s) from customer" },
            { id: "drawingRevisionMatchesPO", label: "Does drawing number and revision match PO?", type: "yes_no", actionIfNo: "Discuss discrepancies with customer and requote if necessary" },
        ],
    },
    production: {
        title: "Production Review",
        fields: [
            { id: "routingExists", label: "Do we already have a routing for this part?", type: "yes_no", actionIfNo: "Create new routing of all operations" },
            { id: "routingStillCorrect", label: "Confirm if routing is still correct", type: "yes_no", actionIfNo: "Create new routing of all operations" },
            { id: "machineProgramsWritten", label: "Have appropriate machine programs already been written for this part?", type: "yes_no", actionIfNo: "Create new program(s) for applicable operations" },
            { id: "requirementsUnderstandable", label: "Are the customer's requirements fully understandable and can we meet them?", type: "yes_no", actionIfNo: "Seek clarification of customer requirements" },
            { id: "capacityWithinLeadTime", label: "Do we currently have the production capacity to complete the order within the quoted lead time?", type: "yes_no", actionIfNo: "Advise Sales personnel new expected lead time" },
            { id: "coatingOrHeatTreatmentRequired", label: "Coating or heat treatment required?", type: "yes_no", actionIfYes: "Provide detail" },
            { id: "testingRequired", label: "Testing required?", type: "yes_no", actionIfYes: "Provide detail" },
            { id: "toolingAvailable", label: "Do we have all the appropriate tooling to complete this order?", type: "yes_no", actionIfNo: "Obtain quotes and order as required" },
            { id: "requiredRawMaterialSize", label: "What is the required raw material size?", type: "text" },
            { id: "partsPerUnitMaterial", label: "No of parts to be produced per unit of material", type: "number" },
            { id: "subconOperationsRequired", label: "Are any subcon operations required to complete the order?", type: "yes_no", actionIfYes: "Provide detail" },
        ],
    },
    quality: {
        title: "Quality Review",
        fields: [
            { id: "additionalSpecifications", label: "Are there any additional specifications which must be adhered to?", type: "yes_no", actionIfYes: "Provide detail" },
            { id: "documentsReceived", label: "Have all applicable documents and specifications been received?", type: "yes_no", actionIfNo: "Request additional documents from customer" },
            { id: "equipmentAvailable", label: "Do we have suitable equipment to inspect the finished part?", type: "yes_no", actionIfNo: "Obtain quotes and order as required" },
            { id: "inspectionReportRequired", label: "Does this order require the supply of an inspection report?", type: "yes_no", actionIfYes: "Type of report required?" },
            { id: "inspectionReportType", label: "Type of report required?", type: "text" },
            { id: "require100Inspection", label: "Does this order require 100% inspection?", type: "yes_no" },
            { id: "platingCoatingSpecsRequired", label: "Are there specifications for any plating/coating requirements?", type: "yes_no_na", actionIfYes: "Provide detail", actionIfNo: "Request additional documents from customer" },
            { id: "testingSpecsRequired", label: "Are there specifications for any testing requirements?", type: "yes_no_na", actionIfYes: "Provide detail", actionIfNo: "Request additional documents from customer" },
            { id: "markingDetails", label: "Confirm marking details and specifications", type: "textarea" },
        ],
    },
    supplyChain: {
        title: "Supply Chain Review",
        fields: [
            { id: "materialAvailableFromStock", label: "Is suitable and sufficient material available from stock?", type: "yes_no" },
            { id: "approvedSuppliersAvailable", label: "Are approved suppliers available for all materials & subcon processes required?", type: "yes_no", actionIfNo: "Identify new supplier(s) via Supplier Assessment Procedure" },
            { id: "quotationsRequestedReceived", label: "Have quotations been requested & received for materials & subcon processes required?", type: "yes_no", actionIfNo: "Obtain quotes and order as required" },
        ],
    },
};

import MailCompose from "./pages/mail/MailCompose";
import { openPagesOnBoard } from "./lib/embedBoard";
import { useState, useCallback, useEffect, lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider, Routes, Route, Navigate, useParams, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { ChatAppWrapper } from "./components/chat/ChatAppWrapper";
import siLogoCollapsed from "./assets/si-logo-collapsed.png";
const CustomerDashboard = lazy(() => import("./pages/customers/CustomerDashboard").then((m) => ({ default: m.CustomerDashboard })));
const CustomerForm = lazy(() => import("./pages/customers/CustomerForm").then((m) => ({ default: m.CustomerForm })));
const VendorDashboard = lazy(() => import("./pages/vendors/VendorDashboard").then((m) => ({ default: m.VendorDashboard })));
const VendorPreviewPage = lazy(() => import("./pages/vendors/VendorPreviewPage").then((m) => ({ default: m.VendorPreviewPage })));
import { VendorListSkeleton } from "./pages/vendors/VendorListSkeleton";
import { VendorPreviewSkeleton } from "./pages/vendors/VendorPreviewSkeleton";
const VendorForm = lazy(() => import("./pages/vendors/VendorForm").then((m) => ({ default: m.VendorForm })));
const VendorNdaReviewPage = lazy(() => import("./pages/vendors/VendorNdaReviewPage").then((m) => ({ default: m.VendorNdaReviewPage })));
const VendorNdaPublicPage = lazy(() => import("./pages/vendorNda/VendorNdaPublicPage").then((m) => ({ default: m.VendorNdaPublicPage })));
const QuotationForm = lazy(() => import("./pages/quotations/QuotationForm").then((m) => ({ default: m.QuotationForm })));
const QuotationDashboard = lazy(() => import("./pages/quotations/QuotationDashboard").then((m) => ({ default: m.QuotationDashboard })));
const EstimationPage = lazy(() => import("./pages/estimation/EstimationPage").then((m) => ({ default: m.EstimationPage })));
const EstimationSessionPage = lazy(() => import("./pages/estimation/EstimationSessionPage").then((m) => ({ default: m.EstimationSessionPage })));
const SalesOrderForm = lazy(() => import("./pages/salesOrders/SalesOrderForm").then((m) => ({ default: m.SalesOrderForm })));
const SalesOrderDashboard = lazy(() => import("./pages/salesOrders/SalesOrderDashboard").then((m) => ({ default: m.SalesOrderDashboard })));
const InvoiceDashboard = lazy(() => import("./pages/invoices/InvoiceDashboard").then((m) => ({ default: m.InvoiceDashboard })));
const InvoiceDetailPage = lazy(() => import("./pages/invoices/InvoiceDetailPage").then((m) => ({ default: m.InvoiceDetailPage })));
const PurchaseOrderForm = lazy(() => import("./pages/purchaseOrders/PurchaseOrderForm").then((m) => ({ default: m.PurchaseOrderForm })));
const PurchaseOrderDashboard = lazy(() => import("./pages/purchaseOrders/PurchaseOrderDashboard").then((m) => ({ default: m.PurchaseOrderDashboard })));
import { LegacyWrapper } from "./components/layout/LegacyWrapper";
import { TutorialProvider } from "./contexts/TutorialContext";
import {
  loadCompletedScreens,
  markScreenComplete,
} from "./lib/tutorials/tutorialProgress";
import { usePageVisitTracker } from "./lib/pageVisitTracker";
import { DropdownRouteCloser } from "./components/ui/anchored-select/DropdownRouteCloser";
import { EmbedModeKeeper } from "./components/extension/EmbedModeKeeper";

// Import new module pages
const DashboardOverview = lazy(() => import("./pages/dashboard/DashboardOverview").then((m) => ({ default: m.DashboardOverview })));
const RfqList = lazy(() => import("./pages/rfqs/RfqList").then((m) => ({ default: m.RfqList })));
const RfqForm = lazy(() => import("./pages/rfqs/RfqForm").then((m) => ({ default: m.RfqForm })));
const GoodsReceivedList = lazy(() => import("./pages/goodsReceived/GoodsReceivedList").then((m) => ({ default: m.GoodsReceivedList })));
const GoodsReceivedForm = lazy(() => import("./pages/goodsReceived/GoodsReceivedForm").then((m) => ({ default: m.GoodsReceivedForm })));
const PurchasePlanning = lazy(() => import("./pages/purchasePlanning/PurchasePlanning").then((m) => ({ default: m.PurchasePlanning })));
const ContractList = lazy(() => import("./pages/contracts/ContractList").then((m) => ({ default: m.ContractList })));
const ContractForm = lazy(() => import("./pages/contracts/ContractForm").then((m) => ({ default: m.ContractForm })));
const ContractReviewPreview = lazy(() => import("./pages/contracts/ContractReviewPreview").then((m) => ({ default: m.ContractReviewPreview })));
const JobList = lazy(() => import("./pages/jobs/JobList").then((m) => ({ default: m.JobList })));
const JobDetail = lazy(() => import("./pages/jobs/JobDetail").then((m) => ({ default: m.JobDetail })));
const JobNcrCreatePage = lazy(() => import("./pages/jobs/JobNcrCreatePage").then((m) => ({ default: m.JobNcrCreatePage })));
const CreateStockJobPage = lazy(() => import("./pages/jobs/CreateStockJobPage").then((m) => ({ default: m.CreateStockJobPage })));
const Scheduling = lazy(() => import("./pages/scheduling/Scheduling").then((m) => ({ default: m.Scheduling })));
const MachineDetailPage = lazy(() => import("./pages/scheduling/MachineDetailPage").then((m) => ({ default: m.MachineDetailPage })));
const MachineFormPage = lazy(() => import("./pages/scheduling/MachineFormPage").then((m) => ({ default: m.MachineFormPage })));
const ContractReviewTemplateBuilder = lazy(() => import("./pages/settings/ContractReviewTemplateBuilder").then((m) => ({ default: m.ContractReviewTemplateBuilder })));
import { RequireRole } from "./components/auth/RequireRole";
import { KioskIsolationGuard } from "./components/auth/KioskIsolationGuard";
import { NetworkSessionLock } from "./components/auth/NetworkSessionLock";
const CalendarView = lazy(() => import("./pages/calendar/CalendarView").then((m) => ({ default: m.CalendarView })));
const QualityControlDashboard = lazy(() => import("./pages/qualityControl/QualityControlDashboard").then((m) => ({ default: m.QualityControlDashboard })));
const QualityControlForm = lazy(() => import("./pages/qualityControl/QualityControlForm").then((m) => ({ default: m.QualityControlForm })));
const QualityInspectionPreview = lazy(() => import("./pages/qualityControl/QualityInspectionPreview").then((m) => ({ default: m.QualityInspectionPreview })));
const QualityReportsPage = lazy(() => import("./pages/qualityControl/QualityReportsPage").then((m) => ({ default: m.QualityReportsPage })));
const ProfilePage = lazy(() => import("./pages/profile/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const ItemList = lazy(() => import("./pages/items/ItemList").then((m) => ({ default: m.ItemList })));
const ItemForm = lazy(() => import("./pages/items/ItemForm").then((m) => ({ default: m.ItemForm })));
const ItemDetail = lazy(() => import("./pages/items/ItemDetail").then((m) => ({ default: m.ItemDetail })));
const InventoryList = lazy(() => import("./pages/inventory/InventoryList").then((m) => ({ default: m.InventoryList })));
const InventoryForm = lazy(() => import("./pages/inventory/InventoryForm").then((m) => ({ default: m.InventoryForm })));
const InventoryListV2 = lazy(() => import("./pages/inventory-v2/InventoryListV2").then((m) => ({ default: m.InventoryListV2 })));
const ItemDetailInventoryV2 = lazy(() => import("./pages/inventory-v2/ItemDetailInventoryV2").then((m) => ({ default: m.ItemDetailInventoryV2 })));
const MachineChat = lazy(() => import("./pages/chat/MachineChat").then((m) => ({ default: m.MachineChat })));
const EmployeeList = lazy(() => import("./pages/employees/EmployeeList").then((m) => ({ default: m.EmployeeList })));
const EmployeeAttendancePage = lazy(() => import("./pages/employees/EmployeeAttendancePage").then((m) => ({ default: m.EmployeeAttendancePage })));
const EmployeeDetailPage = lazy(() => import("./pages/employees/EmployeeDetailPage").then((m) => ({ default: m.EmployeeDetailPage })));
const HierarchyPage = lazy(() => import("./pages/employees/HierarchyPage").then((m) => ({ default: m.HierarchyPage })));
const TeamsPage = lazy(() => import("./pages/team/TeamsPage").then((m) => ({ default: m.TeamsPage })));
const RoadmapPage = lazy(() => import("./pages/director/RoadmapPage").then((m) => ({ default: m.RoadmapPage })));
const ClockIn = lazy(() => import("./pages/clockIn/ClockIn").then((m) => ({ default: m.ClockIn })));
const KioskUnlockPage = lazy(() => import("./pages/clockIn/KioskUnlockPage").then((m) => ({ default: m.KioskUnlockPage })));
const IntegrationsPage = lazy(() => import("./pages/integrations/IntegrationsPage").then((m) => ({ default: m.IntegrationsPage })));
const TagManagementPage = lazy(() => import("./pages/settings/TagManagementPage").then((m) => ({ default: m.TagManagementPage })));
const MachinistLogin = lazy(() => import("./pages/machinistPortal/MachinistLogin").then((m) => ({ default: m.MachinistLogin })));
const MachinistDashboard = lazy(() => import("./pages/machinistPortal/MachinistDashboard").then((m) => ({ default: m.MachinistDashboard })));
const MachinistJobOperation = lazy(() => import("./pages/machinistPortal/MachinistJobOperation").then((m) => ({ default: m.MachinistJobOperation })));
const MachinistPending = lazy(() => import("./pages/machinistPortal/MachinistPending").then((m) => ({ default: m.MachinistPending })));
const MachinistProfile = lazy(() => import("./pages/machinistPortal/MachinistProfile").then((m) => ({ default: m.MachinistProfile })));
const MachinistCalendar = lazy(() => import("./pages/machinistPortal/MachinistCalendar").then((m) => ({ default: m.MachinistCalendar })));
const MachinistFirstOffTab = lazy(() => import("./pages/machinistPortal/MachinistFirstOffTab").then((m) => ({ default: m.MachinistFirstOffTab })));
const NotificationsPage = lazy(() => import("./pages/notifications/NotificationsPage").then((m) => ({ default: m.NotificationsPage })));
const MyWorkPage = lazy(() => import("./pages/myWork/MyWorkPage").then((m) => ({ default: m.MyWorkPage })));
const EmailNotificationsPage = lazy(() => import("./pages/settings/EmailNotificationsPage").then((m) => ({ default: m.EmailNotificationsPage })));
const AiChatHistoryPage = lazy(() => import("./pages/ai/AiChatHistoryPage").then((m) => ({ default: m.AiChatHistoryPage })));
const AiChatLogViewerPage = lazy(() => import("./pages/admin/AiChatLogViewerPage").then((m) => ({ default: m.AiChatLogViewerPage })));
const Login = lazy(() => import("./pages/login/Login").then((m) => ({ default: m.Login })));
const Signup = lazy(() => import("./pages/signup/Signup").then((m) => ({ default: m.Signup })));
const VisitorLogbook = lazy(() => import("./pages/logbook/VisitorLogbook").then((m) => ({ default: m.VisitorLogbook })));
const ForgotPassword = lazy(() => import("./pages/forgotPassword/ForgotPassword").then((m) => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import("./pages/resetPassword/ResetPassword").then((m) => ({ default: m.ResetPassword })));
const SupportPage = lazy(() => import("./pages/support/SupportPage").then((m) => ({ default: m.SupportPage })));
const SetupPage = lazy(() => import("./pages/settings/SetupPage").then((m) => ({ default: m.SetupPage })));
const PdfSetupRedirect = lazy(() => import("./pages/settings/SetupPage").then((m) => ({ default: m.PdfSetupRedirect })));
const ToastDemoPage = lazy(() => import("./pages/settings/ToastDemoPage").then((m) => ({ default: m.ToastDemoPage })));
import { flushPendingLoginSuccessToast } from "./lib/appToast";
import { AuthRouteShell } from "./components/auth/AuthLayout";


/**
 * Remount the form whenever the route param id changes (including add → edit and
 * edit → add). Without this, React reuses the same component instance and the
 * previous record's state can leak into a blank "Add" screen.
 */
function RemountByParam({
  Component,
}: {
  Component: React.ComponentType;
}) {
  const { id } = useParams();
  return <Component key={id ?? "new"} />;
}

function AppRoutes() {
  usePageVisitTracker();
  const [completedScreens, setCompletedScreens] = useState(loadCompletedScreens);
  const location = useLocation();

  const handleComplete = useCallback((screenId: string) => {
    markScreenComplete(screenId);
    setCompletedScreens((prev) =>
      prev.includes(screenId) ? prev : [...prev, screenId]
    );
  }, []);

  useEffect(() => {
    flushPendingLoginSuccessToast();
  }, [location.pathname]);

  useEffect(() => {
    const path = location.pathname;

    const routeTitle = (route: string, title: string) =>
      path === route || path.startsWith(`${route}/`) ? title : undefined;

    const title =
      routeTitle("/dashboard", "Dashboard") ||
      routeTitle("/customers/add", "Add Customer") ||
      routeTitle("/customers/edit", "Edit Customer") ||
      routeTitle("/customers", "Customers") ||
      routeTitle("/vendors/add", "Add Vendor") ||
      routeTitle("/vendors/edit", "Edit Vendor") ||
      routeTitle("/vendors/view", "Vendor Preview") ||
      routeTitle("/vendors", "Vendors") ||
      routeTitle("/quotations/add", "Create Quotation") ||
      routeTitle("/quotations/edit", "Edit Quotation") ||
      routeTitle("/quotations", "Quotations") ||
      routeTitle("/estimation/session", "Estimation Session") ||
      routeTitle("/estimation", "Estimation") ||
      routeTitle("/sales-orders/add", "Create Sales Order") ||
      routeTitle("/sales-orders/edit", "Edit Sales Order") ||
      routeTitle("/sales-orders", "Sales Orders") ||
      routeTitle("/invoices/", "Invoice Details") ||
      routeTitle("/invoices", "Invoices") ||
      routeTitle("/purchase-orders/add", "Create Purchase Order") ||
      routeTitle("/purchase-orders/edit", "Edit Purchase Order") ||
      routeTitle("/purchase-orders", "Purchase Orders") ||
      routeTitle("/rfqs/add", "Create RFQ") ||
      routeTitle("/rfqs/edit", "Edit RFQ") ||
      routeTitle("/rfqs", "RFQs") ||
      routeTitle("/goods-received/add", "Log Goods Received") ||
      routeTitle("/goods-received/edit", "Edit Goods Received") ||
      routeTitle("/goods-received", "Goods Received") ||
      routeTitle("/purchase-planning", "Purchase Planning") ||
      routeTitle("/contracts/add", "New Contract Review") ||
      routeTitle("/contracts/edit", "Edit Contract Review") ||
      routeTitle("/contracts/view", "Contract Review") ||
      routeTitle("/contracts", "Contracts") ||
      routeTitle("/jobs/edit", "Edit Job") ||
      routeTitle("/jobs/create-stock", "Create Stock Job") ||
      routeTitle("/jobs", "Jobs") ||
      routeTitle("/scheduling/live", "Scheduling Live Board") ||
      routeTitle("/scheduling", "Scheduling") ||
      routeTitle("/calendar", "Calendar") ||
      routeTitle("/my-work", "My Work") ||
      routeTitle("/quality-control/create", "New Quality Inspection") ||
      routeTitle("/quality-control/edit", "Edit Quality Inspection") ||
      routeTitle("/quality-control/reports", "Quality Reports") ||
      routeTitle("/quality-control", "Quality Control") ||
      routeTitle("/items/view", "Item Details") ||
      routeTitle("/items/edit", "Edit Item") ||
      routeTitle("/items", "Items") ||
      routeTitle("/items-v2/view", "Items 2 Details") ||
      routeTitle("/items-v2", "Items 2") ||
      routeTitle("/inventory-v2/view", "Inventory 2 Details") ||
      routeTitle("/inventory-v2", "Inventory 2") ||
      routeTitle("/inventory/adjust", "Adjust Inventory") ||
      routeTitle("/inventory", "Inventory") ||
      routeTitle("/chat", "Chat") ||
      routeTitle("/employees/", "Employees") ||
      routeTitle("/team", "Teams & Approvals") ||
      routeTitle("/clock-in", "Clock In") ||
      routeTitle("/integrations", "Integrations") ||
      routeTitle("/settings/tags", "Tags") ||
      routeTitle("/settings/email-notifications", "Email Settings") ||
      routeTitle("/settings/setup", "Setup") ||
      routeTitle("/settings/pdf-setup", "PDF Setup") ||
      routeTitle("/settings/toast-demo", "Toast demo") ||
      routeTitle("/machinist-portal/dashboard", "Machinist Dashboard") ||
      routeTitle("/machinist-portal/first-off", "Machinist First-Off") ||
      routeTitle("/machinist-portal/pending", "Machinist Pending") ||
      routeTitle("/machinist-portal/profile", "Machinist Profile") ||
      routeTitle("/machinist-portal/calendar", "Machinist Calendar") ||
      routeTitle("/machinist-portal/team", "Machinist Team") ||
      routeTitle("/machinist-portal/jobs", "Machinist Job Operation") ||
      routeTitle("/machinist-portal", "Machinist Portal") ||
      routeTitle("/profile", "Profile") ||
      routeTitle("/login", "Login") ||
      routeTitle("/signup", "Signup") ||
      routeTitle("/forgot-password", "Forgot Password") ||
      routeTitle("/reset-password", "Reset Password") ||
      routeTitle("/logbook", "Logbook") ||
      routeTitle("/support", "Support") ||
      "Strategic Innovations MRP";

    document.title =
      title === "Strategic Innovations MRP"
        ? "Strategic Innovations"
        : `${title} · Strategic Innovations`;

    const linkEl = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (linkEl) {
      linkEl.href = siLogoCollapsed;
    }
  }, [location]);

  return (
    <TutorialProvider
      tutorialEnabled={true}
      completedScreens={completedScreens}
      onComplete={handleComplete}
    >
      <DropdownRouteCloser />
      <Toaster
        position="top-center"
        containerStyle={{ top: 20, zIndex: 12000 }}
        toastOptions={{
          duration: 3200,
          className: "",
          style: { background: "transparent", boxShadow: "none", padding: 0 },
          success: { duration: 3200 },
          error: { duration: 5000 },
          custom: { duration: 3200 },
        }}
      />
      <Suspense fallback={<div className="min-h-screen grid place-items-center text-sm text-slate-500">Loading...</div>}>
      <Routes>
        {/* Dashboard Overview */}
        <Route path="/dashboard" element={<DashboardOverview />} />

        {/* Customers Module */}
        <Route path="/customers" element={<CustomerDashboard />} />
        <Route path="/customers/list" element={<Navigate to="/customers" replace />} />
        <Route path="/customers/add" element={<RemountByParam Component={CustomerForm} />} />
        <Route path="/customers/edit/:id" element={<RemountByParam Component={CustomerForm} />} />

        {/* Vendors Module */}
        <Route path="/vendors" element={<Suspense fallback={<VendorListSkeleton />}><VendorDashboard /></Suspense>} />
        <Route path="/vendors/list" element={<Navigate to="/vendors" replace />} />
        <Route path="/vendors/add" element={<RemountByParam Component={VendorForm} />} />
        <Route path="/vendors/view/:id" element={
          <Suspense fallback={<VendorPreviewSkeleton />}>
            <RemountByParam Component={VendorPreviewPage} />
          </Suspense>
        } />
        <Route path="/vendors/edit/:id/nda-review" element={<VendorNdaReviewPage />} />
        <Route path="/vendors/edit/:id" element={<RemountByParam Component={VendorForm} />} />

        {/* Quotations Module */}
        <Route path="/quotations" element={<QuotationDashboard />} />
        <Route path="/quotations/list" element={<QuotationDashboard />} />
        <Route path="/quotations/add" element={<RemountByParam Component={QuotationForm} />} />
        <Route path="/quotations/edit/:id" element={<RemountByParam Component={QuotationForm} />} />
        <Route path="/quotations/edit/:id/email" element={<RemountByParam Component={QuotationForm} />} />
        <Route path="/quotations/edit/:id/preview" element={<RemountByParam Component={QuotationForm} />} />

        {/* Estimation Module */}
        <Route path="/estimation" element={<EstimationPage />} />
        <Route path="/estimation/session/:id" element={<EstimationSessionPage />} />

        {/* Sales Orders Module */}
        <Route path="/sales-orders" element={<SalesOrderDashboard />} />
        <Route path="/sales-orders/list" element={<SalesOrderDashboard />} />
        <Route path="/sales-orders/add" element={<RemountByParam Component={SalesOrderForm} />} />
        <Route path="/sales-orders/edit/:id" element={<RemountByParam Component={SalesOrderForm} />} />
        <Route path="/sales-orders/edit/:id/email" element={<RemountByParam Component={SalesOrderForm} />} />
        <Route path="/sales-orders/edit/:id/preview" element={<RemountByParam Component={SalesOrderForm} />} />

        {/* Invoices Module */}
        <Route path="/invoices" element={<InvoiceDashboard />} />
        <Route path="/invoices/list" element={<InvoiceDashboard />} />
        <Route path="/invoices/:id" element={<RemountByParam Component={InvoiceDetailPage} />} />

        {/* Purchase Orders Module */}
        <Route path="/purchase-orders" element={<PurchaseOrderDashboard />} />
        <Route path="/purchase-orders/list" element={<PurchaseOrderDashboard />} />
        <Route path="/purchase-orders/add" element={<RemountByParam Component={PurchaseOrderForm} />} />
        <Route path="/purchase-orders/edit/:id" element={<RemountByParam Component={PurchaseOrderForm} />} />
        <Route path="/purchase-orders/edit/:id/email" element={<RemountByParam Component={PurchaseOrderForm} />} />
        <Route path="/purchase-orders/edit/:id/preview" element={<RemountByParam Component={PurchaseOrderForm} />} />

        {/* RFQs Module */}
        <Route path="/rfqs" element={<RfqList />} />
        <Route path="/rfqs/add" element={<RemountByParam Component={RfqForm} />} />
        <Route path="/rfqs/edit/:id" element={<RemountByParam Component={RfqForm} />} />

        {/* Goods Received Module */}
        <Route path="/goods-received" element={<GoodsReceivedList />} />
        <Route path="/goods-received/add" element={<RemountByParam Component={GoodsReceivedForm} />} />
        <Route path="/goods-received/edit/:id" element={<RemountByParam Component={GoodsReceivedForm} />} />

        {/* Purchase Planning Module */}
        <Route path="/purchase-planning" element={<PurchasePlanning />} />

        {/* Contracts Module */}
        <Route path="/contracts" element={<ContractList />} />
        <Route path="/contracts/add" element={<RemountByParam Component={ContractForm} />} />
        <Route path="/contracts/edit/:id" element={<RemountByParam Component={ContractForm} />} />
        <Route path="/contracts/view/:id" element={<ContractReviewPreview />} />

        {/* Jobs Module */}
        <Route path="/jobs/create-stock" element={<CreateStockJobPage />} />
        <Route path="/jobs" element={<JobList />} />
        <Route path="/jobs/edit/:id" element={<RemountByParam Component={JobDetail} />} />
        <Route path="/jobs/edit/:id/ncr/new" element={<RemountByParam Component={JobNcrCreatePage} />} />
        <Route path="/jobs/edit/:id/ncr/:ncrId" element={<RemountByParam Component={JobNcrCreatePage} />} />

        {/* Scheduling Module — admin/director only (API also gated) */}
        <Route
          path="/scheduling/live"
          element={
            <RequireRole roles={["admin", "director"]}>
              <Scheduling variant="live" />
            </RequireRole>
          }
        />
        <Route
          path="/scheduling"
          element={
            <RequireRole roles={["admin", "director"]}>
              <Scheduling />
            </RequireRole>
          }
        />
        <Route
          path="/scheduling/machines/:id"
          element={
            <RequireRole roles={["admin", "director"]}>
              <MachineDetailPage />
            </RequireRole>
          }
        />
        <Route
          path="/scheduling/machines/add"
          element={
            <RequireRole roles={["admin", "director"]}>
              <RemountByParam Component={MachineFormPage} />
            </RequireRole>
          }
        />
        <Route
          path="/scheduling/machines/edit/:id"
          element={
            <RequireRole roles={["admin", "director"]}>
              <RemountByParam Component={MachineFormPage} />
            </RequireRole>
          }
        />

        {/* Calendar Module */}
        <Route path="/calendar" element={<CalendarView />} />
        <Route path="/my-work" element={<MyWorkPage />} />

        {/* Quality Control Module */}
        <Route path="/quality-control" element={<QualityControlDashboard />} />
        <Route path="/quality-control/reports" element={<QualityReportsPage />} />
        <Route path="/quality-control/create" element={<RemountByParam Component={QualityControlForm} />} />
        <Route path="/quality-control/add" element={<Navigate to="/quality-control/create" replace />} />
        <Route path="/quality-control/edit/:id" element={<RemountByParam Component={QualityControlForm} />} />
        <Route path="/quality-control/view/:id" element={<QualityInspectionPreview />} />

        {/* Items Module (unified V2 flow) */}
        <Route path="/items" element={<ItemList />} />
        <Route
          path="/items/add"
          element={<Navigate to="/items?create=1" replace />}
        />
        <Route path="/items/view/:id" element={<ItemDetail />} />
        <Route path="/items/edit/:id" element={<ItemForm />} />

        {/* Items 2 alias / redirect (preserves any bookmarks or external links) */}
        <Route path="/items-v2" element={<Navigate to="/items" replace />} />
        <Route path="/items-v2/view/:id" element={<ItemDetail />} />

        {/* Inventory Module */}
        <Route path="/inventory" element={<InventoryList />} />
        <Route
          path="/inventory/add"
          element={<Navigate to="/inventory?create=1" replace />}
        />
        <Route path="/inventory/adjust" element={<InventoryForm />} />

        {/* Inventory 2 (strangler — v1 routes unchanged) */}
        <Route path="/inventory-v2" element={<InventoryListV2 />} />
        <Route
          path="/inventory-v2/add"
          element={<Navigate to="/inventory-v2?create=1" replace />}
        />
        <Route path="/inventory-v2/view/:id" element={<ItemDetailInventoryV2 />} />

        {/* Machine Chat Module */}
        <Route path="/chat" element={<MachineChat />} />

        {/* Employees Module */}
        <Route path="/employees" element={<EmployeeList />} />
        <Route path="/employees/attendance" element={<EmployeeAttendancePage />} />
        <Route path="/employees/hierarchy" element={<HierarchyPage />} />
        <Route path="/team" element={<TeamsPage />} />
        <Route path="/employees/:id" element={<EmployeeDetailPage />} />
        <Route
          path="/director/roadmap"
          element={
            <RequireRole roles={["director"]}>
              <RoadmapPage />
            </RequireRole>
          }
        />

        {/* Clock-In: normal page for logged-in admin/director; restriction only with kiosk_token */}
        <Route path="/clock-in" element={<ClockIn />} />
        {/* Deliberate tablet unlock — only place that issues kiosk_token */}
        <Route path="/kiosk" element={<Navigate to="/kiosk/unlock" replace />} />
        <Route path="/kiosk/unlock" element={<KioskUnlockPage />} />
        <Route path="/kiosk/*" element={<Navigate to="/kiosk/unlock" replace />} />

        {/* Integrations */}
        <Route path="/integrations" element={<IntegrationsPage />} />

        {/* Workflow Tags (admin) */}
        <Route
          path="/settings/tags"
          element={
            <RequireRole roles={["admin", "director"]}>
              <TagManagementPage />
            </RequireRole>
          }
        />
        <Route
          path="/settings/contract-review-template"
          element={
            <RequireRole roles={["admin", "director"]}>
              <ContractReviewTemplateBuilder />
            </RequireRole>
          }
        />

        {/* Machinist Portal Module */}
        <Route path="/machinist-portal" element={<MachinistLogin />} />
        <Route path="/machinist-portal/dashboard" element={<MachinistDashboard />} />
        <Route path="/machinist-portal/first-off" element={<MachinistFirstOffTab />} />
        <Route path="/machinist-portal/pending" element={<MachinistPending />} />
        <Route path="/machinist-portal/profile" element={<MachinistProfile />} />
        <Route path="/machinist-portal/calendar" element={<MachinistCalendar />} />
        <Route path="/machinist-portal/team" element={<TeamsPage machinistPortal />} />
        <Route path="/machinist-portal/chat" element={<MachineChat machinistPortal />} />
        <Route path="/machinist-portal/operations/:id" element={<MachinistJobOperation />} />
        <Route path="/machinist-portal/operation/:id" element={<MachinistJobOperation />} />

        {/* Legacy Module wrapper */}
        <Route path="/legacy" element={<LegacyWrapper />} />

        {/* Profile */}
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/settings/email-notifications" element={<EmailNotificationsPage />} />
        <Route path="/ai-chat/history" element={<AiChatHistoryPage />} />
        <Route
          path="/admin/ai-chat-logs"
          element={
            <RequireRole roles={["admin", "director"]}>
              <AiChatLogViewerPage />
            </RequireRole>
          }
        />
        <Route
          path="/app/admin/ai-chat-logs"
          element={
            <RequireRole roles={["admin", "director"]}>
              <AiChatLogViewerPage />
            </RequireRole>
          }
        />
        <Route path="/settings/setup" element={<SetupPage />} />
        <Route path="/settings/pdf-setup" element={<PdfSetupRedirect />} />
        <Route path="/pdf-setup" element={<PdfSetupRedirect />} />
        <Route path="/settings/toast-demo" element={<ToastDemoPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/mail/compose" element={<MailCompose />} />

        {/* Auth Modules */}
        <Route element={<AuthRouteShell />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/vendor-nda/:token" element={<VendorNdaPublicPage />} />

        {/* Visitor Logbook Module */}
        <Route path="/logbook" element={<VisitorLogbook />} />

        {/* Default Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      </Suspense>
    </TutorialProvider>
  );
}

const router = createBrowserRouter(
  [
    {
      path: "*",
      element: (
        <ChatAppWrapper>
          <KioskIsolationGuard>
            <NetworkSessionLock>
              <EmbedModeKeeper />
              <AppRoutes />
            </NetworkSessionLock>
          </KioskIsolationGuard>
        </ChatAppWrapper>
      ),
    }
  ],
  { basename: "/app" }
);
openPagesOnBoard(router);

function App() {
  return <RouterProvider router={router} />;
}

export default App;

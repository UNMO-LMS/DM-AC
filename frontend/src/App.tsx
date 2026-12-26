import { useState, useCallback, useEffect } from "react";
import { createBrowserRouter, RouterProvider, Routes, Route, Navigate, useParams, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { ChatAppWrapper } from "./components/chat/ChatAppWrapper";
import siLogoCollapsed from "./assets/si-logo-collapsed.png";
import { CustomerDashboard } from "./pages/customers/CustomerDashboard";
import { CustomerForm } from "./pages/customers/CustomerForm";
import { VendorDashboard } from "./pages/vendors/VendorDashboard";
import { VendorForm } from "./pages/vendors/VendorForm";
import { VendorNdaReviewPage } from "./pages/vendors/VendorNdaReviewPage";
import { VendorNdaPublicPage } from "./pages/vendorNda/VendorNdaPublicPage";
import { QuotationForm } from "./pages/quotations/QuotationForm";
import { QuotationDashboard } from "./pages/quotations/QuotationDashboard";
import { EstimationPage } from "./pages/estimation/EstimationPage";
import { EstimationSessionPage } from "./pages/estimation/EstimationSessionPage";
import { SalesOrderForm } from "./pages/salesOrders/SalesOrderForm";
import { SalesOrderDashboard } from "./pages/salesOrders/SalesOrderDashboard";
import { InvoiceDashboard } from "./pages/invoices/InvoiceDashboard";
import { PurchaseOrderForm } from "./pages/purchaseOrders/PurchaseOrderForm";
import { PurchaseOrderDashboard } from "./pages/purchaseOrders/PurchaseOrderDashboard";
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
import { DashboardOverview } from "./pages/dashboard/DashboardOverview";
import { RfqList } from "./pages/rfqs/RfqList";
import { RfqForm } from "./pages/rfqs/RfqForm";
import { GoodsReceivedList } from "./pages/goodsReceived/GoodsReceivedList";
import { GoodsReceivedForm } from "./pages/goodsReceived/GoodsReceivedForm";
import { PurchasePlanning } from "./pages/purchasePlanning/PurchasePlanning";
import { ContractList } from "./pages/contracts/ContractList";
import { ContractForm } from "./pages/contracts/ContractForm";
import { ContractReviewPreview } from "./pages/contracts/ContractReviewPreview";
import { JobList } from "./pages/jobs/JobList";
import { JobDetail } from "./pages/jobs/JobDetail";
import { JobNcrCreatePage } from "./pages/jobs/JobNcrCreatePage";
import { CreateStockJobPage } from "./pages/jobs/CreateStockJobPage";
import { Scheduling } from "./pages/scheduling/Scheduling";
import { MachineDetailPage } from "./pages/scheduling/MachineDetailPage";
import { MachineFormPage } from "./pages/scheduling/MachineFormPage";
import { ContractReviewTemplateBuilder } from "./pages/settings/ContractReviewTemplateBuilder";
import { RequireRole } from "./components/auth/RequireRole";
import { KioskIsolationGuard } from "./components/auth/KioskIsolationGuard";
import { NetworkSessionLock } from "./components/auth/NetworkSessionLock";
import { CalendarView } from "./pages/calendar/CalendarView";
import { QualityControlDashboard } from "./pages/qualityControl/QualityControlDashboard";
import { QualityControlForm } from "./pages/qualityControl/QualityControlForm";
import { QualityInspectionPreview } from "./pages/qualityControl/QualityInspectionPreview";
import { QualityReportsPage } from "./pages/qualityControl/QualityReportsPage";
import { ProfilePage } from "./pages/profile/ProfilePage";
import { ItemList } from "./pages/items/ItemList";
import { ItemForm } from "./pages/items/ItemForm";
import { ItemDetail } from "./pages/items/ItemDetail";
import { InventoryList } from "./pages/inventory/InventoryList";
import { InventoryForm } from "./pages/inventory/InventoryForm";
import { InventoryListV2 } from "./pages/inventory-v2/InventoryListV2";
import { ItemDetailInventoryV2 } from "./pages/inventory-v2/ItemDetailInventoryV2";
import { MachineChat } from "./pages/chat/MachineChat";
import { EmployeeList } from "./pages/employees/EmployeeList";
import { EmployeeAttendancePage } from "./pages/employees/EmployeeAttendancePage";
import { EmployeeDetailPage } from "./pages/employees/EmployeeDetailPage";
import { HierarchyPage } from "./pages/employees/HierarchyPage";
import { TeamsPage } from "./pages/team/TeamsPage";
import { RoadmapPage } from "./pages/director/RoadmapPage";
import { ClockIn } from "./pages/clockIn/ClockIn";
import { KioskUnlockPage } from "./pages/clockIn/KioskUnlockPage";
import { IntegrationsPage } from "./pages/integrations/IntegrationsPage";
import { TagManagementPage } from "./pages/settings/TagManagementPage";
import { MachinistLogin } from "./pages/machinistPortal/MachinistLogin";
import { MachinistDashboard } from "./pages/machinistPortal/MachinistDashboard";
import { MachinistJobOperation } from "./pages/machinistPortal/MachinistJobOperation";
import { MachinistPending } from "./pages/machinistPortal/MachinistPending";
import { MachinistProfile } from "./pages/machinistPortal/MachinistProfile";
import { MachinistCalendar } from "./pages/machinistPortal/MachinistCalendar";
import { MachinistFirstOffTab } from "./pages/machinistPortal/MachinistFirstOffTab";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { EmailNotificationsPage } from "./pages/settings/EmailNotificationsPage";
import { AiChatHistoryPage } from "./pages/ai/AiChatHistoryPage";
import { AiChatLogViewerPage } from "./pages/admin/AiChatLogViewerPage";
import { Login } from "./pages/login/Login";
import { Signup } from "./pages/signup/Signup";
import { VisitorLogbook } from "./pages/logbook/VisitorLogbook";
import { ForgotPassword } from "./pages/forgotPassword/ForgotPassword";
import { ResetPassword } from "./pages/resetPassword/ResetPassword";
import { SupportPage } from "./pages/support/SupportPage";
import { SetupPage, PdfSetupRedirect } from "./pages/settings/SetupPage";
import { ToastDemoPage } from "./pages/settings/ToastDemoPage";
import { flushPendingLoginSuccessToast } from "./lib/appToast";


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
      routeTitle("/vendors", "Vendors") ||
      routeTitle("/quotations/add", "Create Quotation") ||
      routeTitle("/quotations/edit", "Edit Quotation") ||
      routeTitle("/quotations", "Quotations") ||
      routeTitle("/estimation/session", "Estimation Session") ||
      routeTitle("/estimation", "Estimation") ||
      routeTitle("/sales-orders/add", "Create Sales Order") ||
      routeTitle("/sales-orders/edit", "Edit Sales Order") ||
      routeTitle("/sales-orders", "Sales Orders") ||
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
      routeTitle("/team", "Teams") ||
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
      <Routes>
        {/* Dashboard Overview */}
        <Route path="/dashboard" element={<DashboardOverview />} />

        {/* Customers Module */}
        <Route path="/customers" element={<CustomerDashboard />} />
        <Route path="/customers/list" element={<Navigate to="/customers" replace />} />
        <Route path="/customers/add" element={<RemountByParam Component={CustomerForm} />} />
        <Route path="/customers/edit/:id" element={<RemountByParam Component={CustomerForm} />} />

        {/* Vendors Module */}
        <Route path="/vendors" element={<VendorDashboard />} />
        <Route path="/vendors/list" element={<Navigate to="/vendors" replace />} />
        <Route path="/vendors/add" element={<RemountByParam Component={VendorForm} />} />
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

        {/* Auth Modules */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/vendor-nda/:token" element={<VendorNdaPublicPage />} />

        {/* Visitor Logbook Module */}
        <Route path="/logbook" element={<VisitorLogbook />} />

        {/* Default Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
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

function App() {
  return <RouterProvider router={router} />;
}

export default App;

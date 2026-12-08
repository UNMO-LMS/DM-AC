const getInitials = (name) => {
  if (!name) return "U";
  const parts = name.trim().split(" ");
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// Sidebar removed due to Shell Flip

const salesToggle = document.getElementById("salesToggle");
const salesMenu =
  document.getElementById("salesMenu") || document.querySelector("#salesToggle .submenu");
salesToggle?.addEventListener("click", () => {
  salesMenu?.classList.toggle("show");
});

const qualityToggle = document.getElementById("qualityToggle");
qualityToggle?.addEventListener("click", (e) => {
  e.stopPropagation();
  const qualityMenu = qualityToggle.querySelector(".submenu");
  if (qualityMenu) {
    qualityMenu.classList.toggle("show");
  }
});

const contractReviewToggle = document.getElementById("contractReviewToggle");
contractReviewToggle?.addEventListener("click", (e) => {
  e.stopPropagation();
  const crMenu = contractReviewToggle.querySelector(".submenu");
  if (crMenu) {
    crMenu.classList.toggle("show");
  }
});

const profileBlock = document.getElementById("profileBlock");
const profileMenu = document.getElementById("profileMenu");

profileBlock?.addEventListener("click", (e) => {
  e.stopPropagation();
  profileMenu?.classList.toggle("show");
});

document.addEventListener("click", (e) => {
  if (!profileBlock.contains(e.target)) profileMenu?.classList.remove("show");
});

const viewRoot = document.getElementById("view-root");
const pageTitle = document.getElementById("pageTitle");
const topSectionTitle = document.getElementById("topSectionTitle");

async function loadView(path, mergeCurrentParams = true, pushState = true) {
  if (window.__quotationDirty || window.__salesOrderDirty) {
    const shouldLeave = window.confirm("You have unsaved changes. Do you want to leave without saving?");
    if (!shouldLeave) return;
    window.__quotationDirty = false;
    window.__salesOrderDirty = false;
  }
  try {
    const res = await fetch(path, { cache: "no-cache" });
    const html = await res.text();
    const { titleText, controlsHTML, sectionTitle } = getViewControls(path);

    const viewUrl = new URL(path, window.location.origin);
    window.currentViewPath = path;
    window.currentViewUrl = viewUrl.toString();
    window.currentViewSearch = viewUrl.search;
    window.currentViewSearchParams = viewUrl.searchParams;

    // Get parameters from both the view URL and the current browser URL
    // This ensures parameters like 'id' and 'poId' are preserved on refresh
    window.currentViewQuery = {};
    viewUrl.searchParams.forEach((value, key) => {
      window.currentViewQuery[key] = value;
    });

    if (mergeCurrentParams) {
      // Also preserve parameters from current browser URL (non-resource identifiers)
      const currentBrowserUrl = new URL(window.location.href);
      currentBrowserUrl.searchParams.forEach((value, key) => {
        if (!window.currentViewQuery[key]) {
          window.currentViewQuery[key] = value;
        }
      });
    }
    if (path.includes("create-purchase-order")) {
      console.log("[loadView] create-purchase-order, currentViewQuery:", JSON.stringify(window.currentViewQuery), "mergeCurrentParams:", mergeCurrentParams);
    }

    if (pushState) {
      // Update URL to preserve view parameter and all other params on refresh
      const viewParam = getViewParamFromPath(path);
      const currentUrl = new URL(window.location.href);

      // Reset search params if we're not merging
      if (!mergeCurrentParams) {
        currentUrl.search = '';
      }

      currentUrl.searchParams.set('view', viewParam);
      // Preserve all query parameters (both from path and browser URL)
      Object.keys(window.currentViewQuery).forEach((key) => {
        if (key !== 'view') { // Don't overwrite the view param
          currentUrl.searchParams.set(key, window.currentViewQuery[key]);
        }
      });
      // Update URL without reloading
      const state = { internal: true, view: viewParam };
      window.history.pushState(state, "", currentUrl.toString());
    }

    viewRoot.innerHTML = `
      <div class="page-title">${titleText}</div>
      <div class="view-controls">${controlsHTML}</div>
      <div class="page-inner">${html}</div>
    `;
    viewRoot.classList.remove("view-fade-in");
    void viewRoot.offsetWidth;
    viewRoot.classList.add("view-fade-in");
    topSectionTitle.textContent = sectionTitle || "";

    // Run inline / src scripts from the fetched HTML *before* viewLoaded.
    // Dynamically inserted <script src> defaults to async; it may execute AFTER synchronous code,
    // so viewLoaded could fire before (e.g.) sales-order.js registers its listener → empty tables
    // until another navigation reloads scripts from cache. Await load + exec in order instead.
    const tempDivForScripts = document.createElement("div");
    tempDivForScripts.innerHTML = html;
    const snippetScripts = Array.from(tempDivForScripts.querySelectorAll("script"));
    for (const oldScript of snippetScripts) {
      await new Promise((resolve) => {
        const newScript = document.createElement("script");
        if (oldScript.src) {
          const sep = String(oldScript.src).includes("?") ? "&" : "?";
          newScript.src = `${oldScript.src}${sep}v=${Date.now()}`;
          newScript.async = false;
          newScript.onload = () => {
            try {
              newScript.remove();
            } catch (_) { }
            resolve();
          };
          newScript.onerror = () => {
            try {
              newScript.remove();
            } catch (_) { }
            resolve();
          };
          document.body.appendChild(newScript);
        } else {
          newScript.textContent = oldScript.textContent;
          document.body.appendChild(newScript);
          try {
            newScript.remove();
          } catch (_) { }
          resolve();
        }
      });
    }

    document.dispatchEvent(new CustomEvent("viewLoaded", { detail: { path } }));

    profileMenu?.classList.remove("show");

    if (path.includes("all-customers.html")) {
      setTimeout(() => {
        const fn = window.loadCustomers;
        if (typeof fn === "function") fn();
      }, 300);
    }
    if (path.includes("view-all-contract.html")) {
      setTimeout(() => {
        const fn = window.loadAllContracts;
        if (typeof fn === "function") {
          fn();
        }
      }, 300);
    }
    if (path.includes("view-items-inventory.html")) {
      setTimeout(() => {
        const fn = window.loadItems;
        if (typeof fn === "function") {
          fn();
        }
      }, 300);
    }
    if (path.includes("machine-chat.html")) {
      setTimeout(() => {
        const fn = window.initMachineChat;
        if (typeof fn === "function") fn();
      }, 300);
    }
  } catch (err) {
    console.error("Failed to load view:", err);
    viewRoot.innerHTML = `<p style="color:red;">Failed to load view.</p>`;
  }
}

function getViewControls(path) {
  let titleText = "";
  let controlsHTML = "";
  let sectionTitle = "";

  if (path.includes("add-customer.html")) {
    sectionTitle = "Customers";
    titleText = `<div style="width:100%; text-align:center;">New Customer Form</div>`;
  }

  if (path.includes("all-customers.html")) {
    sectionTitle = "Customers";
    titleText = "";
  }

  if (path.includes("add-vendor.html")) {
    sectionTitle = "Vendors";
    titleText = `<div style="width:100%; text-align:center;">New Vendor Form</div>`;
  }

  if (path.includes("edit-job.html")) {
    sectionTitle = "Jobs";
    titleText = `<div style="width:100%; text-align:center;">Edit Job</div>`;
  }

  if (path.includes("profile.html")) {
    sectionTitle = "Profile";
    titleText = `<div style="width:100%; text-align:center;">MY PROFILE</div>`;
  }

  if (path.includes("employees.html")) {
    sectionTitle = "Employees";
    titleText = `<div style="width:100%; text-align:center;">Employees & Roles</div>`;
  }

  if (path.includes("machine-chat.html")) {
    sectionTitle = "Chat";
    titleText = "";
  }

  if (path.includes("pages/quotation/create.html")) {
    sectionTitle = "Quotation";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }




  if (path.includes("pages/quotation/view.html")) {
    sectionTitle = "Quotations";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }

  if (path.includes("view-all-contract.html")) {
    sectionTitle = "Contracts";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }
  if (path.includes("add-new-contract.html")) {
    sectionTitle = "Contracts";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }
  if (path.includes("sales-order/view.html")) {
    sectionTitle = "Sales Orders";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }
  if (path.includes("sales-order/create.html")) {
    sectionTitle = "Sales Orders";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }

  // Purchase Orders
  if (path.includes("purchase-orders/create-purchase-order.html")) {
    sectionTitle = "Purchase Order";
    titleText = ``; // We render title in top header
    controlsHTML = `
      <button id="previewPurchaseOrderBtn" class="btn">Preview</button>
      <button id="createPurchaseOrderBtn" class="btn btn-primary">Create Purchase Order</button>
    `;
  }
  if (path.includes("purchase-orders/all-purchase-orders.html")) {
    sectionTitle = "Purchase Orders";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }
  if (path.includes("purchase-orders/rfq.html")) {
    sectionTitle = "Request for Quotation";
    titleText = ``;
    controlsHTML = ``;
  }
  if (path.includes("purchase-orders/all-rfqs.html")) {
    sectionTitle = "Requests for Quotation";
    titleText = ``;
    controlsHTML = ``;
  }
  if (path.includes("purchasing-planning.html")) {
    sectionTitle = "Purchase Planning";
    titleText = ``;
    controlsHTML = ``;
  }

  if (path.includes("view-all-jobs.html")) {
    sectionTitle = "Jobs";
    titleText = `<div style="width:100%; text-align:center;">New Vendor Form</div>`;
  }
  // Calendar view
  if (path.includes("calendar.html")) {
    sectionTitle = "Calendar";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;">Calendar</div>`;
  }

  // Items and Inventory view
  if (path.includes("view-items-inventory.html")) {
    const viewUrl = new URL(path, window.location.origin);
    const mode = (viewUrl.searchParams.get("mode") || "").toLowerCase();
    if (mode === "inventory") sectionTitle = "Inventory";
    else if (mode === "items") sectionTitle = "Items";
    else sectionTitle = "Items & Inventory";
    titleText = `<div style="width:100%; text-align:center; font-family:Nunito; font-weight:700; font-size:26px; color:#0D0D0D;"></div>`;
  }

  // Item Detail view
  if (path.includes("item-detail.html")) {
    const viewUrl = new URL(path, window.location.origin);
    const from = (viewUrl.searchParams.get("from") || "").toLowerCase();
    if (from === "inventory") sectionTitle = "Inventory";
    else if (from === "items") sectionTitle = "Items";
    else sectionTitle = "Items & Inventory";
    titleText = ``;
  }

  if (path.includes("machine-detail.html")) {
    sectionTitle = "Machines";
    titleText = ``;
  }

  // Quality Control views
  if (path.includes("quality-control/quality-dashboard.html")) {
    sectionTitle = "Quality Control";
    titleText = ``;
  }
  if (path.includes("quality-control/all-inspections.html")) {
    sectionTitle = "Quality Control";
    titleText = ``;
  }
  if (path.includes("quality-control/create-inspection.html")) {
    sectionTitle = "Quality Control";
    titleText = ``;
  }
  if (path.includes("quality-control/inspection-details.html")) {
    sectionTitle = "Quality Control";
    titleText = ``;
  }
  if (path.includes("quality-control/quality-reports.html")) {
    sectionTitle = "Quality Control";
    titleText = ``;
  }
  // --- END OF ADDITION ---

  return { titleText, controlsHTML, sectionTitle };
}

function bindSidebarNav() {
  // For both submenu and sub-submenu items, and regular menu items
  document.querySelectorAll(".submenu-item[data-view], .sub-submenu-item[data-view], .menu-item a[data-view]").forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const viewPath = item.getAttribute("data-view");
      const fullReload = item.getAttribute("data-full-reload") === "1";
      const href = item.getAttribute("href");

      if (fullReload && href) {
        // Full page reload to guarantee clean state (clears slug, prevents stale id)
        window.location.href = href;
        return;
      }

      if (viewPath) {
        // Pass false to mergeCurrentParams to clear irrelevant query params (like id=...)
        loadView(viewPath, false);
      }

      // ✅ Auto-close menus when clicked (optional)
      document.querySelectorAll(".menu-item.has-submenu").forEach(menu => menu.classList.remove("active"));
      document.querySelectorAll(".submenu-item.has-submenu").forEach(sub => sub.classList.remove("active"));
    });
  });
}


function bindProfileDropdownNav() {
  document.querySelectorAll(".profile-menu-item").forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const viewPath = item.getAttribute("data-view");
      if (viewPath) loadView(viewPath, false);
      profileMenu?.classList.remove("show");
    });
  });
}

(async () => {
  try {
    const res = await fetch("/api/dashboard-data", { credentials: "include" });
    if (!res.ok) {
      const redirect = encodeURIComponent(window.location.href);
      window.location.href = `/login/index.html?redirect=${redirect}`;
      return;
    }
    const data = await res.json();

    if (!data.ok) {
      const redirect = encodeURIComponent(window.location.href);
      window.location.href = `/login/index.html?redirect=${redirect}`;

      return;
    }
    window.currentUser = data.user;
    window.currentUserId = data.user?.id;
    window.currentUserRole = data.user.role || "admin";
    const sidebarUserName = document.getElementById("sidebarUserName");
    if (sidebarUserName) sidebarUserName.textContent = data.user.fullName;
    if (data.user.role === "accountant" && !urlParams.get("view")) {
      loadView("pages/quotation/view.html", false, false);
    }
    const initials = data.user.fullName.split(" ").map((w) => w[0]).join("").toUpperCase();
    const initialsAvatar = document.querySelector(".initials-avatar");
    if (initialsAvatar) initialsAvatar.textContent = initials;
    const colors = ["#E8F5E9", "#FCE4EC", "#E3F2FD", "#FFF3E0", "#EDE7F6"];
    if (initialsAvatar)
      initialsAvatar.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];

    // after we know user is authenticated, load notifications
    initNotifications();
    // Machinist dual-role header (Become a machinist / Login as machinist)
    initMachinistHeader(data);
    initBecomeMachinistModal();
  } catch {
    const redirect = encodeURIComponent(window.location.href);
    window.location.href = `/login/index.html?redirect=${redirect}`;
  }
})();

function initMachinistHeader(data) {
  const wrap = document.getElementById("machinistHeaderWrap");
  const becomeBtn = document.getElementById("becomeMachinistBtn");
  const pendingSpan = document.getElementById("machinistPendingSpan");
  const loginBtn = document.getElementById("loginAsMachinistBtn");
  if (!wrap || !data.user) return;
  const role = data.user.role || "";
  const isAdminOrDirector = role === "admin" || role === "director";
  const alsoApproved = !!data.user.alsoMachinistApproved;
  const pending = !!data.machinistRequestPending;
  if (!isAdminOrDirector) {
    wrap.style.display = "none";
    return;
  }
  wrap.style.display = "flex";
  becomeBtn.style.display = alsoApproved || pending ? "none" : "inline-block";
  pendingSpan.style.display = pending ? "inline" : "none";
  loginBtn.style.display = alsoApproved ? "inline-block" : "none";
  loginBtn.onclick = () => window.open("/dashboard/machinist-portal/dashboard.html", "_blank", "noopener,noreferrer");
}

function initBecomeMachinistModal() {
  const modal = document.getElementById("becomeMachinistModal");
  const backdrop = modal?.querySelector(".become-machinist-modal-backdrop");
  const form = document.getElementById("becomeMachinistForm");
  const cancelBtn = document.getElementById("becomeMachinistCancel");
  const submitBtn = document.getElementById("becomeMachinistSubmit");
  const machinesSelect = document.getElementById("becomeMachinistMachines");
  const becomeBtn = document.getElementById("becomeMachinistBtn");
  if (!modal || !form || !becomeBtn) return;

  becomeBtn.addEventListener("click", async () => {
    modal.style.display = "flex";
    form.reset();
    try {
      const res = await fetch("/api/machines/all", { credentials: "include" });
      const data = await res.json();
      const list = (data.machines || data) || [];
      machinesSelect.innerHTML = "";
      list.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = m.name || m.machineType || "Machine " + m.id;
        machinesSelect.appendChild(opt);
      });
    } catch (e) {
      console.error("Load machines for become-machinist:", e);
    }
  });

  function closeModal() {
    modal.style.display = "none";
  }
  backdrop?.addEventListener("click", closeModal);
  cancelBtn?.addEventListener("click", closeModal);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = document.getElementById("becomeMachinistPassword").value.trim();
    const pin = document.getElementById("becomeMachinistPin").value.trim();
    const selected = Array.from(machinesSelect.selectedOptions).map((o) => parseInt(o.value, 10)).filter((n) => !isNaN(n));
    if (!password || !pin || pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      alert("Please enter your password and a 4–6 digit PIN.");
      return;
    }
    if (selected.length === 0) {
      alert("Please select at least one machine.");
      return;
    }
    submitBtn.disabled = true;
    try {
      const res = await fetch("/api/auth/become-machinist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password, pin, machineIds: selected }),
      });
      const data = await res.json();
      if (data.ok) {
        closeModal();
        alert(data.message || "Request submitted. A director will approve.");
        window.location.reload();
      } else {
        alert(data.message || "Request failed.");
      }
    } catch (err) {
      alert("Request failed. Try again.");
    } finally {
      submitBtn.disabled = false;
    }
  });
}

async function doLogout() {
  const confirmLogout = confirm("Are you sure you want to log out?");
  if (!confirmLogout) return;
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
  } catch { }
  window.location.href = "/login/index.html";
}
document.getElementById("logoutLink")?.addEventListener("click", doLogout);

window.addEventListener("pageshow", (e) => {
  if (e.persisted) window.location.reload();
});

setInterval(async () => {
  try {
    const res = await fetch("/api/dashboard-data", { credentials: "include" });
    if (!res.ok) window.location.href = "/login/index.html";
  } catch {
    window.location.href = "/login/index.html";
  }
}, 300000);


window.addEventListener("popstate", (event) => {
  if (event.state && event.state.internal) {
    if (event.state.root) {
      // User hit the root trap (Back from landing page)
      const confirmLogout = confirm("Are you sure you want to log out?");
      if (confirmLogout) {
        fetch("/api/auth/logout", { method: "POST", credentials: "include" })
          .finally(() => window.location.href = "/login/index.html");
      } else {
        // User cancelled. We are at Root. We need to go forward to a Working state to re-arm the trap.
        // We push the current view back onto the stack.
        const viewParam = event.state.view;
        const workingState = { internal: true, view: viewParam };
        window.history.pushState(workingState, "", window.location.href);
      }
    } else {
      // Normal internal navigation (Back to a previous internal page)
      const viewParam = event.state.view;
      const path = getViewPath(viewParam);
      if (path) {
        loadView(path, false, false);
      }
    }
  } else {
    // Fallback for unknown states - treat as external/root
    // This might happen if history runs out?
    const confirmLogout = confirm("Are you sure you want to log out?");
    if (confirmLogout) {
      window.location.href = "/login/index.html";
    } else {
      // Restore trap
      const currentPath = window.currentViewPath || "views/all-customers.html";
      const viewParam = getViewParamFromPath(currentPath);
      const state = { internal: true, view: viewParam };
      window.history.pushState(state, "", window.location.href);
    }
  }
});


document.querySelectorAll(".submenu-item.has-submenu").forEach(item => {
  item.addEventListener("click", (e) => {
    e.stopPropagation();
    item.classList.toggle("active");
  });
});

document.querySelectorAll(".menu-item.has-submenu").forEach(menu => {
  menu.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.classList.toggle("active");
  });
});


bindSidebarNav();
bindProfileDropdownNav();
viewRoot.innerHTML = "";

const urlParams = new URLSearchParams(window.location.search);
const viewFromUrl = urlParams.get('view');

// Map view parameter to actual file path
function getViewPath(viewParam) {
  if (!viewParam) return "views/all-customers.html";

  const decodedParam = (() => {
    try {
      return decodeURIComponent(viewParam);
    } catch {
      return viewParam;
    }
  })();

  const [rawBase, rawQuery] = decodedParam.split("?");
  const baseParam = rawBase.replace(/^views\//, "");
  const querySuffix = rawQuery ? `?${rawQuery}` : "";

  // Map view parameters to actual file paths
  const viewMap = {
    'items': 'view-items-inventory.html?mode=items',
    'inventory': 'view-items-inventory.html?mode=inventory',
    'items-inventory': 'view-items-inventory.html',
    'bom-management': 'bom-management.html',
    'purchasing-planning': 'purchasing-planning.html',
    'create-purchase-order': 'purchase-orders/create-purchase-order.html',
    'rfq': 'purchase-orders/rfq.html',
    'all-rfqs': 'purchase-orders/all-rfqs.html',
    'edit-job': 'edit-job.html',
    'job-traveler-preview': 'job-traveler-preview.html',
    'view-all-jobs': 'view-all-jobs.html',
    'create-sales-order': 'pages/sales-order/create.html',
    'all-sales-order': 'pages/sales-order/view.html',
    'create-quotation': 'pages/quotation/create.html',
    'all-quotations': 'pages/quotation/view.html',
    'all-purchase-orders': 'purchase-orders/all-purchase-orders.html',
    'quality-dashboard': 'quality-control/quality-dashboard.html',
    'all-inspections': 'quality-control/all-inspections.html',
    'create-inspection': 'quality-control/create-inspection.html',
    'inspection-details': 'quality-control/inspection-details.html',
    'quality-reports': 'quality-control/quality-reports.html',
    'machine-detail': 'machine-detail.html',
    'goods-receipts': 'purchase-orders/goods-receipts.html',
    'employees': 'employees.html',
    'machine-chat': 'machine-chat.html',
    // Add more mappings as needed
  };

  // Check if there's a mapping, otherwise use the parameter directly
  if (baseParam.endsWith('.html')) {
    if (baseParam.startsWith('pages/')) return `${baseParam}${querySuffix}`;
    return `views/${baseParam}${querySuffix}`;
  }

  const fileName = viewMap[baseParam] || `${baseParam}.html`;
  if (fileName.startsWith('pages/')) return `${fileName}${querySuffix}`;
  return `views/${fileName}${querySuffix}`;
}

// Map file path to view parameter
function getViewParamFromPath(path) {
  const basePath = path.split("?")[0].split("#")[0];
  // Remove 'views/' prefix if present
  const cleanPath = basePath.replace(/^views\//, '');

  // Map file paths to view parameters
  const pathMap = {
    'view-items-inventory.html': 'items-inventory',
    'bom-management.html': 'bom-management',
    'purchasing-planning.html': 'purchasing-planning',
    'purchase-orders/create-purchase-order.html': 'create-purchase-order',
    'purchase-orders/rfq.html': 'rfq',
    'purchase-orders/all-rfqs.html': 'all-rfqs',
    'edit-job.html': 'edit-job',
    'view-all-jobs.html': 'view-all-jobs',
    'pages/sales-order/create.html': 'create-sales-order',
    'pages/sales-order/view.html': 'all-sales-order',
    'pages/quotation/create.html': 'create-quotation',
    'pages/quotation/view.html': 'all-quotations',
    'purchase-orders/all-purchase-orders.html': 'all-purchase-orders',
    'all-customers.html': 'all-customers',
    'calendar.html': 'calendar',
    'quality-control/quality-dashboard.html': 'quality-dashboard',
    'quality-control/all-inspections.html': 'all-inspections',
    'quality-control/create-inspection.html': 'create-inspection',
    'quality-control/inspection-details.html': 'inspection-details',
    'quality-control/quality-reports.html': 'quality-reports',
    'quality-control/quality-reports.html': 'quality-reports',
    'machine-detail.html': 'machine-detail',
    'purchase-orders/goods-receipts.html': 'goods-receipts',
    'employees.html': 'employees',
    'machine-chat.html': 'machine-chat',
    // Add more mappings as needed
  };

  // Items/Inventory with mode
  if (cleanPath === 'view-items-inventory.html') {
    const viewUrl = new URL(path, window.location.origin);
    const mode = (viewUrl.searchParams.get('mode') || '').toLowerCase();
    if (mode === 'items') return 'items';
    if (mode === 'inventory') return 'inventory';
  }

  // Check if there's a mapping
  if (pathMap[cleanPath]) {
    return pathMap[cleanPath];
  }

  // Try to extract from path (e.g., 'purchase-orders/create-purchase-order.html' -> 'purchase-orders/create-purchase-order')
  const withoutExt = cleanPath.replace(/\.html$/, '');
  return withoutExt;
}

let initialView;
if (viewFromUrl) {
  initialView = getViewPath(viewFromUrl);
} else {
  initialView = "views/all-customers.html";
}

// Load initial view WITHOUT pushing state (we manage stack manually below)
loadView(initialView, true, false);

// Initialize History Stack Logic
const currentState = window.history.state;
const initialViewParam = getViewParamFromPath(initialView);

if (!currentState || !currentState.internal) {
  // Case A: Fresh Load (e.g. from Login). Stack: [Login] -> [Dashboard(Current)]
  // We want: [Login] -> [Dashboard(Root/Trap)] -> [Dashboard(Working)]

  // 1. Replace current entry with Root Trap
  const rootState = { internal: true, view: initialViewParam, root: true };
  window.history.replaceState(rootState, "", window.location.href);

  // 2. Push Working State
  const workingState = { internal: true, view: initialViewParam };
  window.history.pushState(workingState, "", window.location.href);

} else if (currentState.internal && currentState.root) {
  // Case B: Reloaded at Root Trap. Stack: ... -> [Root(Current)]
  // We want: ... -> [Root] -> [Working]
  const workingState = { internal: true, view: initialViewParam };
  window.history.pushState(workingState, "", window.location.href);

}
// Case C: Reloaded at Working State. Stack: ... -> [Root] -> [Working(Current)]. Do nothing.


// ======================
// Notifications (header)
// ======================
async function fetchNotifications() {
  try {
    const res = await fetch("/api/notifications", { credentials: "include" });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.ok) return null;
    return data;
  } catch {
    return null;
  }
}

async function markNotificationsRead(ids, markAll = false) {
  try {
    await fetch("/api/notifications/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(markAll ? { all: true } : { ids }),
    });
  } catch {
    // ignore
  }
}

async function initNotifications() {
  const bell = document.getElementById("notifBell");
  const badge = document.getElementById("notifBadge");
  const dropdown = document.getElementById("notifDropdown");
  const listEl = document.getElementById("notifList");
  const markAllBtn = document.getElementById("notifMarkAllBtn");
  if (!bell || !badge || !dropdown || !listEl) return;

  let notifications = [];

  function renderList() {
    if (!notifications.length) {
      listEl.innerHTML = `<div class="notif-empty">No notifications</div>`;
    } else {
      listEl.innerHTML = notifications
        .map((n) => {
          const time = new Date(n.createdAt).toLocaleString();
          const unreadClass = n.isRead ? "" : "unread";
          const icon = n.icon || "🔔";
          return `<div class="notif-item ${unreadClass}" data-id="${n.id}">
              <div class="notif-icon-circle">${icon}</div>
              <div class="notif-content">
                <div class="notif-message">${n.message}</div>
                <div class="notif-meta">${time}</div>
              </div>
            </div>`;
        })
        .join("");

      listEl.querySelectorAll(".notif-item").forEach((item) => {
        item.addEventListener("click", async () => {
          const id = Number(item.getAttribute("data-id"));
          const n = notifications.find((x) => x.id === id);
          if (!n) return;
          item.classList.remove("unread");
          n.isRead = true;
          await markNotificationsRead([id]);

          // Prefer server-computed deep link when available
          if (n.actionUrl) {
            window.location.href = n.actionUrl;
            return;
          }

          // if notification points to a calendar event, open it
          if (n.meta && n.meta.eventId) {
            const url = new URL(window.location.origin + "/dashboard/index.html");
            url.searchParams.set("view", "calendar");
            url.searchParams.set("eventId", String(n.meta.eventId));
            window.location.href = url.toString();
            return;
          }

          if (n.meta && (n.meta.quotationId || n.meta.salesOrderId)) {
            const targetId = n.meta.quotationId ? String(n.meta.quotationId) : String(n.meta.salesOrderId);
            const targetView = n.meta.quotationId ? 'create-quotation' : 'create-sales-order';

            const currentParams = new URLSearchParams(window.location.search);
            const currentView = currentParams.get('view');
            const currentId = currentParams.get('id');

            // If already on the page, just highlight
            if (currentView === targetView && currentId === targetId) {
              if (n.meta.commentId) {
                window.dispatchEvent(new CustomEvent('dashboard:highlight-note', { detail: { noteId: n.meta.commentId } }));
              }
              updateBadge();
              return;
            }

            const url = new URL(window.location.origin + "/dashboard/index.html");
            url.searchParams.set("view", targetView);
            url.searchParams.set("id", targetId);

            if (n.meta.commentId) {
              url.searchParams.set("noteId", String(n.meta.commentId));
            }
            window.location.href = url.toString();
            return;
          }

          // Purchase Orders
          const purchaseOrderId = n.meta && (n.meta.purchaseOrderId ?? n.meta.poId);
          if (purchaseOrderId) {
            const url = new URL(window.location.origin + "/dashboard/index.html");
            url.searchParams.set("view", "purchase-orders/create-purchase-order");
            url.searchParams.set("id", String(purchaseOrderId));
            window.location.href = url.toString();
            return;
          }

          // Items / Inventory
          if (n.meta && n.meta.itemId) {
            const url = new URL(window.location.origin + "/dashboard/index.html");
            url.searchParams.set("view", "items/add-item");
            url.searchParams.set("id", String(n.meta.itemId));
            window.location.href = url.toString();
            return;
          }

          if (n.type === "machine_chat" && n.meta && n.meta.roomId) {
            const url = new URL(window.location.href);
            if (url.searchParams.get("view") !== "machine-chat") {
              url.searchParams.set("view", "machine-chat");
              url.searchParams.set("roomId", String(n.meta.roomId));
              window.location.href = url.toString();
            } else if (typeof window.selectMachineChatRoom === "function") {
              window.selectMachineChatRoom(n.meta.roomId);
            }
            updateBadge();
            return;
          }

          updateBadge();
        });
      });
    }
    updateBadge();
  }

  function updateBadge() {
    const unread = notifications.filter((n) => !n.isRead).length;
    if (unread > 0) {
      badge.style.display = "flex";
      badge.textContent = unread > 9 ? "9+" : String(unread);
    } else {
      badge.style.display = "none";
    }
  }

  const popupStoreKey = "notif_popup_shown_global";
  const shownPopupIds = new Set(JSON.parse(localStorage.getItem(popupStoreKey) || "[]"));

  function shouldShowJobPopup() {
    const view = new URLSearchParams(window.location.search).get("view") || "";
    const v = view.toLowerCase();
    return v.includes("job") || v.includes("jobs") || v.includes("production") || v.includes("scheduling");
  }

  /**
   * After user clicks OK on "All Operations Complete", ask if any tools/other items were destroyed.
   * If Yes, show list with Usable/Destroyed per item; only items marked Destroyed are deducted from inventory.
   */
  async function showToolDestroyedPromptForJob(jobId) {
    if (!jobId || typeof Swal === "undefined") return;
    try {
      const res = await fetch(`/api/jobs/${jobId}`, { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data) return;
      const breakdown = data.component_breakdown || [];
      const cat = (c) => (c.itemCategory || c.item_category || "").trim();
      const toolsAndOther = breakdown.filter((c) => cat(c) !== "Raw Material");
      if (toolsAndOther.length === 0) return;

      const yesNo = await Swal.fire({
        title: "Record tool condition",
        html: "<p>Mark which tools or other items were destroyed (deducted) or still usable (returned to inventory).</p>",
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Record condition",
        cancelButtonText: "Skip",
        confirmButtonColor: "#10B981",
        cancelButtonColor: "#6b7280",
      });
      if (!yesNo.isConfirmed) return;

      const conditions = toolsAndOther.map((c) => ({ ...c, condition: "usable" }));
      const rows = conditions
        .map(
          (c) => `
        <div style="display: flex; align-items: center; gap: 16px; padding: 10px 0; border-bottom: 1px solid #e5e7eb;">
          <div style="flex: 1;">
            <strong>${(c.componentItemName || "Item").replace(/</g, "&lt;")}</strong>
            <span style="color: #6b7280; font-size: 12px; margin-left: 8px;">${c.requiredQuantity || 1} ${c.unitOfMeasure || "pcs"}</span>
          </div>
          <div style="display: flex; gap: 12px;">
            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
              <input type="radio" name="tc-${c.componentItemId}" value="usable" checked>
              <span style="color: #059669;">✔ Still usable</span>
            </label>
            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
              <input type="radio" name="tc-${c.componentItemId}" value="damaged">
              <span style="color: #dc2626;">❌ Destroyed</span>
            </label>
          </div>
        </div>`
        )
        .join("");

      const result = await Swal.fire({
        title: "Mark destroyed items",
        html: `<p style="margin-bottom: 16px;">Select which items were destroyed (they will be deducted from inventory).</p><div style="text-align: left; max-height: 300px; overflow-y: auto;">${rows}</div>`,
        showCancelButton: true,
        confirmButtonText: "Confirm & deduct",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#10B981",
        cancelButtonColor: "#6b7280",
        preConfirm: () => {
          const out = [];
          for (const c of conditions) {
            const radio = document.querySelector(`input[name="tc-${c.componentItemId}"]:checked`);
            const cond = radio ? radio.value : "usable";
            out.push({ componentItemId: c.componentItemId, requiredQuantity: c.requiredQuantity || 1, condition: cond });
          }
          return out;
        },
      });

      if (!result.isConfirmed || !result.value) return;
      const toolConditions = result.value;
      const tcRes = await fetch(`/api/jobs/${jobId}/tool-condition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolConditions }),
        credentials: "include",
      });
      const tcData = await tcRes.json();
      if (!tcRes.ok || !tcData.ok) {
        Swal.fire("Error", tcData.message || "Failed to update inventory", "error");
        return;
      }
      const damagedItems = tcData.damagedItems || [];
      const returnedItems = tcData.returnedItems || [];
      const parts = [];
      if (returnedItems.length > 0) {
        parts.push(`Returned to inventory: ${returnedItems.map((r) => r.componentItemName).join(", ")}`);
      }
      if (damagedItems.length > 0) {
        parts.push(`Deducted (destroyed): ${damagedItems.map((d) => d.componentItemName).join(", ")}`);
      }
      const msg = parts.length > 0 ? parts.join(". ") : "Tool condition recorded.";
      await Swal.fire("Done", msg, "success");
    } catch (err) {
      console.error("Tool destroyed prompt error:", err);
    }
  }

  async function refresh() {
    const data = await fetchNotifications();
    if (!data) return;
    notifications = data.notifications || [];
    renderList();
    // Show popup for "all operations complete" notifications
    notifications.forEach((n) => {
      if (!shouldShowJobPopup()) return;
      if (n.meta?.show_popup && n.meta?.action === "all_operations_complete" && !shownPopupIds.has(n.id)) {
        shownPopupIds.add(n.id);
        localStorage.setItem(popupStoreKey, JSON.stringify([...shownPopupIds]));
        const msg = n.message || `All operations for this job have been completed. ${n.meta.produced_qty ?? 0} units have been produced.`;
        if (typeof Swal !== "undefined") {
          Swal.fire({ title: "Job Completed", text: msg, icon: "success", confirmButtonText: "OK" });
        } else {
          alert(msg);
        }
      }
    });
  }

  bell.addEventListener("click", async (e) => {
    e.stopPropagation();
    const isOpen = dropdown.classList.toggle("show");
    if (isOpen && !notifications.length) {
      await refresh();
    }
  });

  document.addEventListener("click", () => dropdown.classList.remove("show"));

  if (markAllBtn) {
    markAllBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      notifications.forEach((n) => (n.isRead = true));
      renderList();
      await markNotificationsRead([], true);
    });
  }

  // initial fetch in background
  refresh();
  // periodic refresh (30s for near real-time job status notifications)
  setInterval(refresh, 30000);
}

// ======================
// Machine Chat Unread Polling
// ======================
async function pollChatUnreadCount() {
  try {
    const res = await fetch("/api/machine-chat/rooms", { credentials: "include" });
    if (!res.ok) return;
    const data = await res.json();
    if (!data.rooms) return;

    // Sum unread messages across all rooms
    const totalUnread = data.rooms.reduce((acc, room) => acc + (room.unreadCount > 0 ? room.unreadCount : 0), 0);

    // Update dashboard sidebars
    const standardBadge = document.getElementById("sidebarChatUnreadBadge");
    const machinistBadge = document.getElementById("machinistSidebarChatUnreadBadge");

    if (standardBadge) {
      if (totalUnread > 0) {
        standardBadge.classList.remove("hidden");
        standardBadge.textContent = totalUnread > 99 ? "99+" : totalUnread;
      } else {
        standardBadge.classList.add("hidden");
      }
    }

    if (machinistBadge) {
      if (totalUnread > 0) {
        machinistBadge.classList.remove("hidden");
        machinistBadge.textContent = totalUnread > 99 ? "99+" : totalUnread;
      } else {
        machinistBadge.classList.add("hidden");
      }
    }
  } catch (err) {
    // silently fail
  }
}

// Check on load and then every 1 second
pollChatUnreadCount();
setInterval(pollChatUnreadCount, 1000);


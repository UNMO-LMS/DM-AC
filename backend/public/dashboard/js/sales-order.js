(function () {
  // --- GLOBAL CLEANUP (script is re-injected on each view load) ---
  try {
    if (typeof window.__salesOrderScriptCleanup === 'function') {
      window.__salesOrderScriptCleanup();
    }
  } catch (_) { }
  const __soCleanupFns = [];
  const onGlobal = (target, event, handler, options) => {
    if (!target || !target.addEventListener) return;
    target.addEventListener(event, handler, options);
    __soCleanupFns.push(() => {
      try { target.removeEventListener(event, handler, options); } catch (_) { }
    });
  };
  window.__salesOrderScriptCleanup = () => {
    while (__soCleanupFns.length) {
      const fn = __soCleanupFns.pop();
      try { fn && fn(); } catch (_) { }
    }
  };

  let __bootInProgress = false;
  let __bootQueued = false;
  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function loadComponent(el) {
    const src = el.getAttribute('data-src');
    if (!src) return;
    const res = await fetch(src, { cache: 'no-cache' });
    const html = await res.text();
    const temp = document.createElement('div');
    temp.innerHTML = html;
    el.innerHTML = temp.innerHTML;
    const scripts = temp.querySelectorAll('script');
    scripts.forEach((oldScript) => {
      const newScript = document.createElement('script');
      if (oldScript.src) {
        newScript.src = oldScript.src + '?v=' + Date.now();
      } else {
        newScript.textContent = oldScript.textContent;
      }
      document.body.appendChild(newScript);
      document.body.removeChild(newScript);
    });
  }

  async function loadSalesOrderComponents(root) {
    const targets = Array.from(root.querySelectorAll('[data-component]'));
    for (const el of targets) {
      await loadComponent(el);
    }
  }

  function bindSectionToggles(root) {
    root.querySelectorAll('[data-toggle]').forEach((toggle) => {
      toggle.addEventListener('click', () => {
        const key = toggle.getAttribute('data-toggle');
        const section = root.querySelector(`[data-section="${key}"]`);
        if (section) section.classList.toggle('hidden');
      });
    });
  }

  function initCreateSalesOrder() {
    const root = document.getElementById('salesOrderCreateRoot');
    if (!root) return;

    // --- CLEANUP (prevents duplicate global handlers across view reloads) ---
    const __soCreateInstanceId = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
    window.__salesOrderCreateActiveInstanceId = __soCreateInstanceId;
    const isActiveInstance = () => window.__salesOrderCreateActiveInstanceId === __soCreateInstanceId;

    try {
      if (typeof window.__salesOrderCreateCleanup === 'function') {
        window.__salesOrderCreateCleanup();
      }
    } catch (_) { }
    const __soCreateCleanupFns = [];
    const on = (target, event, handler, options) => {
      if (!target || !target.addEventListener) return;
      target.addEventListener(event, handler, options);
      __soCreateCleanupFns.push(() => {
        try { target.removeEventListener(event, handler, options); } catch (_) { }
      });
    };
    window.__salesOrderCreateCleanup = () => {
      while (__soCreateCleanupFns.length) {
        const fn = __soCreateCleanupFns.pop();
        try { fn && fn(); } catch (_) { }
      }
    };

    let summaryItems = [];
    let additionalCosts = []; // e.g. Carriage – not catalog items, shown in separate section
    let jobsIndex = {};
    let currentFiles = [];
    let windowUser = null;
    let salesOrderComments = [];
    let selectedCustomerId = null;
    let cachedSalesOrderNumber = null;
    let initialCustomerId = null;
    let selectedCustomerEmail = null;
    let initialCustomerEmail = null;
    let lastCreatedSalesOrderId = null;
    let activeSummaryIndex = null;
    let selectedForJob = null;
    let pendingNoteAttachment = null;
    let salesOrderPageInitialized = false;
    let isEditMode = false;
    let internalNotesApi = null;
    const lineItemAttachmentCache = new Map();
    const itemCatalogCache = new Map();
    let salesOrderPreviewPopover = null;
    let previewHideTimer = null;
    let draftSalesOrderNumber = null;
    let isFromQuotation = false;
    let missingJobsPromptLock = false;
    let stockAvailablePromptLock = false;

    if (window.__salesOrderDirty === undefined) window.__salesOrderDirty = false;
    if (window.__salesOrderSuppressDirty === undefined) window.__salesOrderSuppressDirty = false;

    function $(id) { return document.getElementById(id); }
    


    function isSalesOrderPageActive() {
      return Boolean(document.getElementById('createSalesOrderBtn'));
    }

    function markDirty() {
      if (window.__salesOrderSuppressDirty) return;
      if (!isSalesOrderPageActive()) return;
      window.__salesOrderDirty = true;
    }

    function resetDirty() {
      window.__salesOrderDirty = false;
    }

    if (!window.__salesOrderBeforeUnloadBound) {
      window.addEventListener('beforeunload', (e) => {
        if (!window.__salesOrderDirty || !isSalesOrderPageActive()) return;
        e.preventDefault();
        e.returnValue = 'Are you sure you want to reload? Your unsaved changes will be lost.';
        return e.returnValue;
      });
      window.__salesOrderBeforeUnloadBound = true;
    }

    function formatMoney(value) {
      const num = Number(String(value).replace(/[^0-9.]/g, '')) || 0;
      return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(num);
    }

    function toInputDate(value) {
      if (!value) return '';
      if (value.includes('T')) return value.split('T')[0];
      return value;
    }

    let timelineAutoUpdating = false;
    let timelineListenersBound = false;
    const timelineManual = { ship: false, prod: false };

    function resetTimelineManualFlags() {
      timelineManual.ship = false;
      timelineManual.prod = false;
    }

    function parseInputDate(value) {
      if (!value) return null;
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatInputDate(date) {
      return date.toISOString().split('T')[0];
    }

    function addDays(date, days) {
      const next = new Date(date);
      next.setDate(next.getDate() + days);
      return next;
    }

    function setTimelineInputValue(input, value) {
      if (!input) return;
      timelineAutoUpdating = true;
      input.value = value;
      timelineAutoUpdating = false;
    }

    function applyTimelineAutoDates() {
      const deliveryInput = $('itlDelivery');
      const shipInput = $('itlShip');
      const prodInput = $('itlProd');
      if (!deliveryInput || !shipInput || !prodInput) return;

      const deliveryDate = parseInputDate(deliveryInput.value);
      if (!deliveryDate) return;

      if (!timelineManual.ship) {
        const shipDate = addDays(deliveryDate, -2);
        setTimelineInputValue(shipInput, formatInputDate(shipDate));
      }

      if (!timelineManual.prod) {
        const shipDate = parseInputDate(shipInput.value);
        if (shipDate) {
          const prodDate = addDays(shipDate, -2);
          setTimelineInputValue(prodInput, formatInputDate(prodDate));
        }
      }
    }

    function bindTimelineAutoCalc() {
      if (timelineListenersBound) return;
      const deliveryInput = $('itlDelivery');
      const shipInput = $('itlShip');
      const prodInput = $('itlProd');
      if (!deliveryInput || !shipInput || !prodInput) return;
      timelineListenersBound = true;

      deliveryInput.addEventListener('input', () => {
        if (timelineAutoUpdating) return;
        applyTimelineAutoDates();
      });

      shipInput.addEventListener('input', () => {
        if (timelineAutoUpdating) return;
        timelineManual.ship = true;
        if (!timelineManual.prod) {
          const shipDate = parseInputDate(shipInput.value);
          if (shipDate) {
            const prodDate = addDays(shipDate, -2);
            setTimelineInputValue(prodInput, formatInputDate(prodDate));
          }
        }
      });

      prodInput.addEventListener('input', () => {
        if (timelineAutoUpdating) return;
        timelineManual.prod = true;
      });
    }

    function getAvatarUrl(name, profileImage) {
      if (profileImage) return profileImage.startsWith('http') ? profileImage : `/uploads/${profileImage}`;
      const safeName = (name || 'User').trim();
      const parts = safeName.split(/\s+/).filter(Boolean);
      const initials = parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`
        : safeName.slice(0, 2);
      const seed = initials.toUpperCase();
      return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(seed)}`;
    }

    function isCurrentUserName(name) {
      const current = windowUser?.fullName || '';
      return (name || '').toLowerCase() === current.toLowerCase();
    }

    function formatRelativeTime(dateString) {
      if (!dateString) return '';
      const date = new Date(dateString);
      const diff = Date.now() - date.getTime();
      const min = Math.floor(diff / 60000);
      if (min < 1) return 'Just now';
      if (min < 60) return `${min} min ago`;
      const hr = Math.floor(min / 60);
      if (hr < 24) return `${hr} hr ago`;
      const day = Math.floor(hr / 24);
      return `${day} day${day > 1 ? 's' : ''} ago`;
    }

    function getActiveSalesOrderId() {
      if (lastCreatedSalesOrderId) return Number(lastCreatedSalesOrderId);
      const fromQuery = getQueryParam('id');
      return fromQuery ? Number(fromQuery) : null;
    }

    function formatHistoryDate(value) {
      if (!value) return '-';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '-';
      return window.formatDateTime(date);
    }

    async function showEditHistory(recordId) {
      if (!recordId) {
        showToast('Save the sales order first to view history.');
        return;
      }
      try {
        const res = await fetch(`/api/record-history/sales-order/${recordId}`, { credentials: 'include' });
        const data = await res.json();
        const history = Array.isArray(data?.history) ? data.history : [];
        const rows = history.length
          ? history.map(entry => `
              <div style="display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px dashed #EAEAEA;">
                <div>
                  <div style="font-weight:700; font-size:13px; color:#1F192F;">${entry.updatedBy || 'Unknown'}</div>
                  <div style="font-size:11px; color:#6B7280; margin-top:2px;">${entry.action ? entry.action.toUpperCase() : 'UPDATED'}</div>
                </div>
                <div style="font-size:11px; color:#6B7280;">${formatHistoryDate(entry.updatedAt)}</div>
              </div>
            `).join('')
          : `<div style="text-align:center; color:#6B7280; padding:16px 0;">No edits yet.</div>`;
        if (window.Swal) {
          window.Swal.fire({
            title: 'Edit History',
            html: `<div style="text-align:left;">${rows}</div>`,
            confirmButtonText: 'Close',
            width: 520,
          });
          return;
        }
        alert(history.map(h => `${h.updatedBy || 'Unknown'} - ${formatHistoryDate(h.updatedAt)}`).join('\n') || 'No edits yet.');
      } catch (err) {
        showToast('Unable to load edit history.');
      }
    }

    function showToast(message) {
      if (window.Swal) {
        window.Swal.fire({
          toast: true,
          position: 'center',
          icon: 'info',
          title: message,
          showConfirmButton: false,
          timer: 2500,
          timerProgressBar: false,
          showClass: { popup: 'swal2-show' },
          hideClass: { popup: 'swal2-hide' },
          customClass: {
            popup: 'rounded-[16px] border border-[#BF0B1B]/20 bg-white px-6 py-4 text-[#1F192F] shadow-[0_18px_50px_rgba(191,11,27,0.18)]',
            title: 'text-[15px] font-extrabold',
            icon: 'text-[#BF0B1B]'
          }
        });
        return;
      }
      if (window.Toast) {
        window.Toast.show(message, { duration: 2500, variant: 'info' });
        return;
      }
      let container = document.getElementById('toastContainer');
      if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.style.position = 'fixed';
        container.style.top = '24px';
        container.style.right = '24px';
        container.style.zIndex = '99999';
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '12px';
        container.style.pointerEvents = 'none';
        document.body.appendChild(container);
      }
      const toast = document.createElement('div');
      toast.style.pointerEvents = 'auto';
      toast.style.display = 'flex';
      toast.style.alignItems = 'center';
      toast.style.gap = '10px';
      toast.style.border = '1px solid rgba(191,11,27,0.4)';
      toast.style.background = '#fff';
      toast.style.color = '#1F192F';
      toast.style.padding = '10px 14px';
      toast.style.borderRadius = '12px';
      toast.style.fontSize = '14px';
      toast.style.fontWeight = '600';
      toast.style.boxShadow = '0 12px 30px rgba(0,0,0,0.12)';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-4px)';
      toast.style.transition = 'all 200ms ease';
      toast.innerHTML = '<span style="width:10px;height:10px;border-radius:999px;background:#BF0B1B;display:inline-block;"></span><span>' + message + '</span>';
      container.appendChild(toast);
      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
      });
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-4px)';
      }, 2300);
      setTimeout(() => toast.remove(), 2500);
    }

    function getQueryParam(name) {
      if (window.currentViewSearchParams && typeof window.currentViewSearchParams.get === 'function') {
        const value = window.currentViewSearchParams.get(name);
        if (value !== null) return value;
      }
      if (window.currentViewQuery && Object.prototype.hasOwnProperty.call(window.currentViewQuery, name)) {
        return window.currentViewQuery[name];
      }
      const url = new URL(window.location.href);
      return url.searchParams.get(name);
    }

    function resetState(skipHeaderUpdate) {
      summaryItems = [];
      additionalCosts = [];
      isFromQuotation = false;
      currentFiles = [];
      salesOrderComments = [];
      jobsIndex = {};
      selectedCustomerId = null;
      initialCustomerId = null;
      selectedCustomerEmail = null;
      initialCustomerEmail = null;
      cachedSalesOrderNumber = null;
      lastCreatedSalesOrderId = null;
      pendingNoteAttachment = null;
      if ($('customerContact')) {
        $('customerContact').innerHTML = '<option value="">Select customer first</option>';
        $('customerContact').value = '';
      }
      if ($('pocDetailsSection')) {
        $('pocDetailsSection').classList.add('hidden');
        $('pocDetailsSection').style.display = 'none';
      }

      const inputs = [
        'customerName', 'customerPO', 'salesPerson',
        'expirationDate', 'lowPriorityDate', 'moderatePriorityDate',
        'highPriorityDate', 'billingAddress', 'customerNotes',
        'pocDisplayName', 'pocDisplayPhone', 'pocDisplayEmail'
      ];
      inputs.forEach(id => { if ($(id)) $(id).value = ''; });
      if ($('status')) $('status').value = 'draft';
      if ($('priority')) $('priority').value = 'low';
      if ($('currencyCode')) $('currencyCode').value = 'GBP';
      if ($('customerTier')) $('customerTier').value = 'gold';
      if ($('paymentTerms')) $('paymentTerms').value = 'Advance';
      if ($('quotedDate')) $('quotedDate').value = new Date().toISOString().split('T')[0];
      if ($('paymentStatus')) $('paymentStatus').value = 'unpaid';
      if ($('shippedStatus')) $('shippedStatus').value = 'not_shipped';
      if ($('subtotalAmount')) $('subtotalAmount').textContent = '£0.00';
      if ($('taxAmount')) $('taxAmount').textContent = '£0.00';
      if ($('totalAmount')) $('totalAmount').textContent = '£0.00';
      renderSummaryItems();
      renderFileList();
      const noteContainer = document.querySelector('.chat-notes');
      if (noteContainer) noteContainer.innerHTML = '';
      if ($('noteAttachmentInput')) $('noteAttachmentInput').value = '';
      if ($('salesOrderCodeBanner')) $('salesOrderCodeBanner').classList.add('hidden');
      if ($('salesOrderCodeText')) $('salesOrderCodeText').textContent = '';
      if (!skipHeaderUpdate && $('headerOrderNo')) $('headerOrderNo').textContent = getDraftSalesOrderNumber();
      if ($('createSalesOrderBtn')) $('createSalesOrderBtn').textContent = 'Create Sales Order';
      updateCustomerLockState();
      resetDirty();
    }

    function showItemPanels(show) {
      const el = document.getElementById('itemPanels');
      if (el) {
        if (show) {
          el.classList.remove('hidden');
          el.style.display = 'block';
        } else {
          el.classList.add('hidden');
          el.style.display = 'none';
        }
      }
    }

    function formatSalesOrderNumberFromId(id) {
      const num = Number(id) || 0;
      return `SO-${String(num || 0).padStart(4, '0')}`;
    }

    async function fetchNextSalesOrderNumber() {
      try {
        const res = await fetch('/api/sales-orders/next-number', { credentials: 'include' });
        const data = await res.json();
        if (data.ok && data.nextNumber) return data.nextNumber;
      } catch (e) { console.warn('Could not fetch next SO number', e); }
      return formatSalesOrderNumberFromId(Math.floor(Date.now() % 10000) || 1);
    }

    function getDraftSalesOrderNumber() {
      if (draftSalesOrderNumber) return draftSalesOrderNumber;
      return 'SO-0001';
    }



    function getCurrentSalesOrderNumber() {
      const headerNo = document.getElementById('headerOrderNo');
      const value = (headerNo?.textContent || '').trim();
      if (!value || value.toLowerCase() === 'new') return getDraftSalesOrderNumber();
      return value;
    }

    function lockSalesOrderNumber() {
      const headerNo = document.getElementById('headerOrderNo');
      if (!headerNo) return;
      headerNo.contentEditable = 'false';
      headerNo.classList.remove('so-number-editable');
    }

    function unlockSalesOrderNumber() {
      const headerNo = document.getElementById('headerOrderNo');
      if (!headerNo) return;
      headerNo.contentEditable = 'true';
      headerNo.spellcheck = false;
      headerNo.classList.add('so-number-editable');
    }

    function setupSalesOrderNumberEditable(isCreateMode) {
      const headerNo = document.getElementById('headerOrderNo');
      if (!headerNo) return;
      if (headerNo.dataset.editableInit === 'true') {
        if (!isCreateMode) lockSalesOrderNumber();
        return;
      }
      headerNo.dataset.editableInit = 'true';

      if (!isCreateMode) {
        lockSalesOrderNumber();
        return;
      }

      if (!headerNo.textContent || headerNo.textContent.trim().toLowerCase() === 'new') {
        headerNo.textContent = getDraftSalesOrderNumber();
      }
      unlockSalesOrderNumber();

      const normalize = () => {
        const value = (headerNo.textContent || '').trim();
        headerNo.textContent = value || getDraftSalesOrderNumber();
      };

      headerNo.addEventListener('blur', normalize);
      headerNo.addEventListener('input', () => {
        if ((headerNo.textContent || '').includes('\n')) {
          headerNo.textContent = (headerNo.textContent || '').replace(/\s*\n\s*/g, ' ').trim();
        }
      });
    }

    function syncIdentifiers(order) {
      cachedSalesOrderNumber = order?.sales_order_number || order?.salesOrderNo || null;
      const headerInfo = document.getElementById('orderHeaderInfo');
      const headerNo = document.getElementById('headerOrderNo');
      const headerMod = document.getElementById('headerLastModified');
      if (cachedSalesOrderNumber && headerInfo) {
        headerInfo.classList.remove('hidden');
        if (headerNo) headerNo.textContent = cachedSalesOrderNumber;
        lockSalesOrderNumber();
        const dateStr = window.formatDate(order.updated_at || order.created_at || Date.now());
        const userStr = order.sales_person || 'User';
        if (headerMod) headerMod.textContent = `Last Modified by ${userStr} on ${dateStr}`;
        if ($('salesOrderCodeBanner')) $('salesOrderCodeBanner').classList.add('hidden');
      }
    }

    function setSalesOrderMode(mode) {
      const isEdit = mode === 'edit';
      // Explicitly handle Item Search Input (matched from Quotation)
      const itemTitle = document.getElementById('itemTitle');
      const itemQty = document.getElementById('itemQty');
      const itemSubtitle = document.getElementById('itemSubtitle');
      const itemPrice = document.getElementById('itemPrice');

      [itemTitle, itemQty, itemSubtitle, itemPrice].forEach(el => {
        if (el) {
          el.disabled = !isEdit;
          if (isEdit) {
            el.readOnly = false;
            el.removeAttribute('readonly');
          }
        }
      });
      isEditMode = isEdit;
      const fields = document.querySelectorAll('#salesOrderCreateRoot input, #salesOrderCreateRoot select, #salesOrderCreateRoot textarea');
      fields.forEach((el) => {
        if (el.closest('.add-item-modal')) return; // Ignore modal fields
        if (el.id === 'newNoteInput' || el.id === 'noteAttachmentInput') return;
        if (el instanceof HTMLInputElement) {
          if (el.type === 'hidden') return;
          if (el.type === 'file') {
            el.disabled = !isEdit;
            return;
          }
          el.readOnly = !isEdit || el.hasAttribute('readonly');
        } else if (el instanceof HTMLSelectElement) {
          el.disabled = !isEdit;
        } else if (el instanceof HTMLTextAreaElement) {
          el.readOnly = !isEdit || el.hasAttribute('readonly');
        }
      });
      const editBtn = $('editSalesOrderBtn');
      const updateBtn = $('createSalesOrderBtn');
      if (editBtn) editBtn.classList.toggle('hidden', isEdit);
      if (updateBtn) updateBtn.classList.toggle('hidden', !isEdit);
      if (updateBtn && isEdit) {
        updateBtn.textContent = lastCreatedSalesOrderId ? 'Update Sales Order' : 'Create Sales Order';
      }
      const historyBtn = document.getElementById('salesOrderHistoryBtn');
      if (historyBtn) {
        historyBtn.onclick = () => showEditHistory(getActiveSalesOrderId());
      }
      document.querySelectorAll('.edit-only').forEach((el) => {
        const isAddItemBtn = el.id && ['btnAddItem', 'btnAddOther', 'btnCreateNewItem', 'btnAddAdditionalCostSO'].includes(el.id);
        if (isFromQuotation && isAddItemBtn) el.classList.add('hidden');
        else el.classList.toggle('hidden', !isEdit);
      });
      document.querySelectorAll('.remove-item-btn, .remove-file-btn').forEach((el) => {
        if (isFromQuotation && el.classList.contains('remove-item-btn')) el.classList.add('hidden');
        else el.classList.toggle('hidden', !isEdit);
      });
      const markupRow = $('salesOrderMarkupRow');
      const markupDisplayRow = $('salesOrderMarkupDisplayRow');
      if (markupRow) markupRow.classList.remove('hidden');
      if (markupDisplayRow) markupDisplayRow.classList.remove('hidden');
      if (!isEdit) {
        const suggestions = document.querySelectorAll('.suggestions, .suggestions-list');
        suggestions.forEach((el) => el.classList.add('hidden'));
      }
      if (isEdit) {
        const enableIds = [
          'customerPO', 'customerNotes', 'customerName',
          'itlOrdered', 'itlProd', 'itlShip', 'itlDelivery', 'itlLow', 'itlModerate',
          'salesOrderMarkup'
        ];
        enableIds.forEach((id) => {
          const el = document.getElementById(id);
          if (!el) return;
          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
            el.readOnly = false;
            el.removeAttribute('readonly');
          }
          if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
            el.disabled = false;
            el.removeAttribute('disabled');
          }
        });
        // Re-apply quantity lock when current row has a job (avoid overwriting from enableIds)
        if (itemQty) {
          const idx = activeSummaryIndex;
          if (idx >= 0 && summaryItems[idx]?.id) {
            const hasJob = jobsForItem(summaryItems[idx].id).length > 0;
            itemQty.readOnly = !!hasJob;
            itemQty.title = hasJob ? 'Quantity cannot be changed because a job exists for this item.' : '';
          } else {
            itemQty.title = '';
          }
        }
      }
    }

    function bindDirtyTracking() {
      if (document.body?.dataset?.salesOrderDirtyBound === 'true') return;
      const handler = () => {
        if (!isActiveInstance()) return;
        if (!isSalesOrderPageActive()) return;
        if (document.activeElement && document.activeElement.id === 'newNoteInput') return;
        markDirty();
      };
      on(document, 'input', handler, true);
      on(document, 'change', handler, true);
      if (document.body?.dataset) document.body.dataset.salesOrderDirtyBound = 'true';
      if ($('customerContact')) {
        $('customerContact').addEventListener('change', updatePocDisplayFields);
      }
    }

    // Edit Mode Indicator
    const onEditModeIndicatorClick = (e) => {
      if (!isActiveInstance()) return;
      if (!isSalesOrderPageActive()) return;
      if (isEditMode) return;
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
        if (el.disabled || el.readOnly) {
          showToast('You are in view-only mode. Click Edit to make changes.');
        }
      }
    };
    on(document, 'click', onEditModeIndicatorClick, true);

    async function fetchCurrentUser() {
      try {
        const res = await fetch('/api/dashboard-data', { credentials: 'include' });
        const data = await res.json();
        if (res.ok && data.ok && data.user) {
          windowUser = data.user;
          const input = $('salesPerson');
          if (input && !input.value) input.value = windowUser.fullName;
        }
      } catch (err) {
        console.error(err);
      }
    }

    async function fetchCustomerSuggestions(query) {
      const box = $('customerSuggestions');
      if (!query.trim()) {
        if (box) box.classList.add('hidden');
        return;
      }
      try {
        const res = await fetch(`/api/customers/search?q=${encodeURIComponent(query)}`);
        const customers = await res.json();
        if (!Array.isArray(customers) || customers.length === 0) {
          if (box) box.classList.add('hidden');
          return;
        }
        if (box) {
          box.innerHTML = '';
          customers.forEach(c => {
            const div = document.createElement('div');
            div.className = 'suggestion-item px-4 py-2 text-[13px] text-[#1F192F] hover:bg-[#FFF7F7] cursor-pointer';
            div.innerHTML = `<div class="font-semibold">${escapeHtml(c.customerName)}</div>${c.emailAddress ? `<div class="text-[11px] text-[#8B86A3]">${escapeHtml(c.emailAddress)}</div>` : ''}`;
            div.onmousedown = () => selectCustomer(c);
            box.appendChild(div);
          });
          box.classList.remove('hidden');
        }
      } catch (err) {
        console.error(err);
      }
    }

    function parsePointsOfContact(val) {
      if (Array.isArray(val)) return val;
      if (typeof val !== 'string' || !val.trim()) return [];
      try {
        const p = JSON.parse(val);
        return Array.isArray(p) ? p : [];
      } catch (_) { return []; }
    }

    function formatPocForStorage(p) {
      const parts = [p.fullName || '', p.phone || '', p.email || ''].filter(Boolean);
      return parts.join(' | ') || '';
    }

    function populatePocDropdown(customer) {
      const pocSelect = $('customerContact');
      if (!pocSelect) return;
      const pocs = parsePointsOfContact(customer.pointsOfContact || customer.points_of_contact);
      pocSelect.innerHTML = '<option value="">Select point of contact</option>';
      if (pocs.length > 0) {
        pocs.forEach((p, i) => {
          const label = `Point of Contact ${i + 1}${p.fullName ? ': ' + p.fullName : ''}`;
          const val = formatPocForStorage(p);
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = label;
          opt.dataset.pocName = p.fullName || '';
          opt.dataset.pocPhone = p.phone || '';
          opt.dataset.pocEmail = p.email || '';
          pocSelect.appendChild(opt);
        });
      } else {
        const fallback = customer.phoneNo ? formatPocForStorage({ fullName: '', phone: customer.phoneNo, email: customer.emailAddress || '' }) : '';
        if (fallback) {
          const opt = document.createElement('option');
          opt.value = fallback;
          opt.textContent = 'Primary contact (phone/email)';
          opt.dataset.pocName = '';
          opt.dataset.pocPhone = customer.phoneNo || '';
          opt.dataset.pocEmail = customer.emailAddress || '';
          pocSelect.appendChild(opt);
        }
      }
      updatePocDisplayFields();
    }

    function updatePocDisplayFields() {
      const pocSelect = $('customerContact');
      const section = document.getElementById('pocDetailsSection');
      const nameEl = $('pocDisplayName');
      const phoneEl = $('pocDisplayPhone');
      const emailEl = $('pocDisplayEmail');
      if (!pocSelect || !section) return;
      const selected = pocSelect.options[pocSelect.selectedIndex];
      if (!selected || !selected.value) {
        section.classList.add('hidden');
        section.style.display = 'none';
        if (nameEl) nameEl.value = '';
        if (phoneEl) phoneEl.value = '';
        if (emailEl) emailEl.value = '';
        return;
      }
      section.classList.remove('hidden');
      section.style.display = '';
      let name = selected.dataset.pocName || '';
      let phone = selected.dataset.pocPhone || '';
      let email = selected.dataset.pocEmail || '';
      if (!name && !phone && !email && selected.value) {
        const parts = selected.value.split(/\s*\|\s*/);
        name = parts[0] || '';
        phone = parts[1] || '';
        email = parts[2] || '';
      }
      if (nameEl) nameEl.value = name;
      if (phoneEl) phoneEl.value = phone;
      if (emailEl) emailEl.value = email;
    }

    async function refreshPocDropdownFromCustomer() {
      const cid = selectedCustomerId || initialCustomerId;
      if (!cid) return;
      const pocSelect = $('customerContact');
      const prevValue = pocSelect?.value || '';
      try {
        const res = await fetch(`/api/customers/${cid}`, { credentials: 'include' });
        const data = await res.json();
        if (res.ok && data.customer) {
          populatePocDropdown(data.customer);
          if (prevValue && pocSelect) {
            const hasOption = Array.from(pocSelect.options).some(o => o.value === prevValue);
            if (hasOption) pocSelect.value = prevValue;
          }
        }
      } catch (err) {
        console.error('Failed to refresh point of contact options:', err);
      }
    }

    function selectCustomer(customer) {
      selectedCustomerId = customer?.id || customer?.customer_id || null;
      selectedCustomerEmail = customer?.emailAddress || customer?.email || '';
      if ($('customerName')) $('customerName').value = customer?.customerName || '';
      if ($('billingAddress')) $('billingAddress').value = customer?.address || '';
      if ($('paymentTerms')) $('paymentTerms').value = customer?.paymentTerms || '';
      if ($('customerSuggestions')) $('customerSuggestions').classList.add('hidden');
      populatePocDropdown(customer);
    }

    // ... (skipping to item suggestions) ...

    async function fetchItemSuggestions(query) {
      const box = document.getElementById('itemSuggestions');
      if (!box) return;
      if (!query.trim()) {
        box.classList.add('hidden');
        return;
      }
      try {
        const res = await fetch(`/api/items?search=${encodeURIComponent(query)}`, { credentials: 'include' });
        const data = await res.json();
        const allItems = data.items || [];
        const queryLower = query.toLowerCase();
        const items = allItems.filter(item => {
          const type = (item.item_type || '').toLowerCase();
          if (type === 'inventory') return false;
          return (
            (item.itemName && item.itemName.toLowerCase().includes(queryLower)) ||
            (item.itemTitle && item.itemTitle.toLowerCase().includes(queryLower)) ||
            (item.itemDescription && item.itemDescription.toLowerCase().includes(queryLower))
          );
        });
        if (!items.length) {
          box.classList.add('hidden');
          return;
        }
        box.innerHTML = '';
        items.forEach(item => {
          const div = document.createElement('div');
          div.className = 'suggestion-item px-4 py-2 text-[13px] text-[#1F192F] hover:bg-[#FFF7F7] cursor-pointer';
          div.innerHTML = `<div class="font-semibold">${escapeHtml(item.itemName || item.itemTitle || '')}</div>${item.itemSubtitle ? `<div class="text-[11px] text-[#8B86A3]">${escapeHtml(item.itemSubtitle)}</div>` : ''}`;
          div.onmousedown = () => selectItem(item);
          box.appendChild(div);
        });
        // selectItem() previously set inline display:none; removing only the `hidden` class is not enough.
        box.style.removeProperty('display');
        box.classList.remove('hidden');
      } catch (err) {
        console.error(err);
      }
    }

    // ... (skipping to job suggestions) ...

    function renderJobsSuggestions(term) {
      // ...
      filtered.forEach(({ it, idx }) => {
        const div = document.createElement('div');
        div.className = 'suggestion-item px-4 py-2 text-[13px] text-[#1F192F] hover:bg-[#FFF7F7] cursor-pointer';
        div.innerHTML = `<div class="font-semibold">${it.title || ''}</div>`;
        div.onmousedown = () => confirmAndAddJob(idx);
        jobsDD.appendChild(div);
      });
      showJobsDD();
    }

    function selectItem(item) {
      const itemTitle = document.getElementById('itemTitle');
      const itemSubtitle = document.getElementById('itemSubtitle');
      const itemPrice = document.getElementById('itemPrice');
      const selectedItemId = document.getElementById('selectedItemId');
      const itemSuggestions = document.getElementById('itemSuggestions');
      if (itemTitle) itemTitle.value = item.itemName || item.itemTitle || '';
      if (itemSubtitle) itemSubtitle.value = item.itemSubtitle || '';
      if (itemPrice) itemPrice.value = (item.primaryVendorPrice ?? item.perUnitPrice) || item.price || '';
      if (selectedItemId) selectedItemId.value = item.id || '';
      // Match quotation: rely on Tailwind `hidden` only (inline display:none breaks the next open).
      if (itemSuggestions) {
        itemSuggestions.classList.add('hidden');
      }
      if (itemTitle) itemTitle.blur();
    }

    function adjustItemsListHeight() {
      // CSS clamp(80px, calc(100vh - 550px), 800px) handles responsive height natively.
    }

    function renderSummaryItems() {
      const body = $('summaryItemsBody');
      const header = $('summaryTableHeader');
      if (!body) return;
      body.innerHTML = '';
      if (summaryItems.length > 0 && header) header.classList.remove('hidden');
      else if (header) header.classList.add('hidden');
      let subtotal = 0;

      // Phase 1: Synchronous UI rendering to prevent race conditions/duplicates
      for (let index = 0; index < summaryItems.length; index++) {
        const i = summaryItems[index];
        const qty = parseInt(i.quantity) || 1;
        const price = parseFloat(i.price) || 0;
        const lineTotal = qty * price;
        subtotal += lineTotal;
        const row = document.createElement('div');
        const isActive = activeSummaryIndex === index;
        const isSubLine =
          i.is_subcontracted === true ||
          i.is_subcontracted === 1 ||
          String(i.is_subcontracted || '').toLowerCase() === 'true';
        const subcontractBadge = isSubLine
          ? `<span class="inline-flex flex-shrink-0 items-center rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
              isActive ? 'bg-amber-200 text-amber-950 ring-1 ring-white/60' : 'bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#FCD34D]'
            }" title="Fulfilled via subcontract (vendor PO), not in-house routing">Subcontracted</span>`
          : '';
        row.className = `summary-row grid grid-cols-[40px_44px_2fr_1fr_1fr_1fr_40px] items-center gap-x-2 border-b border-[#F4F4F4] py-2 text-[13px] transition-all cursor-pointer ${isActive ? 'bg-[#BF0B1B] text-white' : 'text-[#292D32]'}`;
        row.innerHTML = `
          <div class="summary-row-index text-left font-bold ${isActive ? 'text-white' : 'text-[#8B86A3]'} pl-2">${index + 1}</div>
          <div class="summary-row-media flex h-[28px] w-[28px] items-center justify-center min-w-[28px]"></div>
          <div class="summary-row-item min-w-0 overflow-hidden">
            <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <div class="summary-row-title min-w-0 truncate font-bold ${isActive ? 'text-white' : 'text-[#1F192F]'}">${escapeHtml(i.title)}</div>
              ${subcontractBadge}
            </div>
            <div class="summary-row-subtitle truncate text-[12px] ${isActive ? 'text-white/80' : 'text-[#8B86A3]'}">${escapeHtml(i.subtitle)}</div>
          </div>
          <div class="text-center font-medium">${qty}</div>
          <div class="text-right font-medium">${formatMoney(price)}</div>
          <div class="summary-row-total text-right">
            <div class="summary-row-price font-bold ${isActive ? 'text-white' : 'text-[#1F192F]'}">${formatMoney(lineTotal)}</div>
          </div>
          <div class="text-right">
            <button type="button" class="remove-item-btn flex h-6 w-6 items-center justify-center rounded-full ${isActive ? 'text-white/90 hover:bg-white/10' : 'text-[#BF0B1B] hover:bg-[#FFF0F0] hover:text-[#9F111E]'} ${isFromQuotation ? 'hidden' : ''}" data-index="${index}" aria-label="Remove item">×</button>
          </div>`;
        row.onclick = () => {
          onSummaryRowClick(index);
        };
        body.appendChild(row);

        // Phase 2: Deferred Media Loading (non-blocking)
        const mediaCell = row.querySelector('.summary-row-media');
        if (mediaCell) {
          fillSummaryRowMedia(mediaCell, i).then(() => {
            bindSummaryRowMedia(mediaCell);
          }).catch(err => console.error('[Media] Failed to load:', err));
        }
      }

      body.querySelectorAll('.remove-item-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const idx = parseInt(e.target.dataset.index);
          attemptRemoveSummaryItem(idx).catch((err) => console.error(err));
        };
      });
      const additionalTotal = additionalCosts.reduce((s, a) => s + (Number(a.amount) || 0), 0);
      const markupPct = parseFloat($('salesOrderMarkup')?.value || 0) || 0;
      const markupAmount = (subtotal + additionalTotal) * (markupPct / 100);
      const taxBase = subtotal + additionalTotal + markupAmount;
      const includeTax = $('includeTaxToggle')?.checked !== false;
      const tax = includeTax ? taxBase * 0.2 : 0;
      const total = taxBase + tax;
      if ($('subtotalAmount')) $('subtotalAmount').textContent = formatMoney(subtotal);
      const addCostSection = $('salesOrderAdditionalCostsSection');
      const addCostList = $('salesOrderAdditionalCostsList');
      const addCostAmountEl = $('salesOrderAdditionalCostsAmount');
      if (addCostSection && addCostList && addCostAmountEl) {
        if (additionalCosts.length > 0) {
          addCostSection.classList.remove('hidden');
          addCostList.innerHTML = additionalCosts.map((a, idx) => {
            const name = (a.name || 'Additional').replace(/</g, '&lt;').replace(/"/g, '&quot;');
            const amount = formatMoney(a.amount || 0);
            return `<div class="flex w-full items-center justify-between text-[13px] text-[#374151] py-0.5" data-additional-index="${idx}">
              <span class="min-w-0 truncate pr-2">${name}</span>
              <span class="flex items-center gap-2 flex-shrink-0">
                <span class="font-semibold">${amount}</span>
                <button type="button" class="remove-additional-cost-so text-[#DC2626] hover:text-[#B91C1C] font-bold text-[16px] leading-none w-5 h-5 flex items-center justify-center rounded hover:bg-[#FEE2E2] transition ${!isEditMode ? 'hidden' : ''}" data-index="${idx}" aria-label="Remove">×</button>
              </span>
            </div>`;
          }).join('');
          addCostAmountEl.textContent = formatMoney(additionalTotal);
          addCostList.querySelectorAll('.remove-additional-cost-so').forEach((btn) => {
            btn.onclick = (e) => {
              e.stopPropagation();
              const idx = parseInt(btn.dataset.index, 10);
              if (!isNaN(idx) && idx >= 0 && idx < additionalCosts.length) {
                additionalCosts.splice(idx, 1);
                renderSummaryItems();
                markDirty();
              }
            };
          });
        } else {
          addCostSection.classList.add('hidden');
          addCostList.innerHTML = '';
          addCostAmountEl.textContent = formatMoney(0);
        }
      }
      if ($('salesOrderMarkupPercent')) $('salesOrderMarkupPercent').textContent = markupPct + '%';
      if ($('taxAmount')) $('taxAmount').textContent = formatMoney(tax);
      if ($('totalAmount')) $('totalAmount').textContent = formatMoney(total);
      updateCustomerLockState();
    }

    async function attemptRemoveSummaryItem(idx) {
      if (idx < 0 || idx >= summaryItems.length) return;
      const item = summaryItems[idx];
      if (!lastCreatedSalesOrderId || !item?.id) {
        summaryItems.splice(idx, 1);
        renderSummaryItems();
        updateCustomerLockState();
        return;
      }
      await ensureItemPersisted(idx);
      if (item?.id && lastCreatedSalesOrderId) {
        // Force refresh: always fetch latest from server to ensure no stale cache blocks removal
        try {
          const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${item.id}/jobs`);
          if (res.ok) {
            const data = await res.json().catch(() => ({}));
            const existingJobs = (data && data.jobs) || [];
            jobsIndex[item.id] = existingJobs;
            
            if (existingJobs.length > 0) {
              const jobIds = existingJobs.map(j => `#${j.job_number || j.id}`).join(', ');
              Swal.fire({
                title: 'Linked Job(s) Found',
                html: `Please delete the associated job(s) first: <strong>${jobIds}</strong>.<br><br><small>Note: Cancelled jobs must also be deleted.</small>`,
                icon: 'info'
              });
              return;
            }
          }
        } catch (err) {
          console.error('[RemoveItem] Failed to verify jobs:', err);
          // If we can't verify, we should probably be cautious, but if the server is down, user can't save anyway.
        }
      }
      if (activeSummaryIndex === idx) {
        clearItemSelection();
      } else if (activeSummaryIndex > idx) {
        activeSummaryIndex--;
      }
      summaryItems.splice(idx, 1);
      renderSummaryItems();
      updateCustomerLockState();
    }

    function showItemPanels(show) {
      const wrap = $('itemPanels');
      if (!wrap) return;
      wrap.classList.toggle('hidden', !show);
    }

    function iconFor(name) {
      const t = (name || '').toLowerCase();
      if (t.includes('pdf')) return '📄';
      if (t.includes('png') || t.includes('jpg') || t.includes('jpeg')) return '🖼️';
      return '📎';
    }

    function normalizeFileUrl(path) {
      if (!path) return '';
      if (path.startsWith('http')) return path;
      if (path.startsWith('/')) return path;
      return `/${path}`;
    }

    function buildItemDetailUrl(itemId) {
      if (!itemId) return '';
      return `/dashboard/index.html?view=item-detail&id=${encodeURIComponent(itemId)}&focus=attachments`;
    }

    function buildJobDetailUrl(jobId) {
      if (!jobId) return '';
      return `/dashboard/index.html?view=edit-job&id=${encodeURIComponent(jobId)}`;
    }

    function isPdfPath(path) {
      return (path || '').toLowerCase().endsWith('.pdf');
    }

    function normalizeItemAttachments(raw) {
      if (!raw) return [];
      if (Array.isArray(raw)) return raw.map(a => String(a || '').trim()).filter(Boolean);
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return [];
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed.map(a => String(a || '').trim()).filter(Boolean);
        } catch (err) {
          // fall through
        }
        return trimmed.split(',').map(a => a.trim()).filter(Boolean);
      }
      return [];
    }

    function ensureSalesOrderPreviewPopover() {
      if (salesOrderPreviewPopover) return salesOrderPreviewPopover;
      const pop = document.createElement('div');
      pop.id = 'salesOrderItemPreviewPopover';
      pop.style.position = 'fixed';
      pop.style.zIndex = '99999';
      pop.style.background = '#fff';
      pop.style.border = '1px solid #E2DEF9';
      pop.style.borderRadius = '12px';
      pop.style.boxShadow = '0 18px 45px rgba(0,0,0,0.16)';
      pop.style.padding = '10px';
      pop.style.width = '360px';
      pop.style.height = '240px';
      pop.style.display = 'none';
      pop.style.overflow = 'hidden';
      pop.style.pointerEvents = 'auto';
      pop.addEventListener('mouseenter', () => {
        if (previewHideTimer) clearTimeout(previewHideTimer);
      });
      pop.addEventListener('mouseleave', () => hideSalesOrderPreviewPopover());
      pop.addEventListener('click', () => {
        const openUrl = pop.getAttribute('data-open-url');
        if (openUrl) window.open(openUrl, '_blank', 'noopener');
      });
      document.body.appendChild(pop);
      salesOrderPreviewPopover = pop;
      return pop;
    }

    function hideSalesOrderPreviewPopover() {
      if (previewHideTimer) clearTimeout(previewHideTimer);
      if (!salesOrderPreviewPopover) return;
      salesOrderPreviewPopover.style.display = 'none';
      salesOrderPreviewPopover.innerHTML = '';
      salesOrderPreviewPopover.removeAttribute('data-open-url');
    }

    function positionSalesOrderPreviewPopover(pop, anchor) {
      const rect = anchor.getBoundingClientRect();
      const popWidth = 360;
      const popHeight = 240;
      let top = rect.bottom + 10;
      if (top + popHeight > window.innerHeight) top = rect.top - popHeight - 10;
      let left = rect.left;
      if (left + popWidth > window.innerWidth) left = window.innerWidth - popWidth - 12;
      if (left < 12) left = 12;
      pop.style.top = `${Math.max(12, top)}px`;
      pop.style.left = `${left}px`;
    }

    async function getLineItemAttachment(item) {
      if (!lastCreatedSalesOrderId || !item?.id) return null;
      if (lineItemAttachmentCache.has(item.id)) {
        return await lineItemAttachmentCache.get(item.id);
      }
      const promise = fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${item.id}/attachments`)
        .then((res) => res.json())
        .then((data) => {
          const list = Array.isArray(data.attachments) ? data.attachments : [];
          return list.length ? list[0] : null;
        })
        .catch(() => null);
      lineItemAttachmentCache.set(item.id, promise);
      const result = await promise;
      lineItemAttachmentCache.set(item.id, result);
      return result;
    }

    async function getItemCatalog(itemId) {
      if (!itemId) return null;
      if (itemCatalogCache.has(itemId)) {
        return await itemCatalogCache.get(itemId);
      }
      const promise = fetch(`/api/items/${itemId}`, { credentials: 'include', cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          return data?.item || data?.data || null;
        })
        .catch(() => null);
      itemCatalogCache.set(itemId, promise);
      const result = await promise;
      itemCatalogCache.set(itemId, result);
      return result;
    }

    async function resolveSalesOrderPreview(item) {
      const attachment = await getLineItemAttachment(item);
      if (attachment?.filePath) {
        const url = normalizeFileUrl(attachment.filePath);
        const openUrl = buildItemDetailUrl(item?.itemId) || url;
        return {
          type: 'attachment',
          previewUrl: url,
          openUrl,
          label: attachment.fileName || 'Attachment',
          raw: {
            kind: 'sales-order',
            orderId: lastCreatedSalesOrderId,
            itemId: item?.id,
            attachmentId: attachment.id
          }
        };
      }
      const catalogItem = await getItemCatalog(item?.itemId);
      const catalogAttachments = normalizeItemAttachments(catalogItem?.attachments);
      if (catalogAttachments.length > 0) {
        const url = normalizeFileUrl(catalogAttachments[0]);
        const openUrl = buildItemDetailUrl(item?.itemId) || url;
        return {
          type: 'attachment',
          previewUrl: url,
          openUrl,
          label: 'Attachment',
          raw: {
            kind: 'item',
            itemId: item?.itemId,
            path: url
          }
        };
      }
      if (catalogItem?.itemImage) {
        const imageUrl = normalizeFileUrl(catalogItem.itemImage);
        const openUrl = buildItemDetailUrl(item?.itemId) || imageUrl;
        return { type: 'image', previewUrl: imageUrl, openUrl, label: 'Product image' };
      }
      return null;
    }

    async function fillSummaryRowMedia(cell, item) {
      if (!cell) return;
      cell.innerHTML = '';
      const preview = await resolveSalesOrderPreview(item);
      if (!preview) {
        const placeholder = document.createElement('div');
        placeholder.className = 'summary-row-media-placeholder';
        placeholder.style.width = '28px';
        placeholder.style.height = '28px';
        placeholder.style.borderRadius = '6px';
        placeholder.style.border = '1px solid #E2DEF9';
        placeholder.style.background = '#F4F4F4';
        placeholder.style.display = 'flex';
        placeholder.style.alignItems = 'center';
        placeholder.style.justifyContent = 'center';
        placeholder.style.fontSize = '12px';
        placeholder.style.color = '#8B86A3';
        placeholder.textContent = '—';
        placeholder.title = 'No preview';
        cell.appendChild(placeholder);
        return;
      }
      cell.dataset.previewUrl = preview.previewUrl;
      cell.dataset.previewType = preview.type;
      cell.dataset.previewOpen = preview.openUrl;
      cell.dataset.previewItemId = item?.itemId || '';
      if (preview.raw) {
        cell.dataset.previewRawKind = preview.raw.kind || '';
        cell.dataset.previewRawOrder = preview.raw.orderId || '';
        cell.dataset.previewRawItem = preview.raw.itemId || '';
        cell.dataset.previewRawAttachment = preview.raw.attachmentId || '';
        cell.dataset.previewRawPath = preview.raw.path || '';
      } else {
        cell.dataset.previewRawKind = '';
        cell.dataset.previewRawOrder = '';
        cell.dataset.previewRawItem = '';
        cell.dataset.previewRawAttachment = '';
        cell.dataset.previewRawPath = '';
      }
      if (preview.type === 'image') {
        const img = document.createElement('img');
        img.src = preview.previewUrl;
        img.alt = 'Item image';
        img.className = 'summary-row-media-img';
        img.style.width = '28px';
        img.style.height = '28px';
        img.style.borderRadius = '6px';
        img.style.border = '1px solid #E2DEF9';
        img.style.objectFit = 'cover';
        cell.appendChild(img);
      } else {
        const badge = document.createElement('div');
        badge.className = 'summary-row-media-badge';
        badge.style.width = '28px';
        badge.style.height = '28px';
        badge.style.borderRadius = '6px';
        badge.style.border = '1px solid #E2DEF9';
        badge.style.background = '#fff';
        badge.style.fontSize = '10px';
        badge.style.fontWeight = '700';
        badge.style.color = '#1F192F';
        badge.style.display = 'flex';
        badge.style.alignItems = 'center';
        badge.style.justifyContent = 'center';

        if (isPdfPath(preview.previewUrl)) {
          badge.textContent = '...';
          cell.appendChild(badge);
          generateGenericPdfThumbnail(badge, preview.previewUrl);
        } else {
          badge.textContent = 'DOC';
          cell.appendChild(badge);
        }
      }
    }

    async function fillJobRowMedia(cell, job) {
      if (!cell) return;
      cell.innerHTML = '';
      const preview = await resolveSalesOrderPreview({
        id: job?.item_id,
        itemId: job?.catalog_item_id
      });
      if (!preview) return;
      const jobUrl = buildJobDetailUrl(job?.id);
      cell.dataset.previewUrl = preview.previewUrl;
      cell.dataset.previewType = preview.type;
      cell.dataset.previewOpen = jobUrl || preview.openUrl;
      if (preview.raw) {
        cell.dataset.previewRawKind = preview.raw.kind || '';
        cell.dataset.previewRawOrder = preview.raw.orderId || '';
        cell.dataset.previewRawItem = preview.raw.itemId || '';
        cell.dataset.previewRawAttachment = preview.raw.attachmentId || '';
        cell.dataset.previewRawPath = preview.raw.path || '';
      } else {
        cell.dataset.previewRawKind = '';
        cell.dataset.previewRawOrder = '';
        cell.dataset.previewRawItem = '';
        cell.dataset.previewRawAttachment = '';
        cell.dataset.previewRawPath = '';
      }
      if (preview.type === 'image') {
        const img = document.createElement('img');
        img.src = preview.previewUrl;
        img.alt = 'Item image';
        img.style.width = '26px';
        img.style.height = '26px';
        img.style.borderRadius = '6px';
        img.style.border = '1px solid #E2DEF9';
        img.style.objectFit = 'cover';
        cell.appendChild(img);
      } else {
        const badge = document.createElement('div');
        badge.style.width = '26px';
        badge.style.height = '26px';
        badge.style.borderRadius = '6px';
        badge.style.border = '1px solid #E2DEF9';
        badge.style.background = '#fff';
        badge.style.fontSize = '10px';
        badge.style.fontWeight = '700';
        badge.style.color = '#1F192F';
        badge.style.display = 'flex';
        badge.style.alignItems = 'center';
        badge.style.justifyContent = 'center';
        if (isPdfPath(preview.previewUrl)) {
          badge.textContent = '...';
          cell.appendChild(badge);
          generateGenericPdfThumbnail(badge, preview.previewUrl);
        } else {
          badge.textContent = 'DOC';
          cell.appendChild(badge);
        }
      }
    }

    function bindJobRowMedia(cell, jobId) {
      if (!cell) return;
      cell.addEventListener('mouseenter', () => {
        const url = cell.dataset.previewUrl;
        const type = cell.dataset.previewType;
        const openUrl = cell.dataset.previewOpen;
        const rawKind = cell.dataset.previewRawKind;
        const rawOrder = cell.dataset.previewRawOrder;
        const rawItem = cell.dataset.previewRawItem;
        const rawAttachment = cell.dataset.previewRawAttachment;
        const rawPath = cell.dataset.previewRawPath;
        if (!url || !type) return;
        if (previewHideTimer) clearTimeout(previewHideTimer);
        const pop = ensureSalesOrderPreviewPopover();
        pop.innerHTML = '';
        pop.setAttribute('data-open-url', openUrl || buildJobDetailUrl(jobId) || url);
        if (type === 'image') {
          const img = document.createElement('img');
          img.src = url;
          img.alt = 'Preview';
          img.style.width = '100%';
          img.style.height = '100%';
          img.style.objectFit = 'contain';
          pop.appendChild(img);
        } else {
          const placeholder = document.createElement('div');
          placeholder.textContent = 'Loading preview...';
          placeholder.style.width = '100%';
          placeholder.style.height = '100%';
          placeholder.style.display = 'flex';
          placeholder.style.alignItems = 'center';
          placeholder.style.justifyContent = 'center';
          placeholder.style.fontSize = '13px';
          placeholder.style.color = '#6B7280';
          pop.appendChild(placeholder);
          const loadPdf = async () => {
            try {
              let data = null;
              if (rawKind === 'sales-order' && rawOrder && rawItem && rawAttachment) {
                const res = await fetch(`/api/sales-orders/${rawOrder}/items/${rawItem}/attachments/${rawAttachment}/raw`, { credentials: 'include' });
                const raw = await res.json();
                if (res.ok && raw.ok && raw.data) data = raw;
              } else if (rawKind === 'item' && rawItem && rawPath) {
                const res = await fetch(`/api/items/${rawItem}/attachments/raw?path=${encodeURIComponent(rawPath)}`, { credentials: 'include', cache: 'no-store' });
                const raw = await res.json();
                if (res.ok && raw.ok && raw.data) data = raw;
              }
              if (!data) {
                placeholder.textContent = 'No preview available';
                return;
              }
              const iframe = document.createElement('iframe');
              iframe.src = `data:${data.mime};base64,${data.data}`;
              iframe.style.width = '100%';
              iframe.style.height = '100%';
              iframe.style.border = 'none';
              pop.innerHTML = '';
              pop.appendChild(iframe);
            } catch (err) {
              placeholder.textContent = 'No preview available';
            }
          };
          loadPdf();
        }
        positionSalesOrderPreviewPopover(pop, cell);
        pop.style.display = 'block';
      });
      cell.addEventListener('mouseleave', () => {
        if (previewHideTimer) clearTimeout(previewHideTimer);
        previewHideTimer = setTimeout(() => hideSalesOrderPreviewPopover(), 180);
      });
      cell.addEventListener('click', () => {
        const url = buildJobDetailUrl(jobId);
        if (url) window.open(url, '_blank', 'noopener');
      });
    }

    function bindSummaryRowMedia(cell) {
      if (!cell) return;
      cell.addEventListener('mouseenter', () => {
        const url = cell.dataset.previewUrl;
        const type = cell.dataset.previewType;
        const openUrl = cell.dataset.previewOpen;
        const itemId = cell.dataset.previewItemId;
        const rawKind = cell.dataset.previewRawKind;
        const rawOrder = cell.dataset.previewRawOrder;
        const rawItem = cell.dataset.previewRawItem;
        const rawAttachment = cell.dataset.previewRawAttachment;
        const rawPath = cell.dataset.previewRawPath;

        console.log('bindSummaryRowMedia mouseenter:', { url, type, itemId, rawKind });

        if (!url || !type) return;
        if (previewHideTimer) clearTimeout(previewHideTimer);
        const pop = ensureSalesOrderPreviewPopover();
        pop.innerHTML = '';
        const itemUrl = buildItemDetailUrl(itemId);
        pop.setAttribute('data-open-url', itemUrl || openUrl || url);
        if (type === 'image') {
          console.log('Rendering image preview');
          const img = document.createElement('img');
          img.src = url;
          img.alt = 'Preview';
          img.style.width = '100%';
          img.style.height = '100%';
          img.style.objectFit = 'contain';
          pop.appendChild(img);
        } else {
          console.log('Rendering PDF preview');
          const placeholder = document.createElement('div');
          placeholder.textContent = 'Loading preview...';
          placeholder.style.width = '100%';
          placeholder.style.height = '100%';
          placeholder.style.display = 'flex';
          placeholder.style.alignItems = 'center';
          placeholder.style.justifyContent = 'center';
          placeholder.style.fontSize = '13px';
          placeholder.style.color = '#6B7280';
          pop.appendChild(placeholder);
          const loadPdf = async () => {
            try {
              let data = null;
              if (rawKind === 'sales-order' && rawOrder && rawItem && rawAttachment) {
                console.log('Fetching sales order attachment raw data');
                const res = await fetch(`/api/sales-orders/${rawOrder}/items/${rawItem}/attachments/${rawAttachment}/raw`, { credentials: 'include' });
                const raw = await res.json();
                if (res.ok && raw.ok && raw.data) data = raw;
              } else if (rawKind === 'item' && rawItem && rawPath) {
                console.log('Fetching item attachment raw data');
                const res = await fetch(`/api/items/${rawItem}/attachments/raw?path=${encodeURIComponent(rawPath)}`, { credentials: 'include', cache: 'no-store' });
                const raw = await res.json();
                if (res.ok && raw.ok && raw.data) data = raw;
              }

              console.log('PDF Data loaded:', data ? 'Yes' : 'No');

              if (!data) {
                placeholder.textContent = 'No preview available';
                return;
              }
              const iframe = document.createElement('iframe');
              iframe.src = `data:${data.mime};base64,${data.data}`;
              iframe.style.width = '100%';
              iframe.style.height = '100%';
              iframe.style.border = 'none';
              pop.innerHTML = '';
              pop.appendChild(iframe);
            } catch (err) {
              console.error('Error loading PDF preview:', err);
              placeholder.textContent = 'No preview available';
            }
          };
          loadPdf();
        }
        positionSalesOrderPreviewPopover(pop, cell);
        pop.style.display = 'block';
      });
      cell.addEventListener('click', () => {
        const itemId = cell.dataset.previewItemId;
        const itemUrl = buildItemDetailUrl(itemId);
        if (itemUrl) window.open(itemUrl, '_blank', 'noopener');
      });
      cell.addEventListener('mouseleave', () => {
        if (previewHideTimer) clearTimeout(previewHideTimer);
        previewHideTimer = setTimeout(() => hideSalesOrderPreviewPopover(), 180);
      });
    }

    function syncSummaryItemFromServerRow(local, serverRow) {
      if (!local || !serverRow) return;
      local.id = serverRow.id;
      local.quotation_item_id = serverRow.quotation_item_id || serverRow.quotationItemId || local.quotation_item_id || null;
      local.ordered_date = serverRow.ordered_date || local.ordered_date;
      local.production_due_date = serverRow.production_due_date || local.production_due_date;
      local.ship_by_date = serverRow.ship_by_date || local.ship_by_date;
      local.delivery_due_date = serverRow.delivery_due_date || local.delivery_due_date;
      local.estimated_low = serverRow.estimated_low_priority_date || local.estimated_low;
      local.estimated_moderate = serverRow.estimated_moderate_priority_date || local.estimated_moderate;
      local.is_subcontracted = !!(serverRow.is_subcontracted ?? serverRow.isSubcontracted ?? local.is_subcontracted);
      if (serverRow.vendor_id != null || serverRow.vendorId != null) {
        local.vendor_id = Number(serverRow.vendor_id ?? serverRow.vendorId);
      }
    }

    function matchServerCatalogRow(local, returnedCatalog, used, approxEq) {
      if (!local) return null;
      const qid = local.quotation_item_id || local.quotationItemId || null;
      if (qid != null) {
        const byQuotation = returnedCatalog.find(
          (r) => !used.has(r.id) && Number(r.quotation_item_id || r.quotationItemId) === Number(qid)
        );
        if (byQuotation) return byQuotation;
      }
      return returnedCatalog.find((r) => {
        if (used.has(r.id)) return false;
        const rid = r.itemId || r.item_id || null;
        if (String(rid || '') !== String(local.itemId || '')) return false;
        const rt = (r.itemTitle || r.item_title || '').trim();
        const lt = (local.title || '').trim();
        if (rt !== lt) return false;
        const rs = (r.itemSubtitle || r.item_subtitle || '').trim();
        const ls = (local.subtitle || '').trim();
        if (rs !== ls) return false;
        if (Number(r.quantity || 0) !== Number(local.quantity || 0)) return false;
        if (!approxEq(r.price, local.price)) return false;
        return true;
      }) || null;
    }

    async function ensureItemIdsFromServer() {
      if (!lastCreatedSalesOrderId) return;
      const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}`);
      const data = await res.json();
      const items = (data.order && data.order.items) ? data.order.items : [];
      const hasCatalogId = (x) => {
        const id = x.itemId ?? x.item_id;
        return id != null && id !== '';
      };
      const returnedCatalog = items.filter(hasCatalogId);
      const used = new Set();
      const approxEq = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 0.02;
      for (let i = 0; i < summaryItems.length; i++) {
        const local = summaryItems[i];
        if (!local) continue;
        if (local.id) {
          const byId = returnedCatalog.find((r) => Number(r.id) === Number(local.id));
          if (byId) {
            used.add(byId.id);
            syncSummaryItemFromServerRow(local, byId);
            continue;
          }
        }
        const match = matchServerCatalogRow(local, returnedCatalog, used, approxEq);
        if (match) {
          syncSummaryItemFromServerRow(local, match);
          used.add(match.id);
        }
      }
    }

    async function onSummaryRowClick(index) {
      try {
        console.log('onSummaryRowClick triggered for index:', index);
        activeSummaryIndex = index;
        renderSummaryItems();
        showItemPanels(true);

        const lbl = document.getElementById('activeItemLabel');
        if (lbl) lbl.textContent = `— ${summaryItems[index].title || ''}`;
        const panels = document.getElementById('itemPanels');
        if (panels) {
          console.log('Scrolling panels into view');
          panels.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        // Populate inputs for editing
        const it = summaryItems[index];
        if (it) {
          if ($('itemTitle')) $('itemTitle').value = it.title || '';
          if ($('itemSubtitle')) $('itemSubtitle').value = it.subtitle || '';
          if ($('itemPrice')) $('itemPrice').value = it.price || '';
          if ($('itemQty')) $('itemQty').value = it.quantity || 1;
          if ($('selectedItemId')) $('selectedItemId').value = it.itemId || '';

          const btn = $('btnAddItem');
          if (btn) {
            btn.textContent = 'Update Item';
            btn.onclick = (e) => handleAddItemOrUpdate(e); // Ensure handler points to the new logic
          }
          const clearBtn = $('btnClearSelection');
          if (clearBtn) {
            clearBtn.classList.remove('hidden');
          }
        }

        try {
          await ensureItemPersisted(index);
        } catch (e) {
          console.warn('Persist failed in row click:', e);
        }

        let itemId = summaryItems[index].id;
        if (itemId) {
          // ... rest of load logic
          await Promise.all([loadItemTimeline(itemId), loadItemAttachments(itemId)]);
          await loadItemJobs();
          // Lock quantity when a job exists for this item (avoid mismatch with job ordered_qty)
          const hasJob = jobsForItem(itemId).length > 0;
          const qtyEl = $('itemQty');
          if (qtyEl) {
            qtyEl.readOnly = !!hasJob;
            qtyEl.title = hasJob ? 'Quantity cannot be changed because a job exists for this item.' : '';
          }
        } else {
          const qtyEl = $('itemQty');
          if (qtyEl) {
            qtyEl.readOnly = false;
            qtyEl.title = '';
          }
          if ($('itlOrdered')) setTimelineInputValue($('itlOrdered'), new Date().toISOString().split('T')[0]);
          if ($('itlProd')) setTimelineInputValue($('itlProd'), '');
          if ($('itlShip')) setTimelineInputValue($('itlShip'), '');
          if ($('itlDelivery')) setTimelineInputValue($('itlDelivery'), '');
          if ($('itlLow')) setTimelineInputValue($('itlLow'), '');
          if ($('itlModerate')) setTimelineInputValue($('itlModerate'), '');
          resetTimelineManualFlags();

          if ($('btnSaveItemTimeline')) {
            $('btnSaveItemTimeline').onclick = async () => {
              try {
                await ensureItemPersisted(index);
              } catch (err) {
                Swal.fire('Save Error', 'Please complete required order fields before saving timeline.', 'warning');
                return;
              }
              itemId = summaryItems[index].id;
              if (!itemId) {
                Swal.fire('Error', 'Could not generate Item ID.', 'error');
                return;
              }
              const payload = {
                ordered_date: $('itlOrdered').value || null,
                production_due_date: $('itlProd').value || null,
                ship_by_date: $('itlShip').value || null,
                delivery_due_date: $('itlDelivery').value || null,
                estimated_low_priority_date: $('itlLow').value || null,
                estimated_moderate_priority_date: $('itlModerate').value || null
              };
              try {
                const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${itemId}/timeline`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (!res.ok || !data.ok) throw new Error(data.message || 'Failed to save timeline');
                Swal.fire('Saved', 'Timeline saved', 'success');
              } catch (err) {
                Swal.fire('Error', err.message || 'Failed to save timeline', 'error');
              }
            };
          }
        }
      } catch (err) {
        console.error('onSummaryRowClick error:', err);
      }
    }

    async function loadItemTimeline(itemId) {
      const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${itemId}/timeline`);
      const data = await res.json();
      const tl = data.timeline || {};
      if ($('itlOrdered')) setTimelineInputValue($('itlOrdered'), toInputDate(tl.ordered_date) || new Date().toISOString().split('T')[0]);
      if ($('itlProd')) setTimelineInputValue($('itlProd'), toInputDate(tl.production_due_date) || '');
      if ($('itlShip')) setTimelineInputValue($('itlShip'), toInputDate(tl.ship_by_date) || '');
      if ($('itlDelivery')) setTimelineInputValue($('itlDelivery'), toInputDate(tl.delivery_due_date) || '');
      if ($('itlLow')) setTimelineInputValue($('itlLow'), toInputDate(tl.estimated_low_priority_date) || '');
      if ($('itlModerate')) setTimelineInputValue($('itlModerate'), toInputDate(tl.estimated_moderate_priority_date) || '');
      resetTimelineManualFlags();
      applyTimelineAutoDates();
      if ($('btnSaveItemTimeline')) {
        $('btnSaveItemTimeline').onclick = async () => {
          if (!lastCreatedSalesOrderId) {
            Swal.fire('Error', 'Please save the Sales Order first.', 'error');
            return;
          }
          try {
            const payload = {
              ordered_date: $('itlOrdered').value || null,
              production_due_date: $('itlProd').value || null,
              ship_by_date: $('itlShip').value || null,
              delivery_due_date: $('itlDelivery').value || null,
              estimated_low_priority_date: $('itlLow').value || null,
              estimated_moderate_priority_date: $('itlModerate').value || null
            };
            const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${itemId}/timeline`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.message || 'Failed to save timeline');
            if (activeSummaryIndex !== null && summaryItems[activeSummaryIndex]) {
              const it = summaryItems[activeSummaryIndex];
              it.ordered_date = payload.ordered_date;
              it.production_due_date = payload.production_due_date;
              it.ship_by_date = payload.ship_by_date;
              it.delivery_due_date = payload.delivery_due_date;
              it.estimated_low = payload.estimated_low_priority_date;
              it.estimated_moderate = payload.estimated_moderate_priority_date;
            }
            Swal.fire('Saved', 'Timeline saved', 'success');
          } catch (err) {
            Swal.fire('Error', err.message || 'Failed to save timeline', 'error');
          }
        };
      }
    }

    async function loadItemBOMDetails(itemId) {
      const container = document.getElementById('panelBOMComponents');
      if (!container) return;

      container.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-6">Loading BOM components...</div>`;

      if (!itemId) {
        container.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-6">No item selected.</div>`;
        return;
      }

      try {
        const itemRes = await fetch(`/api/items/${itemId}`, { credentials: 'include' });
        const itemData = await itemRes.json();

        if (!itemRes.ok || !itemData) {
          throw new Error('Failed to load item details');
        }

        const item = itemData;

        const type = (item.item_type || '').toLowerCase();

        // Always try to fetch BOM first
        const bomRes = await fetch(`/api/bom/item/${itemId}`, { credentials: 'include' });
        const bomData = await bomRes.json();
        const bom = bomData.bom || [];

        if (bom.length === 0) {
          const isMakeItem = type.includes('make');
          if (!isMakeItem && type !== '') {
            container.innerHTML = `
                    <div class="flex flex-col items-center justify-center text-[#8B86A3] py-6 gap-2">
                    <i class="fa-solid fa-circle-info text-[20px]"></i>
                    <span>BOM components are only available for 'make' items.</span>
                    </div>`;
            return;
          }

          container.innerHTML = `
            <div class="flex flex-col items-center justify-center text-[#8B86A3] py-6 gap-2">
              <i class="fa-solid fa-box-open text-[20px]"></i>
              <span>No BOM components found for this item.</span>
            </div>`;
          return;
        }

        let html = `
          <div class="overflow-hidden rounded-[12px] border border-[#EAEAEA]">
            <table class="w-full text-left text-[13px]">
              <thead class="bg-[#F9FAFB] text-[11px] font-semibold text-[#6B7280]">
                <tr>
                  <th class="px-4 py-2">Component Name</th>
                  <th class="px-4 py-2 text-center">Qty</th>
                  <th class="px-4 py-2 text-right">UoM</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#EAEAEA]">
        `;

        bom.forEach(comp => {
          const compItemName = comp.componentItem?.itemName || comp.componentItem?.itemTitle || 'Unknown Item';
          const displayCode = '';

          html += `
                <tr class="hover:bg-[#F9FAFB]">
                  <td class="px-4 py-2 font-medium text-[#1F192F]">
                    ${displayCode} ${compItemName}
                  </td>
                  <td class="px-4 py-2 text-center text-[#6B7280]">${comp.quantityPerUnit}</td>
                  <td class="px-4 py-2 text-right text-[#6B7280]">${comp.unitOfMeasure || '-'}</td>
                </tr>
            `;
        });

        html += `
              </tbody>
            </table>
          </div>
        `;

        container.innerHTML = html;

      } catch (err) {
        console.error('Error loading BOM details:', err);
        container.innerHTML = `<div class="flex items-center justify-center text-[#EF4444] py-6">Failed to load BOM components.</div>`;
      }
    }

    async function loadItemAttachments(itemId) {
      lineItemAttachmentCache.delete(itemId);
      const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${itemId}/attachments`);
      const data = await res.json();
      const list = data.attachments || [];
      if (Array.isArray(list)) {
        lineItemAttachmentCache.set(itemId, list.length ? list[0] : null);
      }

      const wrap = $('itemAttachments');
      if (wrap) wrap.innerHTML = '';

      // 1. Render Catalog Item Attachments (Linked)
      const currentItem = summaryItems.find(i => i.id == itemId);
      if (currentItem && currentItem.itemId) {
        const catalogItem = await getItemCatalog(currentItem.itemId);
        const catalogAttachments = normalizeItemAttachments(catalogItem?.attachments);
        catalogAttachments.forEach(path => {
          const div = document.createElement('div');
          div.className = 'flex items-center justify-between rounded-xl border border-[#E2DEF9] bg-[#F9FAFB] px-3 py-2 text-[13px] text-[#1F192F] mb-2';
          const url = normalizeFileUrl(path);
          const fileName = path.split('/').pop() || 'file';
          const link = `<a href="${url}" target="_blank" class="text-[#1F192F] font-semibold hover:text-[#BF0B1B] hover:underline">${fileName}</a>`;

          div.innerHTML = `
            <div class="flex items-center gap-2">
              <div>${iconFor(fileName)}</div>
              <span class="rounded bg-[#EAEAEA] px-1.5 py-0.5 text-[10px] font-bold text-[#666]">LINKED</span>
            </div>
            <div class="flex-1 px-2">${link}</div>
            <div class="text-[11px] text-[#8B86A3] italic px-2">Read-only</div>
          `;
          if (wrap) wrap.appendChild(div);
        });
      }

      // 2. Render Sales Order Line Item Attachments
      list.forEach(a => {
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between rounded-xl border border-[#E2DEF9] bg-[#FFFDFD] px-3 py-2 text-[13px] text-[#1F192F] mb-2';
        const link = a.filePath ? `<a href="${a.filePath}" target="_blank" class="text-[#BF0B1B] font-semibold hover:underline">${a.fileName || 'file'}</a>` : (a.fileName || 'file');
        div.innerHTML = `<div>${iconFor(a.fileName || '')}</div><div class="flex-1 px-2">${link}</div><button class="rounded-lg border border-[#E2DEF9] px-3 py-1 text-[12px] hover:bg-red-50 hover:text-red-600 transition-colors">Delete</button>`;
        const btn = div.querySelector('button');
        btn.onclick = async () => {
          await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${itemId}/attachments/${a.id}`, { method: 'DELETE' });
          loadItemAttachments(itemId);
        };
        if (wrap) wrap.appendChild(div);
      });

      const empty = $('itemAttEmpty');
      const hasAny = (wrap && wrap.children.length > 0);
      if (empty) empty.classList.toggle('hidden', hasAny);

      if ($('itemUploadBtn')) {
        $('itemUploadBtn').onclick = () => {
          if (activeSummaryIndex === null) {
            Swal.fire('Select Item', 'Please click a Summary Item first.', 'info');
            return;
          }
          $('itemFileInput').click();
        };
      }
      if ($('itemFileInput')) {
        $('itemFileInput').onchange = async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          if (activeSummaryIndex === null) { e.target.value = ''; return; }
          await ensureItemPersisted(activeSummaryIndex);
          const currentItemId = summaryItems[activeSummaryIndex]?.id;
          if (!currentItemId) { e.target.value = ''; return; }
          if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) {
            await Swal.fire('Invalid file', 'Please select a PDF file.', 'warning');
            e.target.value = '';
            return;
          }
          const nameField = $('itemUploadName');
          if (nameField) nameField.value = f.name;
          const formData = new FormData();
          formData.append('file', f);
          const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${currentItemId}/attachments`, { method: 'POST', body: formData });
          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: 'Upload failed' }));
            Swal.fire('Error', err.message || 'Upload failed', 'error');
            return;
          }
          await loadItemAttachments(currentItemId);
          renderSummaryItems();
        };
      }
    }

    function jobsForItem(itemId) {
      return jobsIndex[itemId] || [];
    }

    async function startFullySubcontractFlow(job) {
      if (!job?.id || !job?.item_id || !lastCreatedSalesOrderId) return;

      const result = await Swal.fire({
        title: 'Fully Subcontract',
        text: 'Are you sure you want to fully subcontract this job?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes',
        cancelButtonText: 'No',
        confirmButtonColor: '#BF0B1B',
      });

      if (!result.isConfirmed) return;

      try {
        const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${job.item_id}/jobs/${job.id}/fully-subcontract`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || data.ok === false) {
          Swal.fire('Error', data.message || 'Failed to start fully subcontract workflow.', 'error');
          return;
        }

        const poUrl = data.po_url || `/dashboard/index.html?view=purchase-orders/create-purchase-order&job_id=${encodeURIComponent(job.id)}&sales_order_id=${encodeURIComponent(lastCreatedSalesOrderId)}&fully_subcontract=1&subcontract_item_name=${encodeURIComponent(job.item_title || '')}&subcontract_qty=${encodeURIComponent(String(job.total_order || job.ordered_qty || 0))}`;
        window.open(poUrl, '_blank', 'noopener');
        await loadItemJobs();
      } catch (err) {
        console.error('Failed to initialize fully subcontract flow:', err);
        Swal.fire('Error', err.message || 'Failed to start fully subcontract workflow.', 'error');
      }
    }

    async function loadItemJobs(itemId) {
      if (!lastCreatedSalesOrderId) return;
      const url = itemId
        ? `/api/sales-orders/${lastCreatedSalesOrderId}/items/${itemId}/jobs`
        : `/api/sales-orders/${lastCreatedSalesOrderId}/items/jobs`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      const list = data.jobs || [];
      if (Array.isArray(list)) {
        list.forEach((job) => {
          if (job?.item_id) lineItemAttachmentCache.delete(job.item_id);
        });
      }
      if (itemId) {
        jobsIndex[itemId] = list;
      } else {
        jobsIndex = {};
        list.forEach((job) => {
          if (!job.item_id) return;
          if (!jobsIndex[job.item_id]) jobsIndex[job.item_id] = [];
          jobsIndex[job.item_id].push(job);
        });
      }
      const emptyL = $('jobsEmptyLeft');
      const wrapL = $('jobsListLeft');
      if (emptyL) emptyL.classList.toggle('hidden', list.length > 0);
      if (wrapL) {
        wrapL.innerHTML = '';
        const header = document.createElement('div');
        header.className = 'jobs-left-header grid grid-cols-[130px_80px_44px_1.5fr_120px_150px_150px] gap-[12px] px-[6px] py-2 text-[14px] font-bold text-[#9AA1AF]';
        header.innerHTML = '<div>Status</div><div>Job ID</div><div></div><div>Item</div><div>Ordered</div><div>Produced</div><div>Shipped</div>';
        wrapL.appendChild(header);
        list.forEach(j => {
          const orderedForUi = Number(j.display_ordered_qty ?? j.ordered_qty ?? 0) || 0;
          const progressDenom = Math.max(1, orderedForUi, Number(j.produced_qty || 0), Number(j.shipped_qty || 0));
          const producedPct = Math.min(100, ((j.produced_qty || 0) / progressDenom) * 100);
          const shippedPct = Math.min(100, ((j.shipped_qty || 0) / progressDenom) * 100);
          const isFullySubcontracted = j.is_fully_subcontracted === true;
          const canShowFullySubcontractBtn = !isFullySubcontracted && (String(j.status || '').toLowerCase() !== 'completed');
          const row = document.createElement('div');
          row.className = 'jobs-left-row grid grid-cols-[130px_80px_44px_1.5fr_120px_150px_150px] items-center gap-[12px] rounded-[12px] border border-[#EEE] bg-white p-3 text-[14px] text-[#1F192F] hover:bg-gray-50 cursor-pointer transition-colors';
          const producedTrack = `<div class="h-2 w-full rounded-full bg-[#F1ECFB]"><div class="h-2 rounded-full bg-[#BF0B1B]" style="width:${producedPct}%"></div></div>`;
          const shippedTrack = `<div class="h-2 w-full rounded-full bg-[#F1ECFB]"><div class="h-2 rounded-full bg-[#BF0B1B]" style="width:${shippedPct}%"></div></div>`;
          const jobNum = j.job_number != null && String(j.job_number) !== String(j.id)
            ? `<span class="text-[11px] font-normal text-[#9CA3AF]"> (ref ${j.job_number})</span>`
            : '';
          row.onclick = () => {
            const url = buildJobDetailUrl(j.id);
            if (url) window.open(url, '_blank', 'noopener');
          };
          row.innerHTML = `
            <div><span class="status-pill inline-flex items-center gap-2 rounded-full bg-[#EAFBE7] px-[14px] py-2 text-[13px] font-bold text-[#1B5E20]"><span class="status-dot h-[10px] w-[10px] rounded-full bg-[#22C55E]"></span>${(j.status || 'Active')}</span></div>
            <div class="font-bold text-[#6B7280]">#${j.id}${jobNum}</div>
            <div class="job-media flex h-[26px] w-[26px] items-center justify-center"></div>
            <div>
              <div class="job-item-title text-[14px] font-bold text-[#1F2937]">${j.item_title || ''}</div>
              ${j.item_subtitle ? `<div class="job-item-sub text-[12px] text-[#9AA1AF]">${j.item_subtitle}</div>` : ''}
              ${isFullySubcontracted ? `<span class="inline-flex items-center rounded-full bg-[#FEF3C7] px-2 py-1 text-[10px] font-bold text-[#92400E] mt-1">Fully Subcontracted</span>` : ''}
              ${!isFullySubcontracted ? `<span class="inline-flex items-center rounded-full bg-[#EEF2FF] px-2 py-1 text-[10px] font-bold text-[#4338CA] mt-1">In-house</span>` : ''}
              ${canShowFullySubcontractBtn ? `<button type="button" class="fully-subcontract-btn mt-1 inline-flex items-center rounded-[8px] border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-1 text-[10px] font-bold text-[#4338CA] hover:bg-[#E0E7FF] transition-colors">+ Move to Subcontracting</button>` : ''}
            </div>
            <div>${orderedForUi}</div>
            <div>${producedTrack}</div>
            <div>${shippedTrack}</div>`;

          const fullySubBtn = row.querySelector('.fully-subcontract-btn');
          if (fullySubBtn) {
            fullySubBtn.addEventListener('click', async (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              await startFullySubcontractFlow(j);
            });
          }

          const mediaCell = row.querySelector('.job-media');
          if (mediaCell) {
            bindJobRowMedia(mediaCell, j.id);
            fillJobRowMedia(mediaCell, j);
          }
          wrapL.appendChild(row);
        });
      }
      updateCustomerLockState();

      if (!itemId && list.length > 0) {
        await checkAndPromptForStockAvailable(list);
      }
    }

    async function checkAndPromptForStockAvailable(jobsList) {
      if (stockAvailablePromptLock) return;
      // Only prompt for jobs with stock available that have NOT been dismissed this session
      const stockAvailable = (jobsList || []).filter(
        (j) => j.stock_available_for_direct_ship === true
          && j.status !== 'Completed'
          && !j.dismissed_stock_prompt
      );
      if (stockAvailable.length === 0) return;

      stockAvailablePromptLock = true;
      try {
      const listHtml = stockAvailable.map((j) => {
        const sub = j.is_fully_subcontracted === true
          ? '<span style="display:inline-block;margin-left:6px;padding:2px 6px;border-radius:4px;background:#FEF3C7;color:#92400E;font-size:10px;font-weight:bold;vertical-align:middle;">Fully subcontracted</span>'
          : '<span style="display:inline-block;margin-left:6px;padding:2px 6px;border-radius:4px;background:#EEF2FF;color:#4338CA;font-size:10px;font-weight:bold;vertical-align:middle;">In-house</span>';
        const subtitle = j.item_subtitle
          ? `<div style="font-size:12px;color:#6B7280;margin-top:2px;">${escapeHtml(j.item_subtitle)}</div>`
          : '';
        const onHand = j.on_hand != null ? j.on_hand : '—';
        const soQty = j.total_order != null ? j.total_order : '—';
        return `
        <div style="margin:10px 0;font-size:13px;color:#1F192F;border-left:3px solid #BF0B1B;padding-left:10px;">
          <div><strong>${escapeHtml(j.item_title || 'Item')}</strong>${sub}</div>
          ${subtitle}
          <div style="margin-top:6px;font-size:12px;color:#6B7280;line-height:1.45;">
            <strong>Job #${j.id}</strong> — sales order qty <strong>${soQty}</strong>; finished goods on hand (warehouse) <strong>${onHand}</strong>.
          </div>
        </div>
      `;
      }).join('');

      const result = await Swal.fire({
        title: 'Stock Available',
        html: `
          <div style="text-align:left;">
            <p style="margin-bottom:12px;color:#1F192F;font-size:14px;">
              The required quantity is already available in the warehouse. Choose how to fulfil this line.
            </p>
            <p style="margin-bottom:8px;color:#6B7280;font-size:12px;">
              <strong>Use warehouse stock</strong> completes the job from on-hand FG (no extra production).<br/>
              <strong>New job / PO path</strong> for in-house lines switches to manufacturing; for <strong>fully subcontracted</strong> lines it only dismisses this shortcut so you can use <strong>+ Move to Subcontracting</strong> for the vendor PO (in-house manufacturing is not available for those lines).
            </p>
            <div style="margin-top:12px;">${listHtml}</div>
          </div>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Use existing warehouse stock',
        cancelButtonText: 'New job / production or subcontract PO',
        confirmButtonColor: '#10B981',
        cancelButtonColor: '#6b7280',
        allowOutsideClick: false,
      });

      if (!result.isConfirmed) {
        const subJobs = stockAvailable.filter((j) => j.is_fully_subcontracted === true);
        const mfgJobs = stockAvailable.filter((j) => j.is_fully_subcontracted !== true);
        for (const job of subJobs) {
          try {
            const dismissRes = await fetch(`/api/jobs/${job.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ dismissed_stock_prompt: true }),
            });
            const dismissData = await dismissRes.json().catch(() => ({}));
            if (!dismissRes.ok || dismissData.ok === false) {
              console.warn('Dismiss stock prompt failed for job', job.id, dismissData);
            }
          } catch (err) {
            console.warn('Dismiss stock prompt error', job.id, err);
          }
        }
        if (subJobs.length) {
          await Swal.fire({
            icon: 'info',
            title: 'Subcontracted line',
            html: '<p>Fully subcontracted lines cannot switch to in-house manufacturing from this dialog.</p><p>Open the job and use <strong>+ Move to Subcontracting</strong> to create the subcontractor purchase order.</p>',
            confirmButtonColor: '#4338CA',
          });
        }
        let anyAllocOk = false;
        let anyPrepFail = false;
        for (const job of mfgJobs) {
          try {
            const prepRes = await fetch(`/api/jobs/${job.id}/prepare-manufacturing-despite-stock`, {
              method: 'POST',
              credentials: 'include',
            });
            const prepData = await prepRes.json().catch(() => ({}));
            if (!prepRes.ok || prepData.ok === false) {
              anyPrepFail = true;
              await Swal.fire(
                'Cannot start manufacturing',
                prepData.message || prepRes.statusText || 'Prepare step failed.',
                'warning'
              );
              continue;
            }
            const targetJobId = prepData.job?.id || job.id;
            const allocRes = await fetch(`/api/jobs/${targetJobId}/toggle-resource-allocation`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ allocate: true }),
            });
            const allocData = await allocRes.json().catch(() => ({}));
            if (!allocRes.ok || allocData.ok === false) {
              const createPo = await Swal.fire({
                title: 'Resources missing',
                html: `<p>${allocData.message || 'Some BOM components are not available in stock.'}</p><p>Create a Purchase Order for missing materials, then open the job and allocate resources again.</p>`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Create PO',
                cancelButtonText: 'Skip',
                confirmButtonColor: '#BF0B1B',
                cancelButtonColor: '#6b7280',
              });
              if (createPo.isConfirmed) {
                const soQ = lastCreatedSalesOrderId
                  ? `&sales_order_id=${encodeURIComponent(lastCreatedSalesOrderId)}`
                  : '';
                window.open(
                  `/dashboard/index.html?view=purchase-orders/create-purchase-order&itemId=${encodeURIComponent(job.item_id)}${soQ}`,
                  '_blank'
                );
              }
              continue;
            }
            anyAllocOk = true;
            if (allocData.warning) {
              await Swal.fire({ icon: 'info', title: 'Allocated', text: allocData.message || allocData.warning });
            }
          } catch (err) {
            console.error('Manufacturing-despite-stock flow failed', err);
            anyPrepFail = true;
          }
        }
        await loadItemJobs();
        if (anyAllocOk && !anyPrepFail) {
          await Swal.fire(
            'Production started',
            'The job now reflects full manufacturing quantity with operations where routing exists. Resources were allocated where stock allows.',
            'success'
          );
        } else if (anyAllocOk) {
          await Swal.fire(
            'Partially started',
            'Some lines could not be prepared. Review messages above and open jobs as needed.',
            'info'
          );
        }
        return;
      }

      const JOB_HISTORY_NOTE = 'Pieces were already available in warehouse. No production required.';
      for (const job of stockAvailable) {
        try {
          const totalOrder = job.total_order || job.ordered_qty || 0;
          const res = await fetch(`/api/jobs/${job.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'Completed',
              produced_qty: totalOrder,
              job_notes: (job.job_notes ? job.job_notes + '\n\n' : '') + JOB_HISTORY_NOTE,
              shipped_qty: 0,
              reserve_from_stock: true,
            }),
            credentials: 'include',
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            console.error('Failed to complete job', job.id, data);
            Swal.fire('Error', data.message || 'Failed to mark job as completed', 'error');
            return;
          }
        } catch (err) {
          console.error('Error completing job from stock', err);
          Swal.fire('Error', err.message || 'Failed to update job', 'error');
          return;
        }
      }
      Swal.fire('Done', 'Job(s) marked as Completed. No production required.', 'success');
      await loadItemJobs();
      } finally {
        stockAvailablePromptLock = false;
      }
    }

    async function checkAndPromptForMissingJobs() {
      if (missingJobsPromptLock) return;
      const statusVal = ($('status')?.value || '').toLowerCase();
      if (statusVal !== 'in-progress') return;
      if (!summaryItems.length) return;
      if (lastCreatedSalesOrderId) {
        await loadItemJobs();
      }
      const missing = summaryItems
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => !item?.id || !jobsIndex[item.id] || jobsIndex[item.id].length === 0);
      if (!missing.length) return;

      missingJobsPromptLock = true;
      try {
      const listHtml = missing.map(({ item, idx }) => `
        <label style="display:flex;align-items:center;gap:10px;margin:8px 0;font-size:13px;color:#1F192F;">
          <input type="checkbox" data-index="${idx}" checked />
          <span style="font-weight:600;">${escapeHtml(item?.title || 'Item')}</span>
          <span style="color:#8B86A3;">${escapeHtml(item?.subtitle || '')}</span>
        </label>
      `).join('');
      const html = `
        <div style="text-align:left;">
          <div style="margin-bottom:10px;color:#6B7280;font-size:13px;">
            The Sales Order is currently in progress. Please move summary items into associated jobs.
          </div>
          <div id="missingJobsChecklist">${listHtml}</div>
        </div>
      `;
      const result = await Swal.fire({
        title: 'Move items to Associated Jobs',
        html,
        showCancelButton: true,
        confirmButtonText: 'Convert',
        confirmButtonColor: '#BF0B1B',
        cancelButtonColor: '#6b7280',
        focusConfirm: false,
        allowOutsideClick: false,
        preConfirm: () => {
          const container = document.getElementById('missingJobsChecklist');
          if (!container) return [];
          const checked = Array.from(container.querySelectorAll('input[type="checkbox"]:checked'));
          return checked.map((el) => Number(el.getAttribute('data-index')));
        }
      });
      if (!result.isConfirmed || !Array.isArray(result.value) || result.value.length === 0) return;
      for (const idx of result.value) {
        try {
          await ensureItemPersisted(idx);
          await addJobForIndex(idx);
        } catch (err) {
          console.error('Job conversion failed:', err);
        }
      }
      await loadItemJobs();
      } finally {
        missingJobsPromptLock = false;
      }
    }

    // Job deletion intentionally disabled per requirements.

    let salesOrderPdfLoader = null;

    function loadSalesOrderPdfJs() {
      // If already loaded, ensure worker is set
      if (window.pdfjsLib) {
        if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
        return Promise.resolve();
      }
      if (salesOrderPdfLoader) return salesOrderPdfLoader;
      salesOrderPdfLoader = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        script.onload = () => {
          if (window.pdfjsLib) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          }
          resolve();
        };
        script.onerror = reject;
        document.head.appendChild(script);
      });
      return salesOrderPdfLoader;
    }

    async function generateGenericPdfThumbnail(container, url) {
      try {
        await loadSalesOrderPdfJs();
        if (!window.pdfjsLib) {
          console.error('PDF.js failed to load');
          container.innerHTML = '<span style="color:red;font-size:8px;">ERR.JS</span>';
          return false;
        }

        console.log('Fetching PDF:', url);
        const res = await fetch(url);
        if (!res.ok) {
          console.error('PDF fetch failed:', res.status, url);
          container.innerHTML = '<span style="color:red;font-size:8px;">ERR.404</span>';
          return false;
        }
        const blob = await res.blob();
        const arrayBuffer = await blob.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);

        const loadingTask = window.pdfjsLib.getDocument({ data: bytes });
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: 1 });

        if (!viewport || !viewport.width) {
          console.error('Invalid PDF viewport');
          container.innerHTML = '<span style="color:red;font-size:8px;">ERR.VP</span>';
          return false;
        }

        const targetWidth = 56;
        const scale = targetWidth / viewport.width;
        const scaledViewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = scaledViewport.width;
        canvas.height = scaledViewport.height;
        // Styles to match the container
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.borderRadius = '6px';
        canvas.style.objectFit = 'cover';

        const context = canvas.getContext('2d');
        await page.render({ canvasContext: context, viewport: scaledViewport }).promise;

        container.textContent = ''; // Clear 'PDF' or 'Err'
        container.style.display = 'block';
        container.appendChild(canvas);
        console.log('PDF Rendered successfully for:', url);
        return true;
      } catch (err) {
        console.error('Generic PDF Thumbnail error:', err);
        container.innerHTML = '<span style="color:red;font-size:8px;">ERR</span>';
        container.title = err.message || 'Error rendering PDF';
        return false;
      }
    }

    function renderJobItems(list) {
      const cont = $('jobItems');
      const btn = $('confirmCreateJob');
      if (!cont || !btn) return;
      cont.innerHTML = '';
      btn.disabled = true;
      list.forEach(i => {
        const div = document.createElement('div');
        div.className = 'job-item cursor-pointer rounded-lg px-3 py-2 text-[13px] text-[#1F192F] hover:bg-[#FFF7F7]';
        div.textContent = `${i.title} — ${i.subtitle || ''}`;
        div.onclick = () => {
          document.querySelectorAll('.job-item').forEach(x => x.classList.remove('bg-[#FFF7F7]', 'font-semibold'));
          div.classList.add('bg-[#FFF7F7]', 'font-semibold');
          selectedForJob = i;
          btn.disabled = false;
        };
        cont.appendChild(div);
      });
      if ($('jobSearch')) {
        $('jobSearch').oninput = () => {
          const q = $('jobSearch').value.trim().toLowerCase();
          const filtered = summaryItems.filter(i => {
            const t = (i.title || '').toLowerCase();
            return t.startsWith(q) || t.includes(q);
          });
          renderJobItems(filtered);
        };
      }
      if ($('closeJobModal')) {
        $('closeJobModal').onclick = () => {
          const modal = $('jobModal');
          if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
          }
        };
      }
      if ($('confirmCreateJob')) {
        $('confirmCreateJob').onclick = async () => {
          if (!selectedForJob) return;
          const idx = summaryItems.indexOf(selectedForJob);
          if (idx < 0) return;
          const added = await addJobForIndex(idx);
          if (added) {
            const modal = $('jobModal');
            if (modal) {
              modal.classList.add('hidden');
              modal.classList.remove('flex');
            }
          }
        };
      }
    }

    function renderFileList() {
      const list = document.querySelector('.file-list');
      if (!list) return;
      if (currentFiles.length === 0) {
        list.innerHTML = '<p>No files attached.</p>';
        return;
      }
      list.innerHTML = '';

      currentFiles.forEach((f, i) => {
        const clean = f.startsWith('/') ? f.substring(1) : f;
        const url = f.startsWith('http') ? f : `/${clean}`;
        const isPdf = isPdfPath(f);

        const itemDiv = document.createElement('div');
        itemDiv.className = 'file-item flex items-center justify-between py-2';

        const leftDiv = document.createElement('div');
        leftDiv.className = 'flex items-center gap-3';

        const iconDiv = document.createElement('div');
        iconDiv.className = 'file-icon w-[28px] h-[28px] flex-shrink-0';

        if (isPdf) {
          iconDiv.innerHTML = `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-white text-[8px] font-bold text-[#1F192F]">PDF</div>`;
          generateGenericPdfThumbnail(iconDiv, url);
        } else {
          const ext = f.split('.').pop().toLowerCase();
          if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
            const imgStyle = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; object-fit: cover; background: #fff;";
            iconDiv.innerHTML = `<img src="${url}" style="${imgStyle}" alt="File">`;
          } else {
            iconDiv.innerHTML = `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-[#F9FAFB] text-[#CCC] text-[8px] font-bold">${ext.toUpperCase().substring(0, 3)}</div>`;
          }
        }

        const nameLink = document.createElement('a');
        nameLink.href = url;
        nameLink.target = "_blank";
        nameLink.className = "font-semibold text-[#BF0B1B]";
        nameLink.textContent = clean.split('/').pop();

        leftDiv.appendChild(iconDiv);
        leftDiv.appendChild(nameLink);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-file-btn text-[#BF0B1B]';
        removeBtn.dataset.index = i;
        removeBtn.textContent = 'Remove';

        itemDiv.appendChild(leftDiv);
        itemDiv.appendChild(removeBtn);
        list.appendChild(itemDiv);
      });
      list.querySelectorAll('.remove-file-btn').forEach(btn => {
        btn.onclick = (e) => {
          const idx = parseInt(e.target.dataset.index);
          currentFiles.splice(idx, 1);
          renderFileList();
        };
      });
    }

    function buildOrderPayload(includeItems = true) {
      const subtotal = parseFloat(($('subtotalAmount')?.textContent || '0').replace(/[^0-9.]/g, '')) || 0;
      const tax = parseFloat(($('taxAmount')?.textContent || '0').replace(/[^0-9.]/g, '')) || 0;
      const total = parseFloat(($('totalAmount')?.textContent || '0').replace(/[^0-9.]/g, '')) || 0;
      return {
        customer_name: $('customerName')?.value || '',
        customer_id: selectedCustomerId || initialCustomerId || null,
        customer_phone: $('customerContact')?.value || '',
        customer_email: selectedCustomerEmail || initialCustomerEmail || '',
        customer_address: $('billingAddress')?.value || '',
        customer_po: $('customerPO')?.value || '',
        payment_terms: $('paymentTerms')?.value || '',
        status: $('status')?.value || 'in-progress',
        priority: $('priority')?.value || 'low',
        payment_status: $('paymentStatus')?.value || 'unpaid',
        shipped_status: $('shippedStatus')?.value || 'not_shipped',
        currency_code: $('currencyCode')?.value || 'GBP',
        customer_tier: $('customerTier')?.value || 'gold',
        sales_person: (windowUser && windowUser.fullName) ? windowUser.fullName : ($('salesPerson')?.value || ''),
        customer_notes: $('customerNotes')?.value || '',
        subtotal, tax_amount: tax, total_amount: total,
        attachments: currentFiles.join(','),
        items: includeItems ? summaryItems.map(i => ({
          id: i.id,
          itemId: i.itemId || null,
          quotation_item_id: i.quotation_item_id || i.quotationItemId || null,
          itemTitle: i.title, itemSubtitle: i.subtitle,
          price: i.price, quantity: i.quantity, total: (i.price || 0) * (i.quantity || 0),
          ordered_date: i.ordered_date || null,
          production_due_date: i.production_due_date || null,
          ship_by_date: i.ship_by_date || null,
          delivery_due_date: i.delivery_due_date || null,
          estimated_low: i.estimated_low || null,
          estimated_moderate: i.estimated_moderate || null,
          is_subcontracted: !!i.is_subcontracted,
          vendor_id: i.vendor_id != null ? Number(i.vendor_id) : null,
        })) : []
      };
    }

    async function upsertSalesOrder(includeItems = true) {
      const payload = buildOrderPayload(includeItems);
      const id = lastCreatedSalesOrderId;
      const url = id ? `/api/sales-orders/${id}` : '/api/sales-orders/add';
      const method = id ? 'PUT' : 'POST';
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (res.ok && (data.ok || data.success) && (data.order || data.salesOrder)) {
        const o = data.order || data.salesOrder;
        lastCreatedSalesOrderId = o.id || lastCreatedSalesOrderId;
        syncIdentifiers(o);
        if (Array.isArray(o.items)) {
          // Sync returned IDs to summary items in order (supports duplicate part + qty lines).
          const hasCatalogId = (x) => {
            const id = x.itemId ?? x.item_id;
            return id != null && id !== '';
          };
          const returnedCatalog = o.items.filter(hasCatalogId);
          const used = new Set();
          const approxEq = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 0.02;
          for (let i = 0; i < summaryItems.length; i++) {
            const local = summaryItems[i];
            if (!local || local.id) continue;
            const match = matchServerCatalogRow(local, returnedCatalog, used, approxEq);
            if (match) {
              syncSummaryItemFromServerRow(local, match);
              used.add(match.id);
            }
          }
        }
        return o;
      }
      throw new Error(data.message || 'Failed to save');
    }

    function canAutoSaveOrder() {
      const customerName = $('customerName')?.value?.trim();
      return Boolean(customerName);
    }

    async function ensureOrderExists() {
      if (!lastCreatedSalesOrderId) {
        if (!canAutoSaveOrder()) return;
        try { await upsertSalesOrder(true); } catch (e) { console.warn(e); }
      }
    }

    async function ensureItemPersisted(index) {
      if (!canAutoSaveOrder()) return;
      await ensureOrderExists();
      if (!summaryItems[index]?.id) {
        try {
          await upsertSalesOrder(true);
          await ensureItemIdsFromServer();
        } catch (e) {
          console.error('Auto-save failed:', e);
          Swal.fire('Auto-Save Error', 'Failed to save order updates. Please check required fields.', 'error');
          throw e;
        }
      }
    }

    async function handleSave() {
      const customerNameEl = $('customerName');
      if (!customerNameEl) {
        Swal.fire('Error', 'Customer name field not found', 'error');
        return;
      }
      const customerName = customerNameEl.value?.trim();
      if (!customerName) {
        Swal.fire('Required', 'Customer Name is required', 'warning');
        return;
      }
      const shippedStatusEl = $('shippedStatus');
      const shippedVal = (shippedStatusEl?.value || '').toLowerCase();
      if (shippedVal === 'shipped') {
        const confirm = await Swal.fire({
          title: 'Finish Sales Order',
          html: 'Mark this order as <strong>Shipped</strong>?<br><br>This will deduct inventory and update job quantities.',
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Yes, mark as shipped',
          cancelButtonText: 'Cancel'
        });
        if (!confirm.isConfirmed) return;
      }
      const subtotalEl = $('subtotalAmount');
      const taxEl = $('taxAmount');
      const totalEl = $('totalAmount');
      const subtotal = parseFloat((subtotalEl?.textContent || '0').replace(/[^0-9.]/g, '')) || 0;
      const tax = parseFloat((taxEl?.textContent || '0').replace(/[^0-9.]/g, '')) || 0;
      const total = parseFloat((totalEl?.textContent || '0').replace(/[^0-9.]/g, '')) || 0;
      const customerContactEl = $('customerContact');
      const billingAddressEl = $('billingAddress');
      const customerPOEl = $('customerPO');
      const paymentTermsEl = $('paymentTerms');
      const statusEl = $('status');
      const priorityEl = $('priority');
      const paymentStatusEl = $('paymentStatus');
      const currencyCodeEl = $('currencyCode');
      const customerTierEl = $('customerTier');
      const salesPersonEl = $('salesPerson');
      const expirationDateEl = $('expirationDate');
      const quotedDateEl = $('quotedDate');
      const lowPriorityDateEl = $('lowPriorityDate');
      const moderatePriorityDateEl = $('moderatePriorityDate');
      const highPriorityDateEl = $('highPriorityDate');
      const customerNotesEl = $('customerNotes');
      const payload = {
        sales_order_number: getCurrentSalesOrderNumber(),
        customer_name: customerName,
        customer_id: selectedCustomerId || initialCustomerId || null,
        customer_phone: customerContactEl?.value || '',
        customer_email: selectedCustomerEmail || initialCustomerEmail || '',
        customer_address: billingAddressEl?.value || '',
        customer_po: customerPOEl?.value || '',
        payment_terms: paymentTermsEl?.value || '',
        payment_terms: paymentTermsEl?.value || '',
        status: (statusEl?.value === 'draft') ? 'pending' : (statusEl?.value || 'in-progress'),
        priority: priorityEl?.value || 'low',
        payment_status: paymentStatusEl?.value || 'unpaid',
        shipped_status: shippedStatusEl?.value || 'not_shipped',
        currency_code: currencyCodeEl?.value || 'GBP',
        customer_tier: customerTierEl?.value || 'gold',
        sales_person: (windowUser && windowUser.fullName) ? windowUser.fullName : (salesPersonEl?.value || ''),
        expiration_date: expirationDateEl?.value || '',
        quoted_date: quotedDateEl?.value || '',
        low_priority_date: lowPriorityDateEl?.value || '',
        moderate_priority_date: moderatePriorityDateEl?.value || '',
        high_priority_date: highPriorityDateEl?.value || '',
        customer_notes: customerNotesEl?.value || '',
        subtotal,
        tax_amount: tax,
        total_amount: total,
        include_tax: $('includeTaxToggle')?.checked !== false,
        attachments: currentFiles.join(','),
        items: [
          ...summaryItems.map(i => ({
            id: i.id,
            itemId: i.itemId || null,
            itemTitle: i.title,
            itemSubtitle: i.subtitle,
            price: i.price,
            quantity: i.quantity,
            total: (i.price || 0) * (i.quantity || 0),
            ordered_date: i.ordered_date || null,
            production_due_date: i.production_due_date || null,
            ship_by_date: i.ship_by_date || null,
            delivery_due_date: i.delivery_due_date || null,
            estimated_low: i.estimated_low || null,
            estimated_moderate: i.estimated_moderate || null,
            is_subcontracted: !!i.is_subcontracted,
            vendor_id: i.vendor_id != null ? Number(i.vendor_id) : null,
          })),
          ...additionalCosts.map((a) => ({
            id: null,
            itemId: null,
            itemTitle: a.name,
            itemSubtitle: 'Additional Cost',
            price: Number(a.amount) || 0,
            quantity: 1,
            total: Number(a.amount) || 0,
            ordered_date: null,
            production_due_date: null,
            ship_by_date: null,
            delivery_due_date: null,
            estimated_low: null,
            estimated_moderate: null
          }))
        ]
      };
      const id = lastCreatedSalesOrderId;
      const url = id ? `/api/sales-orders/${id}` : '/api/sales-orders/add';
      const method = id ? 'PUT' : 'POST';
      try {
        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'include'
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.message || 'Save failed');
        }
        const order = data.salesOrder || {};
        lastCreatedSalesOrderId = order.id || data.salesOrderId;
        syncIdentifiers(order);
        if ($('createSalesOrderBtn')) $('createSalesOrderBtn').textContent = 'Update Sales Order';
        if (salesOrderComments.length > 0 && lastCreatedSalesOrderId) {
          for (const c of salesOrderComments) {
            try {
              const commentRes = await fetch('/api/sales-order-comments/add', {
                method: 'POST', 
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                  sales_order_id: lastCreatedSalesOrderId, 
                  comment: c.comment, 
                  created_by: c.created_by, 
                  attachment_path: c.attachment_path || null,
                  mentioned_user_ids: c.mentions || []
                })
              });
              const commentData = await commentRes.json().catch(() => ({}));
              
              if (commentRes.ok && commentData.comment?.id && c.reaction) {
                try {
                  await fetch('/api/internal-note-reactions/add', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      note_id: commentData.comment.id,
                      note_type: 'sales_order',
                      emoji: c.reaction
                    }),
                    credentials: 'include'
                  });
                } catch (reErr) {
                  console.error('Failed to save reaction for comment', commentData.comment.id, reErr);
                }
              }
            } catch (err) {
              console.error('Failed to save comment', err);
            }
          }
          salesOrderComments = [];
        }
        const successMsg = shippedVal === 'shipped'
          ? 'Order marked as shipped. Inventory has been deducted.'
          : 'Sales Order saved successfully!';
        Swal.fire('Success', successMsg, 'success');
        await loadItemJobs();
        await checkAndPromptForMissingJobs();
        updateCustomerLockState();
        setSalesOrderMode('view');
        resetDirty();
      } catch (err) {
        Swal.fire('Error', err.message, 'error');
      }
    }

    function updateCustomerLockState() {
      // User requested to keep same functionality as Quotation
      // So we do NOT lock the customer name even if items/jobs exist.
      const custName = $('customerName');
      if (custName) custName.readOnly = !isEditMode;
    }

    function hasAnyJobs() {
      return Object.values(jobsIndex).some((list) => list && list.length > 0);
    }

    async function initInternalNotesComponent() {
      const container = document.querySelector('[data-component="internal-notes"]');
      if (!container || !window.InternalNotesComponent) return null;

      const renderAttachmentPreviewHelper = async (container, path) => {
        if (!container || !path) return;
        const url = normalizeFileUrl(path);
        const isPdf = isPdfPath(path);

        const styleBase = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; display: flex; align-items: center; justify-content: center;";

        if (isPdf) {
          container.innerHTML = `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-white text-[8px] font-bold text-[#1F192F]" style="${styleBase} background: #fff; color: #1F192F; font-size: 8px; font-weight: 700;">PDF</div>`;
          await generateGenericPdfThumbnail(container, url);
        } else {
          const ext = path.split('.').pop().toLowerCase();
          if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
            const imgStyle = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; object-fit: cover; background: #fff;";
            container.innerHTML = `<img src="${url}" style="${imgStyle}" alt="File">`;
          } else {
            container.innerHTML = `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-[#F9FAFB] text-[#CCC] text-[8px] font-bold" style="${styleBase} background: #F9FAFB; color: #CCC; font-size: 8px; font-weight: 700;">${ext.toUpperCase().substring(0, 3)}</div>`;
          }
        }
      };

      const contextKey = lastCreatedSalesOrderId || getQueryParam('id');
      if (contextKey) {
        container.dataset.contextKey = `salesOrder:${contextKey}`;
      }
      const api = window.InternalNotesComponent.init(container, {
        renderAttachmentPreview: renderAttachmentPreviewHelper,
        contextKey: contextKey ? `salesOrder:${contextKey}` : '',
        quotationId: contextKey, // Using quotationId key as it's generic in internal-notes
        markReadUrl: '/api/sales-order-comments/mark-read-bulk',
        reactionAddUrl: '/api/internal-note-reactions/add',
        reactionNoteType: 'sales_order'
      });
      if (!api) return null;
      internalNotesApi = api;
      const initialContextId = lastCreatedSalesOrderId || getQueryParam('id');
      if (initialContextId) {
        container.dataset.contextKey = `salesOrder:${initialContextId}`;
      }
      if (container.dataset.internalNotesEventsBound === 'true') {
        return api;
      }
      container.dataset.internalNotesEventsBound = 'true';
      container.addEventListener('internal-notes:attach-request', async () => {
        if (!lastCreatedSalesOrderId) {
          Swal.fire('Info', 'Save the sales order first to attach a file.', 'info');
          return;
        }
        const input = document.getElementById('noteAttachmentInput');
        if (input) input.click();
      });
      container.addEventListener('internal-notes:file-selected', async (event) => {
        const file = event.detail?.file;
        if (!file) return;
        try {
          await ensureOrderExists();
          if (!lastCreatedSalesOrderId) {
            Swal.fire('Info', 'Save the sales order first to attach a file.', 'info');
            return;
          }
          const formData = new FormData();
          formData.append('file', file);
          if (cachedSalesOrderNumber) formData.append('order_number', cachedSalesOrderNumber);
          formData.append('sales_order_id', String(lastCreatedSalesOrderId));
          const res = await fetch('/api/sales-order-comments/upload', { method: 'POST', body: formData });
          const data = await res.json();
          if (res.ok && data.ok && data.filePath) {
            pendingNoteAttachment = data.filePath;
            api.setAttachment(data.filePath, file.name);
            Swal.fire('Success', 'Attachment uploaded. It will be added to your next note.', 'success');
          } else {
            Swal.fire('Error', data.message || 'Upload failed', 'error');
          }
        } catch (err) {
          Swal.fire('Error', err.message || 'Upload failed', 'error');
        }
      });
      container.addEventListener('internal-notes:send', async (event) => {
        const text = event.detail?.text || '';
        const attachmentPath = pendingNoteAttachment;
        const mentions = event.detail?.mentions || [];
        if (!text && !attachmentPath) return;

        if (!lastCreatedSalesOrderId) {
          // Optimistic Add
          const user = windowUser?.fullName || 'You';
          salesOrderComments.push({
            comment: text,
            created_by: user,
            attachment_path: pendingNoteAttachment,
            mentions: mentions,
            reaction: null
          });
          api.appendNote({
            message: text,
            attachmentPath: pendingNoteAttachment,
            isSelf: true,
            avatarUrl: '',
            timeLabel: 'Just now',
            authorName: user,
            commentId: null
          });
          pendingNoteAttachment = null;
          return;
        }

        const user = windowUser?.fullName || 'You';
        const messageText = text || 'Attachment';
        try {
          const res = await fetch('/api/sales-order-comments/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sales_order_id: lastCreatedSalesOrderId, comment: messageText, created_by: user, attachment_path: attachmentPath || null, mentioned_user_ids: mentions })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data?.message || 'Failed to save note');
          api.appendNote({
            message: messageText,
            attachmentPath,
            isSelf: true,
            avatarUrl: '',
            timeLabel: 'Just now',
            authorName: user,
            commentId: data?.comment?.id || null
          });
          pendingNoteAttachment = null;
          markDirty();
        } catch (err) {
          console.error('Failed to save comment instantly:', err);
          Swal.fire('Error', 'Failed to save note. Please try again.', 'error');
        }
      });
      container.addEventListener('internal-notes:reaction', (event) => {
        const { noteAuthor, noteMessage, emoji } = event.detail;
        console.log('[Debug] Received offline reaction for SO:', { noteAuthor, noteMessage, emoji });
        
        const note = salesOrderComments.find(n => n.created_by === noteAuthor && n.comment === noteMessage);
        if (note) {
          note.reaction = emoji;
          console.log('[Debug] Updated local SO note with reaction:', note);
        }
      });

      container.addEventListener('internal-notes:attachment-removed', () => {
        pendingNoteAttachment = null;
      });
      return api;
    }

    async function initCustomerNotesComponent() {
      const container = document.querySelector('[data-component="comments"]');
      if (!container || !window.CustomerNotesComponent) return;
      window.CustomerNotesComponent.init(container);
    }

    async function handleAddItemOrUpdate(e) {
      e.preventDefault();
      const btn = $('btnAddItem');
      if (btn) {
        if (btn.disabled) return;
        btn.disabled = true;
      }
      try {
      const title = $('itemTitle').value.trim();
      const subtitle = $('itemSubtitle').value.trim();
      const price = parseFloat($('itemPrice').value);
      const qty = parseInt($('itemQty').value);
      const selectedItemId = document.getElementById('selectedItemId')?.value;
      if (!title) {
        Swal.fire('Missing Info', 'Please enter an item title or select from inventory', 'warning');
        return;
      }
      // Check if price valid? Quotation allows 0? Let's check isNaN
      if (isNaN(price)) {
        Swal.fire('Invalid Price', 'Price must be a number', 'warning');
        return;
      }

      if (activeSummaryIndex >= 0 && summaryItems[activeSummaryIndex]) {
        // Update existing
        const existing = summaryItems[activeSummaryIndex];
        existing.title = title;
        existing.subtitle = subtitle;
        existing.price = price;
        const hasJob = existing.id && jobsForItem(existing.id).length > 0;
        if (!hasJob) existing.quantity = isNaN(qty) ? 1 : qty;
        if (selectedItemId) existing.itemId = selectedItemId;

        // Reset mode
        activeSummaryIndex = -1;
        const btn = $('btnAddItem');
        if (btn) {
          btn.textContent = 'Add Item';
          btn.onclick = (e) => handleAddItemOrUpdate(e);
        }
        const clearBtn = $('btnClearSelection');
        if (clearBtn) {
          clearBtn.classList.add('hidden');
        }
        Swal.fire('Updated', 'Item updated in list', 'success');
      } else {
        // Add New
        summaryItems.push({
          title,
          subtitle,
          price,
          quantity: isNaN(qty) ? 1 : qty,
          unit: 'Unit',
          itemId: selectedItemId,
          is_subcontracted: false,
          vendor_id: null,
        });
      }

      $('itemTitle').value = '';
      $('itemSubtitle').value = '';
      $('itemPrice').value = '';
      $('itemQty').value = '1';
      if (document.getElementById('selectedItemId')) document.getElementById('selectedItemId').value = '';
      const itemSuggestions = document.getElementById('itemSuggestions');
      if (itemSuggestions) {
        itemSuggestions.classList.add('hidden');
        itemSuggestions.style.removeProperty('display');
      }
      renderSummaryItems();
      // Scroll to newly added item
      const itemsBody = document.getElementById('summaryItemsBody');
      if (itemsBody) itemsBody.scrollTop = itemsBody.scrollHeight;
      markDirty();
    } finally {
      if (btn) btn.disabled = false;
    }
    }

    async function init() {
      // Add New uses ?new=1 - never merge with sessionStorage/previous slug (match Quotation behavior)
      const forceNew = getQueryParam('new') === '1';
      let id = forceNew ? null : getQueryParam('id');
      if (!id && !forceNew) id = new URL(window.location.href).searchParams.get('id');
      if (!id && !forceNew) id = sessionStorage.getItem('editSalesOrderId');
      if (forceNew || !id) sessionStorage.removeItem('editSalesOrderId');
      if (id && $('headerOrderNo')) $('headerOrderNo').textContent = 'Loading...';
      window.__salesOrderSuppressDirty = true;
      if (!id) {
        draftSalesOrderNumber = await fetchNextSalesOrderNumber();
      }
      resetState(!!id);
      itemCatalogCache.clear();
      await fetchCurrentUser();
      bindDirtyTracking();
      bindSectionToggles(root);

      // Re-calculate items list height on every window resize
      window.addEventListener('resize', adjustItemsListHeight);
      // Pre-load PDF.js
      loadSalesOrderPdfJs().catch(err => console.warn('PDF.js pre-load failed', err));

      // Load dynamic components (important for pages/ version)
      await loadSalesOrderComponents(root);
      bindTimelineAutoCalc();

      await initInternalNotesComponent();
      await initCustomerNotesComponent();
      if ($('customerName')) {
        $('customerName').oninput = (e) => fetchCustomerSuggestions(e.target.value);
        $('customerName').addEventListener('focus', () => {
          if (!isEditMode) setSalesOrderMode('edit');
        });
      }
      if ($('includeTaxToggle')) {
        $('includeTaxToggle').onchange = () => {
          renderSummaryItems();
          markDirty();
        };
      }
      async function openAddAdditionalCostDialog() {
        const { value: formValues } = await Swal.fire({
          title: 'Add additional cost',
          html: '<label class="block text-left text-[14px] font-bold mb-1">Name</label>' +
            '<input id="swal-cost-name-so" class="swal2-input mt-0" placeholder="e.g. Carriage Cost">' +
            '<label class="block text-left text-[14px] font-bold mb-1 mt-4">Amount (£)</label>' +
            '<input id="swal-cost-amount-so" type="number" class="swal2-input mt-0" placeholder="0.00">',
          focusConfirm: false,
          showCancelButton: true,
          confirmButtonText: 'Add',
          preConfirm: () => {
            const name = document.getElementById('swal-cost-name-so')?.value?.trim();
            const amount = document.getElementById('swal-cost-amount-so')?.value;
            if (!name || amount === '' || amount === undefined) {
              Swal.showValidationMessage('Please enter both name and amount');
              return false;
            }
            return { name, amount: parseFloat(amount) };
          }
        });
        if (formValues) {
          additionalCosts.push({ name: formValues.name, amount: formValues.amount });
          renderSummaryItems();
          markDirty();
        }
      }
      if ($('btnAddOther')) {
        $('btnAddOther').onclick = (e) => {
          e.preventDefault();
          openAddAdditionalCostDialog();
        };
      }
      if ($('btnAddAdditionalCostSO')) {
        $('btnAddAdditionalCostSO').onclick = (e) => {
          e.preventDefault();
          openAddAdditionalCostDialog();
        };
      }


      if ($('btnAddItem')) {
        $('btnAddItem').onclick = handleAddItemOrUpdate;
      }

      const editSoBtn = $('editSalesOrderBtn');
      if (editSoBtn) {
        editSoBtn.onclick = () => setSalesOrderMode('edit');
      }

      if ($('btnCreateNewItem')) {
        $('btnCreateNewItem').onclick = (e) => {
          e.preventDefault();
          if (window.CreateItemModal) {
            window.CreateItemModal.open((newItem) => {
              if ($('itemTitle')) $('itemTitle').value = newItem.title || '';
              if ($('itemSubtitle')) $('itemSubtitle').value = newItem.subtitle || '';
              if ($('itemPrice')) $('itemPrice').value = newItem.price || 0;
              if ($('itemQty')) $('itemQty').value = 1;
              if ($('selectedItemId')) $('selectedItemId').value = newItem.id || '';

              activeSummaryIndex = -1;
              const btn = $('btnAddItem');
              if (btn) {
                btn.textContent = 'Add Item';
                btn.onclick = (e) => handleAddItemOrUpdate(e);
              }
              const clearBtn = $('btnClearSelection');
              if (clearBtn) {
                clearBtn.classList.add('hidden');
              }

              const itemSuggestions = $('itemSuggestions');
              if (itemSuggestions) {
                itemSuggestions.classList.add('hidden');
                itemSuggestions.style.removeProperty('display');
              }

              renderSummaryItems();
            });
          } else {
            console.warn('CreateItemModal component not initialized');
          }
        };
      }
      if ($('btnClearSelection')) {
        $('btnClearSelection').onclick = (e) => {
          e.preventDefault();
          clearItemSelection();
        };
      }

      function clearItemSelection() {
        activeSummaryIndex = -1;
        const titleEl = $('itemTitle');
        const subEl = $('itemSubtitle');
        const priceEl = $('itemPrice');
        const qtyEl = $('itemQty');
        const selIdEl = $('selectedItemId');
        const lbl = document.getElementById('activeItemLabel');

        if (titleEl) titleEl.value = '';
        if (subEl) subEl.value = '';
        if (priceEl) priceEl.value = '';
        if (qtyEl) qtyEl.value = '1';
        if (selIdEl) selIdEl.value = '';
        if (lbl) lbl.textContent = '';

        const btn = $('btnAddItem');
        if (btn) {
          btn.textContent = 'Add Item';
          btn.onclick = handleAddItemOrUpdate;
        }

        const clearBtn = $('btnClearSelection');
        if (clearBtn) {
          clearBtn.classList.add('hidden');
        }

        showItemPanels(false);
        renderSummaryItems(); // Re-render to clear row highlights
      }

      // Expose to window if needed, or keep internal. 
      // Since button is bound here, internal is fine.

      const itemTitleInput = document.getElementById('itemTitle');
      if (itemTitleInput) {
        itemTitleInput.addEventListener('input', (e) => {
          fetchItemSuggestions(e.target.value);
        });
        itemTitleInput.addEventListener('focus', () => {
          if (!isEditMode) setSalesOrderMode('edit');
        });
        const onItemSuggestionsOutsideClick = (e) => {
          if (!isActiveInstance()) return;
          const suggestionsBox = document.getElementById('itemSuggestions');
          if (suggestionsBox && !itemTitleInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
            suggestionsBox.classList.add('hidden');
          }
        };
        on(document, 'click', onItemSuggestionsOutsideClick);
      }
      const fileInput = $('fileInput');
      const uploadBtn = document.getElementById('uploadOrderFileBtn');
      if (uploadBtn && fileInput) {
        uploadBtn.onclick = () => {
          if (!isEditMode) setSalesOrderMode('edit');
          fileInput.click();
        };
      }
      if (fileInput) {
        fileInput.onchange = async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          const formData = new FormData();
          if (cachedSalesOrderNumber) formData.append('order_number', cachedSalesOrderNumber);
          if (lastCreatedSalesOrderId) formData.append('sales_order_id', String(lastCreatedSalesOrderId));
          formData.append('file', file);
          try {
            const res = await fetch('/api/sales-order-file', { method: 'POST', body: formData });
            const data = await res.json();
            if (data.ok && data.filePath) {
              currentFiles.push(data.filePath);
              renderFileList();
              Swal.fire('Success', 'File uploaded successfully', 'success');
            } else {
              Swal.fire('Error', data.message || 'Upload failed', 'error');
            }
          } catch (err) {
            Swal.fire('Error', err.message || 'Upload failed', 'error');
          }
        };
      }
      const createBtn = $('createSalesOrderBtn');
      const editBtn = $('editSalesOrderBtn');
      if (createBtn) {
        createBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          handleSave();
        };
      }
      if (editBtn) {
        editBtn.onclick = () => {
          setSalesOrderMode('edit');
          showToast('You are now in edit mode.');
        };
      }
      if ($('previewSalesOrderBtn')) {
        $('previewSalesOrderBtn').onclick = () => {
          if (!lastCreatedSalesOrderId) { Swal.fire('Info', 'Save first.', 'info'); return; }
          const url = window.location.pathname.includes('/dashboard/') ? `views/sales-order-preview.html?id=${lastCreatedSalesOrderId}` : `sales-order-preview.html?id=${lastCreatedSalesOrderId}`;
          window.open(url, '_blank');
        };
      }
      const calcBtn = $('btnCalcEstimates');
      if (calcBtn) {
        calcBtn.onclick = () => {
          const base = $('itlProd').value || $('itlOrdered').value;
          if (!base) return Swal.fire('Info', 'Select Ordered/Production Due first', 'info');
          const d = new Date(base);
          const plus = (days) => { const r = new Date(d); r.setDate(r.getDate() + days); return r.toISOString().split('T')[0]; };
          $('itlLow').value = plus(1);
          $('itlModerate').value = plus(3);
        };
      }
      const headerInfo = $('orderHeaderInfo');
      if (headerInfo) headerInfo.classList.remove('hidden');
      if ($('openJobModalLeft')) {
        $('openJobModalLeft').onclick = () => {
          const modal = $('jobModal');
          if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
          }
          renderJobItems(summaryItems);
        };
      }
      if (id) {
        console.log('SalesOrder Init: Found ID', id);
        try {
          const res = await fetch(`/api/sales-orders/${id}`, { credentials: 'include' });
          console.log('SalesOrder Init: Fetch status', res.status);
          const data = await res.json();
          if (data.ok && data.order) {
            const o = data.order;
            lastCreatedSalesOrderId = o.id;
            const notesContainer = document.querySelector('[data-component="internal-notes"]');
            if (notesContainer && lastCreatedSalesOrderId) {
              notesContainer.dataset.contextKey = `salesOrder:${lastCreatedSalesOrderId}`;
            }
            initialCustomerId = o.customer?.id;
            initialCustomerEmail = o.customer_email;
            syncIdentifiers(o);
            if ($('createSalesOrderBtn')) $('createSalesOrderBtn').textContent = 'Update Sales Order';
            if ($('customerName')) $('customerName').value = o.customer_name || '';
            if ($('customerContact')) {
              $('customerContact').innerHTML = `<option value="${o.customer_phone || ''}">${o.customer_phone || 'Primary contact'}</option>`;
              $('customerContact').value = o.customer_phone || '';
            }
            if ($('status')) $('status').value = o.status || 'in-progress';
            if ($('priority')) $('priority').value = o.priority || 'low';
            if ($('paymentStatus')) $('paymentStatus').value = o.payment_status || 'unpaid';
            if ($('shippedStatus')) $('shippedStatus').value = o.shipped_status || 'not_shipped';
            if ($('customerPO')) $('customerPO').value = o.customer_po || '';
            if ($('billingAddress')) $('billingAddress').value = o.customer_address || '';
            if ($('paymentTerms')) $('paymentTerms').value = o.payment_terms || '';
            if ($('currencyCode')) $('currencyCode').value = o.currency_code || 'GBP';
            if ($('customerTier')) $('customerTier').value = o.customer_tier || 'gold';
            if ($('salesPerson')) $('salesPerson').value = o.sales_person || '';
            if ($('customerNotes')) $('customerNotes').value = o.customer_notes || '';
            refreshPocDropdownFromCustomer();
            if ($('includeTaxToggle')) $('includeTaxToggle').checked = o.include_tax !== false;
            if ($('headerOrderNo')) $('headerOrderNo').textContent = o.sales_order_number || `SO-${o.id}`;
            const linkageBanner = document.getElementById('salesOrderLinkageBanner');
            const linkageJobsList = document.getElementById('linkageJobsList');
            const linkagePoLabel = document.getElementById('linkagePoLabel');
            const linkagePoList = document.getElementById('linkagePoList');
            const linkageQuotationLabel = document.getElementById('linkageQuotationLabel');
            const linkageQuotationList = document.getElementById('linkageQuotationList');
            isFromQuotation = Boolean(o.quotation || o.quotation_id);
            if (linkageBanner && (o.quotation || o.quotation_id || o.linked_jobs?.length || o.linked_purchase_orders?.length)) {
              linkageBanner.classList.remove('hidden');
              if (o.quotation || o.quotation_id) {
                const q = o.quotation || { id: o.quotation_id, quotation_number: 'QT-' + (o.quotation_id || '') };
                if (linkageQuotationLabel) linkageQuotationLabel.classList.remove('hidden');
                if (linkageQuotationList) linkageQuotationList.innerHTML = `<a href="/dashboard/index.html?view=create-quotation&id=${q.id}" target="_blank" class="text-[#2563eb] font-semibold mr-2">${q.quotation_number || 'QT#' + q.id}</a>`;
              } else if (linkageQuotationLabel) linkageQuotationLabel.classList.add('hidden');
              if (linkageJobsList) {
                linkageJobsList.innerHTML = (o.linked_jobs || []).map(j =>
                  `<a href="/dashboard/index.html?view=edit-job&id=${j.id}" target="_blank" class="text-[#2563eb] font-semibold mr-2">#${j.job_number || j.id}</a>`
                ).join('');
              }
              if (o.linked_purchase_orders?.length && linkagePoLabel && linkagePoList) {
                linkagePoLabel.classList.remove('hidden');
                linkagePoList.innerHTML = (o.linked_purchase_orders || []).map(po =>
                  `<a href="/dashboard/index.html?view=purchase-orders/create-purchase-order&id=${po.id}" target="_blank" class="text-[#2563eb] font-semibold mr-2">${po.po_number || 'PO#' + po.id}</a>`
                ).join('');
              } else if (linkagePoLabel) linkagePoLabel.classList.add('hidden');
            } else if (linkageBanner) linkageBanner.classList.add('hidden');
            (function renderQuickBooksSalesOrderBanner(order) {
              const wrap = document.getElementById('salesOrderQuickBooksBanner');
              const body = document.getElementById('salesOrderQuickBooksBody');
              if (!wrap || !body) return;
              const qb = order.quickbooks;
              if (!qb || (!qb.salesOrderTxnId && !qb.invoiceTxnId)) {
                wrap.classList.add('hidden');
                return;
              }
              wrap.classList.remove('hidden');
              body.innerHTML = '';
              if (qb.fullyInvoicedHint) {
                const span = document.createElement('span');
                span.className = 'inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800';
                span.textContent = 'Fully invoiced in QuickBooks (no open balance)';
                body.appendChild(span);
              } else if (qb.balance != null && qb.balance !== '') {
                const n = Number(qb.balance);
                if (!Number.isNaN(n)) {
                  const s = document.createElement('span');
                  s.textContent = 'Open balance in QBO: ' + n.toFixed(2);
                  body.appendChild(s);
                }
              }
              if (qb.salesOrderUrl) {
                const a = document.createElement('a');
                a.href = qb.salesOrderUrl;
                a.target = '_blank';
                a.rel = 'noopener';
                a.className = 'font-semibold text-[#0f766e] underline';
                a.textContent = 'Open sales order in QuickBooks';
                body.appendChild(a);
              }
              if (qb.invoiceUrl) {
                const a = document.createElement('a');
                a.href = qb.invoiceUrl;
                a.target = '_blank';
                a.rel = 'noopener';
                a.className = 'font-semibold text-[#0f766e] underline';
                a.textContent = qb.invoiceDocNumber ? ('Open invoice #' + qb.invoiceDocNumber + ' in QuickBooks') : 'Open invoice in QuickBooks';
                body.appendChild(a);
              }
            })(o);
            if (o.items && Array.isArray(o.items)) {
              const hasCatalogId = (x) => {
                const id = x.itemId ?? x.item_id;
                return id != null && id !== '';
              };
              const catalogSource = o.items.filter(hasCatalogId);
              const additionalSource = o.items.filter((x) => !hasCatalogId(x));
              // Keep every DB line item as its own row (same part + qty may appear multiple times).
              summaryItems = catalogSource.map(x => ({
                id: x.id,
                itemId: x.itemId || x.item_id || null,
                quotation_item_id: x.quotation_item_id ?? x.quotationItemId ?? null,
                title: x.itemTitle || x.item_title,
                subtitle: x.itemSubtitle || x.item_subtitle,
                price: Number(x.price) || 0,
                quantity: Number(x.quantity) || 0,
                total: Number(x.total) || 0,
                ordered_date: x.ordered_date || null,
                production_due_date: x.production_due_date || null,
                ship_by_date: x.ship_by_date || null,
                delivery_due_date: x.delivery_due_date || null,
                estimated_low: x.estimated_low_priority_date || null,
                estimated_moderate: x.estimated_moderate_priority_date || null,
                is_subcontracted: !!(x.is_subcontracted ?? x.isSubcontracted),
                vendor_id: x.vendor_id != null ? Number(x.vendor_id) : (x.vendorId != null ? Number(x.vendorId) : null),
              }));
              additionalCosts = additionalSource.map((x) => ({
                name: x.itemTitle || x.item_title || 'Additional',
                amount: Number(x.total ?? x.price) || 0
              }));

              // --- Populate Linked Items Box ---
              const linkedBox = document.getElementById('linkedItemsList');
              if (linkedBox) {
                linkedBox.innerHTML = '';
                const links = [];

                // 1. Linked Jobs
                if (o.linked_jobs && Array.isArray(o.linked_jobs)) {
                  o.linked_jobs.forEach(job => {
                    links.push({
                      type: 'Job',
                      label: `Job #${job.job_number || job.id}`,
                      url: `/dashboard/index.html?view=edit-job&id=${job.id}`,
                      icon: 'fa-briefcase'
                    });
                  });
                }

                // 2. Linked Purchase Orders
                if (o.linked_purchase_orders && Array.isArray(o.linked_purchase_orders)) {
                  o.linked_purchase_orders.forEach(po => {
                    links.push({
                      type: 'PO',
                      label: `PO #${po.po_number || po.id}`,
                      url: `/dashboard/index.html?view=create-purchase-order&id=${po.id}`,
                      icon: 'fa-cart-shopping'
                    });
                  });
                }

                // 3. Linked Quotation
                if (o.quotation || o.quotation_id) {
                  const q = o.quotation || { id: o.quotation_id, quotation_number: 'QT-' + (o.quotation_id || '') };
                  links.push({
                    type: 'Quote',
                    label: `Quotation ${q.quotation_number || 'QT#' + q.id}`,
                    url: `/dashboard/index.html?view=create-quotation&id=${q.id}`,
                    icon: 'fa-file-invoice'
                  });
                } else if (o.quote_ref) {
                  links.push({
                    type: 'Quote',
                    label: `Quote #${o.quote_ref}`,
                    url: `/dashboard/index.html?view=create-quotation&id=${o.quote_ref_id || ''}`,
                    icon: 'fa-file-invoice'
                  });
                }

                // 4. Placeholder for CR
                // No data yet

                if (links.length === 0) {
                  linkedBox.innerHTML = '<p>No associated documents found.</p>';
                } else {
                  links.forEach(link => {
                    const item = document.createElement('a');
                    item.href = link.url;
                    item.target = '_blank';
                    item.className = 'flex items-center gap-2 rounded-lg border border-[#E2DEF9] bg-[#FCFCFD] px-3 py-2 text-[#1F192F] transition hover:border-[#BF0B1B] hover:text-[#BF0B1B] hover:shadow-sm no-underline';
                    item.innerHTML = `<i class="fa-solid ${link.icon} text-[#8B86A3]"></i> <span class="text-[13px] font-bold">${link.label}</span>`;
                    linkedBox.appendChild(item);
                  });
                }
              }
              // ---------------------------------

              renderSummaryItems();
              if (isFromQuotation) {
                const addRow = $('summaryAddRow');
                if (addRow) addRow.classList.add('hidden');
                const markupInput = $('salesOrderMarkup');
                if (markupInput) {
                  markupInput.oninput = () => { renderSummaryItems(); markDirty(); };
                  markupInput.onchange = () => renderSummaryItems();
                }
              }
            }
            if (o.attachments) {
              if (Array.isArray(o.attachments)) currentFiles = o.attachments;
              else if (typeof o.attachments === 'string') currentFiles = o.attachments.split(',').map(f => f.trim()).filter(Boolean);
              renderFileList();
            }
            if (o.comments && Array.isArray(o.comments) && internalNotesApi) {
              internalNotesApi.renderNotes(
                o.comments.map((c) => ({
                  id: c.id || c.comment_id || null,
                  comment: c.comment,
                  created_by: c.created_by || 'User',
                  attachment_path: c.attachment_path || null,
                  createdAt: c.createdAt || c.created_at || new Date().toISOString(),
                  reactions: c.reactions || [],
                  myReactions: c.myReactions || [],
                  readBy: c.readBy || [],
                })),
                { isCurrentUserName, getAvatarUrl, formatRelativeTime }
              );
              const noteId = getQueryParam('noteId');
              if (noteId) {
                setTimeout(() => {
                  internalNotesApi.highlightNote(noteId);
                  const url = new URL(window.location.href);
                  url.searchParams.delete('noteId');
                  window.history.replaceState({}, '', url.toString());
                }, 200);
              }
            }
            await loadItemJobs();
            const navEntry = performance.getEntriesByType('navigation')[0];
            const isReload = navEntry && navEntry.type === 'reload';
            if (isReload) {
              await checkAndPromptForMissingJobs();
            }
          }
        } catch (err) {
          console.error(err);
        }
        setSalesOrderMode('view');
        setupSalesOrderNumberEditable(false);
      } else {
        setSalesOrderMode('edit');
        if (editBtn) editBtn.classList.add('hidden');
        if ($('createSalesOrderBtn')) $('createSalesOrderBtn').textContent = 'Create Sales Order';
        setupSalesOrderNumberEditable(true);
      }
      window.__salesOrderSuppressDirty = false;
      resetDirty();
    }

    async function initSalesOrderPage(force = false) {
      if (!isActiveInstance()) return;
      if (salesOrderPageInitialized && !force) return;
      salesOrderPageInitialized = true;
      window.__salesOrderSuppressDirty = true;
      await init();
      window.__salesOrderSuppressDirty = false;
      resetDirty();
    }

    initSalesOrderPage(true);

    const jobsSearchLeft = document.getElementById('jobsSearchLeft');
    const jobsDD = document.getElementById('jobsSearchDropdown');
    function hideJobsDD() { if (jobsDD) { jobsDD.classList.add('hidden'); jobsDD.innerHTML = ''; } }
    function showJobsDD() { if (jobsDD) { jobsDD.classList.remove('hidden'); } }
    async function addJobForIndex(idx) {
      await ensureItemPersisted(idx);
      const persistedId = summaryItems[idx].id;
      const due = summaryItems[idx]?.production_due_date || null;
      if (!due) {
        hideJobsDD();
        Swal.fire('Production Due Required', 'Please set the Production Due Date before creating a job.', 'warning');
        return;
      }
      const qty = Number(summaryItems[idx]?.quantity || 0);
      const res = await fetch(`/api/sales-orders/${lastCreatedSalesOrderId}/items/${persistedId}/jobs`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          status: 'Active', priority: 'Active', due_date: due || null, ordered_qty: qty
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        Swal.fire('Error', data.message || 'Failed to add job.', 'error');
        return false;
      }
      hideJobsDD();
      jobsSearchLeft.value = '';
      await loadItemJobs();
      return true;
    }
    async function confirmAndAddJob(idx) {
      const custName = ($('customerName')?.value || '').trim();
      if (!custName) { Swal.fire('Required', 'Please enter the customer name first.', 'warning'); hideJobsDD(); return; }
      const statusVal = ($('status')?.value || '').toLowerCase();
      if (statusVal === 'draft') { Swal.fire('Not allowed', 'Please change the status. Associated jobs cannot be added while the order status is in Draft.', 'info'); hideJobsDD(); return; }
      const itemTitle = summaryItems[idx]?.title || 'this item';
      const res = await Swal.fire({
        title: 'Add to Associated Jobs?',
        text: `Are you sure you want to add “${itemTitle}” to the associated jobs?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#BF0B1B',
        cancelButtonColor: '#6b7280',
        confirmButtonText: 'Yes, add it'
      });
      if (res.isConfirmed) {
        const added = await addJobForIndex(idx);
        if (added) {
          Swal.fire('Added', 'Item has been added to the associated jobs.', 'success');
        }
      }
    }
    function renderJobsSuggestions(term) {
      if (!jobsDD) return;
      const custName = ($('customerName')?.value || '').trim();
      if (!custName) { Swal.fire('Required', 'Please enter the customer name first.', 'warning'); hideJobsDD(); return; }
      const statusVal = ($('status')?.value || '').toLowerCase();
      if (statusVal === 'draft') { Swal.fire('Not allowed', 'Please change the status. Associated jobs cannot be added while the order status is in Draft.', 'info'); hideJobsDD(); return; }
      const q = (term || '').toLowerCase();
      const filtered = summaryItems
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => {
          if (it?.id && jobsIndex[it.id] && jobsIndex[it.id].length > 0) return false;
          const t = (it.title || '').toLowerCase();
          return q ? (t.startsWith(q) || t.includes(q)) : true;
        });
      if (filtered.length === 0) { hideJobsDD(); return; }
      jobsDD.innerHTML = '';
      filtered.forEach(({ it, idx }) => {
        const div = document.createElement('div');
        div.className = 'suggestion-item px-4 py-2 text-[13px] text-[#1F192F] hover:bg-[#FFF7F7] cursor-pointer';
        div.innerHTML = `<div class="font-semibold">${it.title || ''}</div>`;
        div.onmousedown = () => confirmAndAddJob(idx);
        jobsDD.appendChild(div);
      });
      showJobsDD();
    }
    if (jobsSearchLeft) {
      jobsSearchLeft.addEventListener('input', (e) => renderJobsSuggestions(e.target.value));
      const onJobsDropdownOutsideClick = (e) => {
        if (!isActiveInstance()) return;
        if (jobsDD && !jobsDD.contains(e.target) && e.target !== jobsSearchLeft) { hideJobsDD(); }
      };
      on(document, 'click', onJobsDropdownOutsideClick);
    }

    // --- Manual Link PO Logic ---
    const linkPoModal = $('linkPoModal');
    const openLinkPoBtn = $('openLinkPoModal');
    const closeLinkPoBtn = $('closeLinkPoModal');
    const poSearchInput = $('poSearch');
    const poSuggestions = $('poSuggestions');
    const confirmLinkPoBtn = $('confirmLinkPo');
    let selectedPoId = null;

    if (openLinkPoBtn) {
      openLinkPoBtn.onclick = () => {
        if (!lastCreatedSalesOrderId) {
          Swal.fire('Info', 'Please save the Sales Order first.', 'info');
          return;
        }
        linkPoModal.classList.remove('hidden');
        linkPoModal.classList.add('flex');
        poSearchInput.value = '';
        poSuggestions.classList.add('hidden');
        selectedPoId = null;
        confirmLinkPoBtn.disabled = true;
        poSearchInput.focus();
      };
    }

    if (closeLinkPoBtn) {
      closeLinkPoBtn.onclick = () => {
        linkPoModal.classList.add('hidden');
        linkPoModal.classList.remove('flex');
      };
    }

    if (poSearchInput) {
      poSearchInput.oninput = async (e) => {
        const val = e.target.value.trim();
        if (val.length < 1) {
          poSuggestions.classList.add('hidden');
          return;
        }
        try {
          const res = await fetch(`/api/purchase-orders?search=${encodeURIComponent(val)}`, { credentials: 'include' });
          const result = await res.json();
          const pos = result.data || [];
          // Filter out already linked ones
          const unlinkedPos = pos.filter(po => !po.sales_order_id && !po.linked_sales_order_id);

          if (unlinkedPos.length === 0) {
            poSuggestions.innerHTML = '<div class="px-4 py-3 text-[13px] text-[#8B86A3] italic">No available POs found</div>';
          } else {
            poSuggestions.innerHTML = unlinkedPos.map(po => `
              <div class="px-4 py-3 text-[13px] text-[#1F192F] hover:bg-[#FFF7F7] cursor-pointer border-b border-[#F4F4F4] last:border-0" 
                   onclick="window.selectPoToLink(${po.id}, '${po.poNumber}')">
                <div class="font-bold">${po.poNumber}</div>
                <div class="text-[11px] text-[#8B86A3]">${po.vendor?.vendorName || 'N/A'} - Total: £${(po.total || 0).toFixed(2)}</div>
              </div>
            `).join('');
          }
          poSuggestions.classList.remove('hidden');
        } catch (err) {
          console.error('PO Search Error:', err);
        }
      };
    }

    window.selectPoToLink = (id, number) => {
      selectedPoId = id;
      poSearchInput.value = number;
      poSuggestions.classList.add('hidden');
      confirmLinkPoBtn.disabled = false;
    };

    if (confirmLinkPoBtn) {
      confirmLinkPoBtn.onclick = async () => {
        if (!selectedPoId || !lastCreatedSalesOrderId) return;

        confirmLinkPoBtn.disabled = true;
        confirmLinkPoBtn.textContent = 'Linking...';

        try {
          const res = await fetch(`/api/purchase-orders/${selectedPoId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sales_order_id: Number(lastCreatedSalesOrderId) }),
            credentials: 'include'
          });
          const data = await res.json();
          if (res.ok && data.success) {
            Swal.fire('Linked', 'Purchase Order successfully linked!', 'success');
            linkPoModal.classList.add('hidden');
            linkPoModal.classList.remove('flex');
            // Refresh the SO data to update the banner
            await init();
          } else {
            Swal.fire('Error', data.message || 'Linking failed', 'error');
          }
        } catch (err) {
          Swal.fire('Error', 'Server error occurred', 'error');
        } finally {
          confirmLinkPoBtn.disabled = false;
          confirmLinkPoBtn.textContent = 'Link to Order';
        }
      };
    }
  }

  async function generateGenericPdfThumbnail(container, url) {
    try {
      await loadSalesOrderPdfJs();
      if (!window.pdfjsLib) return false;

      const res = await fetch(url);
      if (!res.ok) return false;
      const blob = await res.blob();
      const arrayBuffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      const loadingTask = window.pdfjsLib.getDocument({ data: bytes });
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });

      const targetWidth = 56;
      const scale = targetWidth / viewport.width;
      const scaledViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = scaledViewport.width;
      canvas.height = scaledViewport.height;
      canvas.style.width = '28px';
      canvas.style.height = '28px';
      canvas.style.borderRadius = '6px';
      canvas.style.border = '1px solid #E2DEF9';
      canvas.style.objectFit = 'cover';

      const context = canvas.getContext('2d');
      await page.render({ canvasContext: context, viewport: scaledViewport }).promise;

      container.innerHTML = '';
      container.appendChild(canvas);
      return true;
    } catch (err) {
      console.warn('Generic PDF Thumbnail error:', err);
      return false;
    }
  }

  function initSalesOrderList() {
    const root = document.getElementById('salesOrderListRoot');
    if (!root) return;

    const API_URL = '/api/sales-orders/all?v=' + Date.now();
    const ROWS_PER_PAGE = 8;

    const STATUS_FILTERS = [
      { key: 'all', label: 'All', color: '#FF3D68' },
      { key: 'pending', label: 'Pending', color: '#FFCF5C' },
      { key: 'in-progress', label: 'In Progress', color: '#5C8DFF' },
      { key: 'on-hold', label: 'On Hold', color: '#9F8BFF' },
      { key: 'completed', label: 'Completed', color: '#4CD4A9' },
      { key: 'cancelled', label: 'Cancelled', color: '#A0AEC0' }
    ];

    const STATUS_EQUIVALENTS = {
      all: ['all'],
      pending: ['pending', 'draft', 'saved', ''],
      'in-progress': ['in-progress', 'active', 'processing'],
      'on-hold': ['on-hold', 'hold', 'paused'],
      completed: ['completed', 'closed', 'done'],
      cancelled: ['cancelled', 'canceled', 'declined']
    };

    const STATUS_COLOR_MAP = {
      all: '#FF3D68',
      pending: '#FFCF5C',
      'in-progress': '#5C8DFF',
      'on-hold': '#9F8BFF',
      completed: '#4CD4A9',
      cancelled: '#A0AEC0'
    };

    const STATUS_CLASS_MAP = {
      all: 'bg-[#FF3D68]',
      pending: 'bg-[#FFCF5C]',
      'in-progress': 'bg-[#5C8DFF]',
      'on-hold': 'bg-[#9F8BFF]',
      completed: 'bg-[#4CD4A9]',
      cancelled: 'bg-[#A0AEC0]'
    };

    let orders = [];
    let filtered = [];
    let activeStatus = 'all';
    let currentPage = 1;
    let searchTerm = '';
    let viewMode = 'sales'; // 'sales' | 'invoices'

    const statusGrid = document.getElementById('orderStatusGrid');
    const searchInput = document.getElementById('orderSearch');
    const sortSelect = document.getElementById('sortSelect');
    const tableBody = document.getElementById('orderTableBody');
    const tableSummary = document.getElementById('tableSummary');
    const paginationEl = document.getElementById('pagination');
    const viewSalesBtn = document.getElementById('viewSalesOrdersBtn');
    const viewInvoicesBtn = document.getElementById('viewInvoicesBtn');
    const downloadCsvBtn = document.getElementById('downloadSalesOrderCsvBtn');

    function isQuickBooksInvoice(order) {
      return Boolean(order && (order.quickbooksInvoiceId || order.quickbooks_invoice_id));
    }

    function matchesView(order) {
      const isInv = isQuickBooksInvoice(order);
      return viewMode === 'invoices' ? isInv : !isInv;
    }

    function renderViewToggle() {
      if (!viewSalesBtn || !viewInvoicesBtn) return;
      viewSalesBtn.classList.toggle('active', viewMode === 'sales');
      viewInvoicesBtn.classList.toggle('active', viewMode === 'invoices');
    }

    function formatCurrency(value) {
      return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
      }).format(Number(value) || 0);
    }

    function formatStatusLabel(status) {
      const cleaned = (status || '').toString().trim();
      if (!cleaned) return 'Pending';
      return cleaned.replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
    }

    function formatDate(value) {
      if (!value) return '—';
      const parsed = new Date(value);
      return isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' });
    }

    function formatPaymentStatus(status) {
      const cleaned = (status || '').toString().trim();
      if (!cleaned) return '—';
      return cleaned.replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
    }

    function normalizeStatus(status) {
      return (status || '').toLowerCase().trim();
    }

    function matchesStatus(filterKey, status) {
      if (filterKey === 'all') return true;
      const normalized = normalizeStatus(status);
      const equivalents = STATUS_EQUIVALENTS[filterKey] || [filterKey];
      return equivalents.includes(normalized);
    }

    async function deleteOrder(id) {
      const result = await Swal.fire({
        title: 'Are you sure?',
        text: "You won't be able to revert this!",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#bf0b1b',
        cancelButtonColor: '#565973',
        confirmButtonText: 'Yes, delete it!'
      });
      if (result.isConfirmed) {
        try {
          const res = await fetch(`/api/sales-orders/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (res.ok) {
            Swal.fire('Deleted!', 'Sales Order has been deleted.', 'success');
            fetchOrders();
          } else {
            Swal.fire('Error!', data.message || 'Failed to delete.', 'error');
          }
        } catch (err) {
          Swal.fire('Error!', 'Server connection failed.', 'error');
        }
      }
    }

    function renderStatusFilters() {
      statusGrid.innerHTML = STATUS_FILTERS.map(status => {
        const dotClass = STATUS_CLASS_MAP[status.key] || 'bg-[#9F8BFF]';
        return `
        <button class="status-card flex flex-col gap-2 rounded-[22px] border border-white/60 bg-white px-4 py-4 shadow-[0_16px_42px_rgba(31,26,52,0.14)] transition" data-status="${status.key}">
          <div class="flex items-center gap-2 text-[13px] font-semibold text-[#1F192F]"><span class="h-[10px] w-[10px] rounded-full ${dotClass} shadow-[0_0_0_4px_rgba(0,0,0,0.08)]"></span><span>${status.label}</span></div>
          <div class="status-count text-[26px] font-bold text-[#1B1734]" data-count="${status.key}">0</div>
          <div class="status-total text-[13px] font-semibold text-[#8B86A3]" data-total="${status.key}">£0</div>
        </button>`;
      }).join('');
      statusGrid.querySelectorAll('.status-card').forEach(card => {
        card.onclick = () => {
          activeStatus = card.dataset.status;
          renderStatusFilters();
          applyFilters();
        };
      });
      statusGrid.querySelectorAll('.status-card').forEach(card => {
        if (card.dataset.status === activeStatus) {
          card.classList.add('ring-2', 'ring-[#BF0B1B]/60', '-translate-y-0.5', 'shadow-[0_18px_46px_rgba(191,11,27,0.2)]');
        }
      });
      updateStatusCounts();
    }

    function updateStatusCounts() {
      STATUS_FILTERS.forEach(({ key }) => {
        const base = orders.filter(o => matchesView(o));
        const matches = key === 'all' ? base : base.filter(o => matchesStatus(key, o.status));
        const total = matches.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
        const countEl = document.querySelector(`[data-count="${key}"]`);
        const totalEl = document.querySelector(`[data-total="${key}"]`);
        if (countEl) countEl.textContent = matches.length;
        if (totalEl) totalEl.textContent = formatCurrency(total);
      });
    }

    function applyFilters() {
      const term = searchTerm.toLowerCase();
      filtered = orders.filter(o => {
        if (!matchesView(o)) return false;
        const statusMatch = matchesStatus(activeStatus, o.status);
        const searchMatch = !searchTerm || [
          o.sales_order_number,
          o.customer_name,
          o.customer_po,
          o.sales_person,
          o._itemSearchText
        ].some(val => String(val || '').toLowerCase().includes(term));
        return statusMatch && searchMatch;
      });
      currentPage = 1;
      applySort();
    }

    function getOrderIdSortValue(o) {
      const num = o.sales_order_number || `SO-${o.id}`;
      const match = String(num).match(/\d+/);
      return match ? parseInt(match[0], 10) : (o.id || 0);
    }

    function applySort() {
      const sorter = sortSelect ? sortSelect.value : 'order-id-desc';
      filtered.sort((a, b) => {
        if (sorter === 'order-id-desc') return getOrderIdSortValue(b) - getOrderIdSortValue(a);
        if (sorter === 'order-id-asc') return getOrderIdSortValue(a) - getOrderIdSortValue(b);
        if (sorter === 'newest') return new Date(b.created_at) - new Date(a.created_at);
        if (sorter === 'oldest') return new Date(a.created_at) - new Date(b.created_at);
        if (sorter === 'value-high') return (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0);
        if (sorter === 'value-low') return (Number(a.total_amount) || 0) - (Number(b.total_amount) || 0);
        return getOrderIdSortValue(b) - getOrderIdSortValue(a);
      });
      renderTable();
    }

    if (viewSalesBtn) {
      viewSalesBtn.addEventListener('click', () => {
        viewMode = 'sales';
        renderViewToggle();
        activeStatus = 'all';
        renderStatusFilters();
        applyFilters();
      });
    }
    if (viewInvoicesBtn) {
      viewInvoicesBtn.addEventListener('click', () => {
        viewMode = 'invoices';
        renderViewToggle();
        activeStatus = 'all';
        renderStatusFilters();
        applyFilters();
      });
    }

    renderViewToggle();

    function renderTable() {
      if (!filtered.length) {
        tableBody.innerHTML = '<tr><td colspan="8" class="px-4 py-12 text-center text-[16px] text-[#8B86A3]">No sales orders found.</td></tr>';
        tableSummary.textContent = 'Showing 0 of 0 entries';
        paginationEl.innerHTML = '';
        return;
      }
      const start = (currentPage - 1) * ROWS_PER_PAGE;
      const end = Math.min(start + ROWS_PER_PAGE, filtered.length);
      const pageItems = filtered.slice(start, end);
      tableBody.innerHTML = pageItems.map(o => {
        const st = normalizeStatus(o.status);
        const colorClass = STATUS_CLASS_MAP[st] || 'bg-[#9F8BFF]';
        const displayStatus = formatStatusLabel(o.status);
        const orderNumber = escapeHtml(o.sales_order_number || `SO-${o.id}`);
        const orderUrl = `/dashboard/index.html?view=create-sales-order&id=${encodeURIComponent(o.id)}`;
        const paymentStatus = formatPaymentStatus(o.payment_status || o.paymentStatus || o.payment_status_label || o.paymentStatusLabel);
        const shippedStatus = formatStatusLabel(o.shipped_status || o.shippedStatus);
        return `<tr class="border-b border-[#F1ECFB] hover:bg-[#F7F5FF]">
          <td class="px-4 py-4 font-bold"><a class="order-link text-[#1F192F] hover:underline" data-id="${o.id}" href="${orderUrl}">${orderNumber}</a></td>
          <td class="px-4 py-4"><strong>${escapeHtml(o.customer_name || '—')}</strong></td>
          <td class="px-4 py-4"><span class="inline-flex items-center gap-2 rounded-full border border-[#E2DEF9] bg-[rgba(92,141,255,0.12)] px-3 py-1 text-[13px] font-bold text-[#1F192F]"><span class="h-[10px] w-[10px] rounded-full ${colorClass} shadow-[0_0_0_4px_rgba(92,141,255,0.16)]"></span>${displayStatus}</span></td>
          <td class="px-4 py-4">${o.sales_person || '—'}</td>
          <td class="px-4 py-4 font-bold">${formatCurrency(o.total_amount)}</td>
          <td class="px-4 py-4">${shippedStatus || '—'}</td>
          <td class="px-4 py-4">${paymentStatus}</td>
          <td class="px-4 py-4">
            <div class="flex items-center gap-2">
              <button class="view-btn rounded-xl bg-gradient-to-b from-[#D71123] to-[#BF0B1B] px-4 py-2 text-[13px] font-bold text-white" data-id="${o.id}">View</button>
              <button class="delete-btn flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[#BF0B1B] bg-white" data-id="${o.id}">
                <img src="https://cdn-icons-png.flaticon.com/512/3405/3405244.png" alt="Delete" class="h-[18px] w-[18px]" />
              </button>
            </div>
          </td>
        </tr>`;
      }).join('');
      tableSummary.textContent = `Showing ${start + 1} to ${end} of ${filtered.length} entries`;
      renderPagination();
    }

    function renderPagination() {
      const totalPages = Math.ceil(filtered.length / ROWS_PER_PAGE) || 1;
      paginationEl.innerHTML = '';
      for (let i = 1; i <= totalPages; i++) {
        const btn = document.createElement('button');
        btn.textContent = i;
        btn.className = `min-w-[34px] rounded-[10px] px-3 py-2 text-[13px] font-bold ${i === currentPage ? 'bg-[#BF0B1B] text-white shadow-[0_10px_24px_rgba(191,11,27,0.24)]' : 'bg-[#F2EFFF] text-[#8B86A3]'}`;
        btn.onclick = () => { currentPage = i; renderTable(); };
        paginationEl.appendChild(btn);
      }
    }

    async function fetchOrders() {
      try {
        const res = await fetch(API_URL, { credentials: 'include' });
        const data = await res.json();
        orders = data.orders || [];
        renderStatusFilters();
        updateStatusCounts();
        applyFilters();
      } catch (err) {
        console.error(err);
      }
    }

    function formatCsvDate(value) {
      if (!value) return '';
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return '';
      const day = String(parsed.getDate()).padStart(2, '0');
      const month = String(parsed.getMonth() + 1).padStart(2, '0');
      const year = parsed.getFullYear();
      return `${day}/${month}/${year}`;
    }

    function csvEscape(value) {
      const str = value == null ? '' : String(value);
      if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    }

    function formatJobId(job) {
      const num = job?.job_number != null && String(job.job_number) !== String(job.id)
        ? job.job_number
        : job?.id;
      return num != null ? `#${num}` : '';
    }

    function buildSalesOrderExportRows(orderList) {
      const rows = [];
      orderList.forEach((o) => {
        const items = Array.isArray(o.items) && o.items.length ? o.items : [null];
        const orderNumber = o.sales_order_number || `SO-${o.id}`;
        const customerName = o.customer_name || o.customer?.customerName || '';
        const status = formatStatusLabel(o.status);
        const customerPo = o.customer_po || '';
        const salesPerson = o.sales_person || '';
        const linkedPos = Array.isArray(o.linked_po_numbers) ? o.linked_po_numbers.join(', ') : '';
        const revenue = Number(o.total_amount || 0).toFixed(2);

        items.forEach((item) => {
          const jobs = item && Array.isArray(item.jobs) ? item.jobs : [];
          const jobIds = jobs.map(formatJobId).filter(Boolean).join(', ');
          rows.push([
            orderNumber,
            customerName,
            status,
            customerPo,
            salesPerson,
            linkedPos,
            item ? (item.itemTitle || item.item_title || '') : '',
            item ? (item.itemSubtitle || item.item_subtitle || '') : '',
            item ? Number(item.quantity || 0) : '',
            item ? Number(item.price || 0).toFixed(2) : '',
            item
              ? Number(item.total != null ? item.total : (Number(item.price || 0) * Number(item.quantity || 0))).toFixed(2)
              : '',
            jobIds,
            item ? formatCsvDate(item.ordered_date) : '',
            item ? formatCsvDate(item.production_due_date) : '',
            item ? formatCsvDate(item.ship_by_date) : '',
            item ? formatCsvDate(item.delivery_due_date) : '',
            revenue,
          ]);
        });
      });
      return rows;
    }

    function downloadSalesOrdersCsv() {
      const exportRows = buildSalesOrderExportRows(filtered);
      const headers = [
        'Sales Order Number',
        'Customer Name',
        'Status',
        'Customer PO',
        'Sales Person',
        'Linked PO Numbers',
        'Item',
        'Item Description',
        'Quantity',
        'Unit Price',
        'Line Total',
        'Job ID',
        'Ordered Date',
        'Production Due Date',
        'Ship By Date',
        'Delivery Due Date',
        'Total Revenue',
      ];

      const totalRevenue = filtered.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
      const summaryRow = [
        'SUMMARY',
        `Sales Orders Exported: ${filtered.length}`,
        `Rows Exported: ${exportRows.length}`,
        `Total Revenue: ${totalRevenue.toFixed(2)}`,
        '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      ];

      const csvLines = [
        headers.map(csvEscape).join(','),
        ...exportRows.map((row) => row.map(csvEscape).join(',')),
        '',
        summaryRow.map(csvEscape).join(','),
      ];

      const bom = '\uFEFF';
      const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const now = new Date();
      const stamp = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-') + '_' + [
        String(now.getHours()).padStart(2, '0'),
        String(now.getMinutes()).padStart(2, '0'),
      ].join('-');

      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `Sales_Orders_Export_${stamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    }

    if (searchInput) searchInput.oninput = (e) => { searchTerm = e.target.value.trim(); applyFilters(); };
    if (sortSelect) sortSelect.onchange = applySort;
    if (downloadCsvBtn) downloadCsvBtn.addEventListener('click', downloadSalesOrdersCsv);
    const newOrderBtn = document.getElementById('newOrderBtn');
    if (newOrderBtn) {
      newOrderBtn.onclick = () => {
        sessionStorage.removeItem('editSalesOrderId');
        if (typeof loadView === 'function') loadView('pages/sales-order/create.html');
        else window.location.href = '/dashboard/index.html?view=create-sales-order';
      };
    }
    if (tableBody) {
      tableBody.onclick = (e) => {
        const viewTarget = e.target.closest('.view-btn, .order-link');
        if (viewTarget) {
          const id = viewTarget.dataset.id;
          if (!id) return;
          sessionStorage.setItem('editSalesOrderId', id);
          const viewPath = `pages/sales-order/create.html?id=${id}`;
          if (typeof loadView === 'function') {
            loadView(viewPath, false);
          } else {
            window.location.href = `/dashboard/index.html?view=create-sales-order&id=${id}`;
          }
          return;
        }
        const delBtn = e.target.closest('.delete-btn');
        if (delBtn) {
          const id = delBtn.dataset.id;
          deleteOrder(id);
        }
      };
    }
    fetchOrders();
  }

  async function boot() {
    if (__bootInProgress) { __bootQueued = true; return; }
    __bootInProgress = true;
    try {
      const createRoot = document.getElementById('salesOrderCreateRoot');
      const viewRoot = document.getElementById('salesOrderListRoot');
      if (createRoot) {
        await loadSalesOrderComponents(createRoot);
        initCreateSalesOrder();
      }
      if (viewRoot) {
        await loadSalesOrderComponents(viewRoot);
        initSalesOrderList();
      }
    } finally {
      __bootInProgress = false;
      if (__bootQueued) {
        __bootQueued = false;
        queueMicrotask(() => boot());
      }
    }
  }

  // Initial boot is driven by viewLoaded (see dashboard.js: viewLoaded runs after inline scripts).
  // Do not also call boot() synchronously here — that double-ran init on every SPA navigation
  // (stale viewLoaded + new script) and duplicated order line items until a full page refresh.
  if (document.readyState === 'loading') {
    onGlobal(document, 'DOMContentLoaded', () => { boot(); }, { once: true });
  }

  onGlobal(document, 'viewLoaded', (event) => {
    const path = event?.detail?.path || '';
    if (path.includes('sales-order/create.html') || path.includes('sales-order/view.html')) {
      boot();
    }
  });
})(); 
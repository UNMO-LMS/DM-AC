(function () {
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

    // Execute scripts and wait for them to load
    const scripts = Array.from(temp.querySelectorAll('script'));
    const promises = scripts.map(oldScript => {
      return new Promise((resolve) => {
        const newScript = document.createElement('script');
        if (oldScript.src) {
          newScript.onload = () => {
            resolve();
          };
          newScript.onerror = () => {
            console.error('Failed to load script:', oldScript.src);
            resolve();
          };
          newScript.src = oldScript.src + '?v=' + Date.now();
          document.body.appendChild(newScript);
        } else {
          newScript.textContent = oldScript.textContent;
          document.body.appendChild(newScript);
          document.body.removeChild(newScript);
          resolve();
        }
      });
    });

    await Promise.all(promises);
  }

  async function loadQuotationComponents(root) {
    const targets = Array.from(root.querySelectorAll('[data-component]'));
    console.log(`[Debug] Found ${targets.length} components to load`);
    for (const el of targets) {
      console.log('[Debug] Loading component:', el.getAttribute('data-src'));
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

  function initCreateQuotation() {
    const root = document.getElementById('quotationCreateRoot');
    if (!root) return;

    let summaryItems = [];
    let additionalCosts = []; // e.g. Carriage Cost – not catalog items, no BOM/routing validation
    let editingItemIndex = -1;
    let currentFiles = [];
    let quotationComments = [];
    let selectedCustomerId = null;
    let initialCustomerId = null;
    let selectedCustomerEmail = null;
    let initialCustomerEmail = null;
    let cachedQuotationNumber = null;
    let lastCreatedQuotationId = null;
    let windowUser = null;
    let pendingNoteAttachment = null;
    let internalNotesApi = null;
    let draftQuotationNumber = null;
    let quotationAutoRefreshInterval = null;
    const QUOTATION_REFRESH_INTERVAL_MS = 5000;

    // Check if we need to re-init (e.g. if DOM was replaced)
    if (root.dataset.initialized === 'true' && quotationPageInitialized) {
      // Already init
    } else {
      quotationPageInitialized = false;
      root.dataset.initialized = 'true';
    }

    if (window.__quotationDirty === undefined) window.__quotationDirty = false;
    if (window.__quotationSuppressDirty === undefined) window.__quotationSuppressDirty = false;

    function $(id) { return document.getElementById(id); }
    


    function isQuotationPageActive() {
      return Boolean(document.getElementById('createQuotationBtn'));
    }

    function markDirty() {
      if (window.__quotationSuppressDirty) return;
      if (!isQuotationPageActive()) return;
      window.__quotationDirty = true;
    }

    function resetDirty() {
      window.__quotationDirty = false;
    }

    if (!window.__quotationBeforeUnloadBound) {
      window.addEventListener('beforeunload', (e) => {
        if (!window.__quotationDirty || !isQuotationPageActive()) return;
        e.preventDefault();
        e.returnValue = 'Are you sure you want to reload? Your unsaved changes will be lost.';
        return e.returnValue;
      });
      window.__quotationBeforeUnloadBound = true;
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

    function getActiveQuotationId() {
      if (lastCreatedQuotationId) return Number(lastCreatedQuotationId);
      const fromQuery = getQueryParam('id');
      return fromQuery ? Number(fromQuery) : null;
    }

    async function showEditHistory(recordId) {
      if (!recordId) {
        showToast('Save the quotation first to view history.');
        return;
      }
      try {
        const res = await fetch(`/api/record-history/quotation/${recordId}`, { credentials: 'include' });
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

    function resetState() {
      summaryItems = [];
      additionalCosts = [];
      currentFiles = [];
      quotationComments = [];
      selectedCustomerId = null;
      initialCustomerId = null;
      selectedCustomerEmail = null;
      initialCustomerEmail = null;
      cachedQuotationNumber = null;
      lastCreatedQuotationId = null;
      pendingNoteAttachment = null;
      const inputs = ['customerName', 'customerPO', 'salesPerson', 'customerContact', 'expirationDate', 'billingAddress', 'customerNotes'];
      inputs.forEach(id => { if ($(id)) $(id).value = ''; });
      if ($('quotedDate')) {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        $('quotedDate').value = `${yyyy}-${mm}-${dd}`;
      }
      if ($('status')) $('status').value = 'draft';
      if ($('priority')) $('priority').value = 'low';
      if ($('currencyCode')) $('currencyCode').value = 'GBP';
      if ($('customerTier')) $('customerTier').value = 'gold';
      if ($('paymentTerms')) $('paymentTerms').value = 'On Delivery';
      if ($('subtotalAmount')) $('subtotalAmount').textContent = '£0.00';
      if ($('markupAmountDisplay')) $('markupAmountDisplay').textContent = '£0.00';
      if ($('taxAmount')) $('taxAmount').textContent = '£0.00';
      if ($('totalAmount')) $('totalAmount').textContent = '£0.00';
      renderSummaryItems();
      renderFileList();
      const noteContainer = document.querySelector('.chat-notes');
      if (noteContainer) noteContainer.innerHTML = '';
      if ($('noteAttachmentInput')) $('noteAttachmentInput').value = '';
      const headerInfo = $('quoteHeaderInfo');
      if (headerInfo) headerInfo.classList.add('hidden');
      if ($('quotationCodeBanner')) $('quotationCodeBanner').classList.add('hidden');
      if ($('quotationCodeText')) $('quotationCodeText').textContent = '';
      if ($('headerQuoteNo')) {
        $('headerQuoteNo').textContent = '...';
        fetchNextQuotationNumber().then((next) => {
          if (next) {
            draftQuotationNumber = next;
            if ($('headerQuoteNo')) $('headerQuoteNo').textContent = next;
          } else {
            if ($('headerQuoteNo')) $('headerQuoteNo').textContent = getDraftQuotationNumber();
          }
        });
      }
      if ($('createQuotationBtn')) $('createQuotationBtn').textContent = 'Create Quotation';
      editingItemIndex = -1;
      const btnAddItem = $('btnAddItem');
      const btnCancelEdit = $('btnCancelEditItem');
      if (btnAddItem) {
        btnAddItem.textContent = 'Add Item';
        btnAddItem.classList.remove('bg-[#292D32]');
        btnAddItem.classList.add('bg-[#BF0B1B]');
      }
      if (btnCancelEdit) btnCancelEdit.classList.add('hidden');
      hideQuotationItemDetails();
    }

    function formatQuotationNumberFromId(id) {
      const num = Number(id) || 0;
      return `QT-${String(num || 0).padStart(5, '0')}`;
    }

    async function fetchNextQuotationNumber() {
      try {
        const res = await fetch('/api/quotations/next-number', { credentials: 'include' });
        const data = await res.json();
        if (data && data.ok && data.nextNumber) return data.nextNumber;
      } catch (err) {
        console.warn('Could not fetch next quotation number', err);
      }
      return null;
    }

    async function ensureDraftQuotationNumber() {
      if (draftQuotationNumber) return draftQuotationNumber;
      const next = await fetchNextQuotationNumber();
      if (next) {
        draftQuotationNumber = next;
        return next;
      }
      return null;
    }

    function getDraftQuotationNumber() {
      if (draftQuotationNumber) return draftQuotationNumber;
      const random = Math.floor(Math.random() * 99999) + 1;
      draftQuotationNumber = formatQuotationNumberFromId(random);
      return draftQuotationNumber;
    }

    function getCurrentQuotationNumber() {
      const headerNo = document.getElementById('headerQuoteNo');
      const value = (headerNo?.textContent || '').trim();
      if (!value || value.toLowerCase() === 'new') return getDraftQuotationNumber();
      return value;
    }

    function lockQuotationNumber() {
      const headerNo = document.getElementById('headerQuoteNo');
      if (!headerNo) return;
      headerNo.contentEditable = 'false';
      headerNo.classList.remove('quote-number-editable');
    }

    function unlockQuotationNumber() {
      const headerNo = document.getElementById('headerQuoteNo');
      if (!headerNo) return;
      headerNo.contentEditable = 'true';
      headerNo.spellcheck = false;
      headerNo.classList.add('quote-number-editable');
    }

    function setupQuotationNumberEditable(isCreateMode) {
      const headerNo = document.getElementById('headerQuoteNo');
      if (!headerNo) return;
      if (headerNo.dataset.editableInit === 'true') {
        if (!isCreateMode) lockQuotationNumber();
        return;
      }
      headerNo.dataset.editableInit = 'true';

      if (!isCreateMode) {
        lockQuotationNumber();
        return;
      }

      if (!headerNo.textContent || headerNo.textContent.trim().toLowerCase() === 'new') {
        headerNo.textContent = getDraftQuotationNumber();
      }
      unlockQuotationNumber();

      const normalize = () => {
        const value = (headerNo.textContent || '').trim();
        headerNo.textContent = value || getDraftQuotationNumber();
      };

      headerNo.addEventListener('blur', normalize);
      headerNo.addEventListener('input', () => {
        if ((headerNo.textContent || '').includes('\n')) {
          headerNo.textContent = (headerNo.textContent || '').replace(/\s*\n\s*/g, ' ').trim();
        }
      });
    }

    function syncQuotationIdentifiers(quotation) {
      cachedQuotationNumber = quotation?.quotation_number || quotation?.quotationNumber || null;
      const headerInfo = document.getElementById('quoteHeaderInfo');
      const headerNo = document.getElementById('headerQuoteNo');
      const headerMod = document.getElementById('headerLastModified');
      if (cachedQuotationNumber && headerInfo) {
        headerInfo.classList.remove('hidden');
        if (headerNo) headerNo.textContent = cachedQuotationNumber;
        lockQuotationNumber();
        const dateStr = window.formatDate(quotation.updatedAt || quotation.createdAt || Date.now());
        const userStr = quotation.sales_person || 'User';
        if (headerMod) headerMod.textContent = `Last Modified by ${userStr} on ${dateStr}`;
        if ($('quotationCodeBanner')) $('quotationCodeBanner').classList.add('hidden');
      }
    }

    function setQuotationMode(mode) {
      const isEdit = mode === 'edit';
      document.body.classList.toggle('quotation-view-mode', !isEdit);

      // Explicitly handle Item Search Input
      const itemTitle = document.getElementById('itemTitle');
      if (itemTitle) {
        itemTitle.disabled = !isEdit;
        if (isEdit) {
          itemTitle.readOnly = false;
          itemTitle.removeAttribute('readonly');
        }
      }
      const fields = document.querySelectorAll('#quotationCreateRoot input, #quotationCreateRoot select, #quotationCreateRoot textarea');
      fields.forEach((el) => {
        if (el.id === 'newNoteInput' || el.id === 'noteAttachmentInput') return;
        if (el.type === 'hidden') return;

        // Force enable/disable based on mode
        el.disabled = !isEdit;

        // Handle readOnly for inputs/textareas
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          if (isEdit) {
            // In edit mode, we want to unlock everything generally,
            // unless it's a truly calculated field like subtotal.
            // The previous logic was too restrictive.
            // Let's explicitly unlock common fields.
            const alwaysReadOnly = ['subtotalAmount', 'taxAmount', 'totalAmount', 'itemSubtitle'];
            if (!alwaysReadOnly.includes(el.id)) {
              el.readOnly = false;
              el.removeAttribute('readonly');
            }
          } else {
            el.readOnly = true;
          }
        }
      });
      const editBtn = $('editQuotationBtn');
      const updateBtn = $('createQuotationBtn');
      if (editBtn) editBtn.classList.toggle('hidden', isEdit);
      if (updateBtn) updateBtn.classList.toggle('hidden', !isEdit);
      if (updateBtn && isEdit) updateBtn.textContent = lastCreatedQuotationId ? 'Update Quotation' : 'Create Quotation';
      document.querySelectorAll('.edit-only').forEach((el) => {
        el.classList.toggle('hidden', !isEdit);
      });
      document.querySelectorAll('.remove-file-btn, .remove-item-btn').forEach((el) => {
        el.classList.toggle('hidden', !isEdit);
      });
      if (isEdit) {
        unlockQuotationNumber();
      } else {
        lockQuotationNumber();
      }
      if (!isEdit) {
        const suggestions = document.querySelectorAll('.suggestions, .suggestions-list');
        suggestions.forEach((el) => el.classList.add('hidden'));
      }
    }

    function isQuotationInEditMode() {
      return !document.body.classList.contains('quotation-view-mode');
    }

    function bindDirtyTracking() {
      if (document.body?.dataset?.quotationDirtyBound === 'true') return;
      const handler = () => {
        if (!isQuotationPageActive()) return;
        if (document.activeElement && document.activeElement.id === 'newNoteInput') return;
        markDirty();
      };
      document.addEventListener('input', handler, true);
      document.addEventListener('change', handler, true);
      if (document.body?.dataset) document.body.dataset.quotationDirtyBound = 'true';
    }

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

    function selectCustomer(customer) {
      selectedCustomerId = customer.id;
      selectedCustomerEmail = customer.emailAddress || '';
      if ($('customerName')) $('customerName').value = customer.customerName || '';
      if ($('billingAddress')) $('billingAddress').value = customer.billingAddress || customer.address || '';
      if ($('paymentTerms')) $('paymentTerms').value = customer.paymentTerms || '';
      if ($('customerSuggestions')) $('customerSuggestions').classList.add('hidden');
      populatePocDropdown(customer);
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
        const items = allItems.filter(item =>
          (item.itemName && item.itemName.toLowerCase().includes(queryLower)) ||
          (item.itemTitle && item.itemTitle.toLowerCase().includes(queryLower)) ||
          (item.itemDescription && item.itemDescription.toLowerCase().includes(queryLower))
        );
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
        box.classList.remove('hidden');
      } catch (err) {
        console.error(err);
      }
    }

    let currentSelectedItem = null; // Store full item details

    function selectItem(item) {
      currentSelectedItem = item;
      const itemTitle = document.getElementById('itemTitle');
      const itemSubtitle = document.getElementById('itemSubtitle');
      const selectedItemId = document.getElementById('selectedItemId');
      const itemSuggestions = document.getElementById('itemSuggestions');
      const itemBasePrice = document.getElementById('itemBasePrice');

      if (itemTitle) itemTitle.value = item.itemName || item.itemTitle || '';
      if (itemSubtitle) itemSubtitle.value = item.itemSubtitle || '';
      if (selectedItemId) selectedItemId.value = item.id || '';
      if (itemSuggestions) itemSuggestions.classList.add('hidden');

      // Auto-populate warehouse price
      if (itemBasePrice) {
        itemBasePrice.value = item.default_unit_price || item.perUnitPrice || 0;
      }
    }

    async function fetchItemCost(itemId, quantity) {
      const qty = Math.max(1, parseInt(quantity, 10) || 1);
      const res = await fetch(`/api/quotations/item-cost/${itemId}?quantity=${qty}&debugCost=true`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'Failed to fetch item cost');
      if (data.debug) {
        console.log('[QuotationCostDebug] traceId=', data.traceId, 'itemId=', itemId, 'qty=', qty, data.debug);
      }
      return data;
    }



    function needsAutoRefresh() {
      return summaryItems.some(
        (i) => i.itemId && !i.is_subcontracted && (!i.hasBom || !i.hasRouting)
      );
    }

    function stopAutoRefresh() {
      if (quotationAutoRefreshInterval) {
        clearInterval(quotationAutoRefreshInterval);
        quotationAutoRefreshInterval = null;
      }
    }

    function startAutoRefreshIfNeeded() {
      if (!needsAutoRefresh()) {
        stopAutoRefresh();
        return;
      }
      if (quotationAutoRefreshInterval) return;
      quotationAutoRefreshInterval = setInterval(async () => {
        if (!needsAutoRefresh()) {
          stopAutoRefresh();
          return;
        }
        let changed = false;
        for (let idx = 0; idx < summaryItems.length; idx++) {
          const item = summaryItems[idx];
          if (!item.itemId || item.is_subcontracted || (item.hasBom && item.hasRouting)) continue;
          try {
            const costData = await fetchItemCost(item.itemId, item.quantity);
            const lineTotal = costData.totalCost;
            const unitCost = item.quantity > 0 ? lineTotal / item.quantity : 0;
            const prevBom = item.hasBom;
            const prevRouting = item.hasRouting;
            summaryItems[idx] = {
              ...item,
              price: unitCost,
              total: lineTotal,
              totalCost: lineTotal,
              bomCost: costData.bomCost,
              routingCost: costData.routingCost,
              bomComponents: costData.bomComponents || [],
              routingOperations: costData.routingOperations || [],
              hasBom: costData.hasBom,
              hasRouting: costData.hasRouting,
              costBreakdown: costData.costBreakdown || null,
            };
            if (prevBom !== costData.hasBom || prevRouting !== costData.hasRouting) changed = true;
          } catch (_) { /* ignore */ }
        }
        if (changed) {
          renderSummaryItems();
          markDirty();
        }
      }, QUOTATION_REFRESH_INTERVAL_MS);
    }

    function renderItemIcon(item) {
      if (!item) return '';
      const attachments = normalizeItemAttachments(item);
      let previewUrl = null;
      let isPdf = false;

      // Check attachments first
      if (attachments.length > 0) {
        const first = attachments[0]; // attachments are paths
        if (isPdfAttachment(first)) {
          isPdf = true;
          previewUrl = first; // We won't show the PDF image here, just icon
        } else {
          previewUrl = normalizeAttachmentUrl(first);
        }
      }
      // Fallback to main item image
      else if (item.itemImage) {
        previewUrl = normalizeAttachmentUrl(item.itemImage);
      }

      const styleBase = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; display: flex; align-items: center; justify-content: center;";
      const imgStyle = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; object-fit: cover; background: #fff;";

      if (isPdf) {
        return `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-white text-[10px] font-bold text-[#1F192F]" style="${styleBase} background: #fff; color: #1F192F; font-size: 10px; font-weight: 700;">PDF</div>`;
      }
      if (previewUrl) {
        return `<img src="${previewUrl}" class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] object-cover bg-white" alt="Item" style="${imgStyle}">`;
      }

      // Placeholder icon if no image
      return `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-[#F9FAFB] text-[#CCC] text-[10px] font-bold" style="${styleBase} background: #F9FAFB; color: #CCC; font-size: 10px; font-weight: 700;">IMG</div>`;
    }

    async function generatePdfThumbnail(container, itemId, path) {
      try {
        await loadQuotationPdfJs();
        if (!window.pdfjsLib) return false;

        const raw = await fetchAttachmentRaw(itemId, path);
        if (!raw || !raw.data) return false;

        const binary = atob(raw.data);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }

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
        console.warn('PDF Thumbnail error:', err);
        return false;
      }
    }

    async function fillSummaryRowMedia(cell, item) {
      if (!cell) return;
      cell.innerHTML = '';

      const attachments = normalizeItemAttachments(item);
      let previewUrl = null;
      let isPdf = false;
      let pdfPath = null;

      if (attachments.length > 0) {
        const first = attachments[0];
        if (isPdfAttachment(first)) {
          isPdf = true;
          pdfPath = first;
        } else {
          previewUrl = normalizeAttachmentUrl(first);
        }
      } else if (item.itemImage) {
        previewUrl = normalizeAttachmentUrl(item.itemImage);
      }

      const styleBase = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; display: flex; align-items: center; justify-content: center;";

      if (isPdf && pdfPath && item.itemId) {
        cell.innerHTML = `<div style="${styleBase} background: #fff; color: #CCC; font-size: 8px;">...</div>`;
        const success = await generatePdfThumbnail(cell, item.itemId, pdfPath);
        if (success) return;
        cell.innerHTML = `<div style="${styleBase} background: #fff; color: #1F192F; font-size: 10px; font-weight: 700;">PDF</div>`;
        return;
      }

      if (isPdf) {
        cell.innerHTML = `<div style="${styleBase} background: #fff; color: #1F192F; font-size: 10px; font-weight: 700;">PDF</div>`;
        return;
      }

      const imgStyle = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; object-fit: cover; background: #fff;";
      if (previewUrl) {
        cell.innerHTML = `<img src="${previewUrl}" style="${imgStyle}" alt="Item">`;
        return;
      }

      cell.innerHTML = `<div style="${styleBase} background: #F9FAFB; color: #CCC; font-size: 10px; font-weight: 700;">IMG</div>`;
    }

    function formatCostBreakdownHtml(b, formatMoneyFn) {
      if (!b) return '';
      const bomLines = (b.bomLines || []).map((line) =>
        `<tr><td class="py-1 pr-4">${(line.componentName || '').replace(/</g, '&lt;')}</td><td class="py-1 text-right">${line.includeCost ? formatMoneyFn(line.lineCost) : '—'}</td></tr>`
      ).join('');
      const routingLines = (b.routingLines || []).map((r) => {
        const rateSource = r.machineRateSource === 'liveMachineCostVariables' ? 'Live rate' : 'Stored rate';
        return `<tr>
          <td class="py-1 pr-4">${(r.operationName || '').replace(/</g, '&lt;')}</td>
          <td class="py-1 pr-4">${(r.machineType || '—').replace(/</g, '&lt;')}</td>
          <td class="py-1 pr-4 text-[11px] text-[#6B7280]">${rateSource}</td>
          <td class="py-1 pr-4 text-right">£${Number(r.hourlyCostUsed || 0).toFixed(2)}/hr</td>
          <td class="py-1 pr-4 text-right">${r.setupMinutes}m</td>
          <td class="py-1 pr-4 text-right">${r.runtimePerUnitMinutes}m</td>
          <td class="py-1 text-right font-semibold">${formatMoneyFn(r.lineCost || 0)}</td>
        </tr>`;
      }).join('');
      return `
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 text-[13px]">
          <div>
            <div class="font-bold text-[#1F192F] mb-2">BOM components</div>
            <table class="w-full"><tbody>${bomLines}</tbody></table>
            <div class="mt-2 pt-2 border-t border-[#E5E7EB] font-semibold">BOM total: ${formatMoneyFn(b.bomCost || 0)}</div>
          </div>
          <div>
            <div class="font-bold text-[#1F192F] mb-2">Routing operations (cost per machine)</div>
            <table class="w-full border-collapse">
              <thead><tr class="text-left text-[11px] text-[#6B7280] uppercase">
                <th class="py-1 pr-4">Operation</th><th class="py-1 pr-4">Machine</th><th class="py-1 pr-4">Rate source</th><th class="py-1 pr-4 text-right">£/hr</th><th class="py-1 pr-4 text-right">Setup</th><th class="py-1 pr-4 text-right">Runtime</th><th class="py-1 text-right">Cost</th>
              </tr></thead>
              <tbody>${routingLines}</tbody>
            </table>
            <div class="mt-2 pt-2 border-t border-[#E5E7EB] font-semibold">Routing total: ${formatMoneyFn(b.routingCost || 0)}</div>
          </div>
        </div>
        <div class="mt-3 pt-3 border-t-2 border-[#BF0B1B] font-bold text-[#1F192F]">Total cost (BOM + Routing): ${formatMoneyFn(b.totalCost || 0)}</div>
      `;
    }

    /** Sum of catalog line totals, additional costs, markup, tax — single source for UI + save + preview. */
    function computeQuotationFinancials() {
      let itemsSubtotal = 0;
      summaryItems.forEach((i) => {
        const qty = parseInt(i.quantity, 10) || 1;
        const unitCost = parseFloat(i.price ?? i.totalCost) || 0;
        itemsSubtotal += qty * unitCost;
      });
      const additionalTotal = additionalCosts.reduce((s, a) => s + (Number(a.amount) || 0), 0);
      const totalBeforeMarkup = itemsSubtotal + additionalTotal;
      const markupPctVal = parseFloat($('quotationMarkup')?.value || 0) || 0;
      const markupAmount = totalBeforeMarkup * (markupPctVal / 100);
      const subtotalWithMarkup = totalBeforeMarkup + markupAmount;
      const includeTax = $('includeTaxToggle') ? Boolean($('includeTaxToggle').checked) : false;
      const tax = includeTax ? subtotalWithMarkup * 0.2 : 0;
      const grandTotal = subtotalWithMarkup + tax;
      return {
        itemsSubtotal,
        additionalTotal,
        markupPctVal,
        markupAmount,
        totalBeforeMarkup,
        subtotalWithMarkup,
        includeTax,
        tax,
        grandTotal,
      };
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
      summaryItems.forEach((i, index) => {
        const qty = parseInt(i.quantity) || 1;
        const unitCost = parseFloat(i.price ?? i.totalCost) || 0;
        const lineTotal = qty * unitCost;

        const block = document.createElement('div');
        block.className = 'summary-item-block border-b border-[#F4F4F4]';
        const row = document.createElement('div');
        row.className = 'summary-row grid grid-cols-[50px_2fr_0.8fr_1fr_50px] items-center py-3 text-[14px] text-[#292D32]';
        row.dataset.itemId = i.itemId || '';

        const subcontractBadge = i.is_subcontracted
          ? `<span class="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#FCD34D]" title="${i.vendor_name ? escapeHtml(String(i.vendor_name)).replace(/"/g, '&quot;') : 'Subcontracted — vendor PO, not in-house production'}">Subcontracted</span>`
          : '';

        const bomTag = (i.itemId && !i.hasBom && !i.is_subcontracted)
          ? `<span class="quotation-tag quotation-tag-bom quotation-tag-missing" data-index="${index}" title="BOM Components Missing">⚠ BOM Components</span>`
          : (i.itemId && !i.is_subcontracted ? `<span class="quotation-tag quotation-tag-bom" data-index="${index}" title="BOM Components">BOM Components</span>` : '');
        const routingTag = (i.itemId && !i.hasRouting && !i.is_subcontracted)
          ? `<span class="quotation-tag quotation-tag-routing quotation-tag-missing" data-index="${index}" title="Routing Operations Missing">⚠ Routing Operations</span>`
          : (i.itemId && !i.is_subcontracted ? `<span class="quotation-tag quotation-tag-routing" data-index="${index}" title="Routing Operations">Routing Operations</span>` : '');

        // Cost breakdown toggle commented out per user request
        const costBreakdownToggle = '';
        row.innerHTML = `
          <div class="summary-row-index text-center font-bold">${index + 1}</div>
          <div class="summary-row-item flex items-center gap-3">
             <div class="summary-row-media flex-shrink-0"></div>
             <div class="min-w-0 flex-1">
               <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                 <div class="summary-row-title font-bold">${escapeHtml(i.title)}</div>
                 <div class="summary-row-subtitle text-[12px] text-[#555]">${escapeHtml(i.subtitle)}</div>
                 <div class="flex flex-wrap items-center gap-2">
                   ${subcontractBadge}
                   ${bomTag}
                   ${routingTag}
                 </div>
               </div>
               ${i.description ? `<div class="summary-row-desc text-[11px] text-[#6B7280] mt-0.5">${escapeHtml(i.description)}</div>` : ''}
               ${i.is_subcontracted && i.vendor_name ? `<div class="text-[11px] text-[#4338CA] font-bold mt-0.5">Vendor: ${escapeHtml(i.vendor_name)}</div>` : ''}
               ${costBreakdownToggle}
             </div>
          </div>
          <div class="summary-row-qty text-center font-semibold text-[#555]">${qty}</div>
          <div class="summary-row-total text-right">
            <div class="summary-row-price font-bold">${formatMoney(lineTotal)}</div>
          </div>
          <div class="text-right">
            <button type="button" class="remove-item-btn text-[#BF0B1B]" data-index="${index}" aria-label="Remove item">×</button>
          </div>`;


        const mediaCell = row.querySelector('.summary-row-media');
        fillSummaryRowMedia(mediaCell, i);

        block.appendChild(row);
        if (i.costBreakdown) {
          const breakdownRow = document.createElement('div');
          breakdownRow.className = 'cost-breakdown-row hidden bg-[#F9FAFB] px-6 pb-4 pt-2 text-[#374151]';
          breakdownRow.dataset.index = String(index);
          breakdownRow.innerHTML = '<div class="font-bold text-[12px] text-[#6B7280] uppercase mb-2">Cost calculation</div>' + formatCostBreakdownHtml(i.costBreakdown, formatMoney);
          block.appendChild(breakdownRow);
        }
        body.appendChild(block);
      });
      body.querySelectorAll('.cost-breakdown-toggle').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const idx = parseInt(btn.dataset.index, 10);
          const block = btn.closest('.summary-item-block');
          const breakdownRow = block?.querySelector('.cost-breakdown-row');
          if (!breakdownRow) return;
          const isHidden = breakdownRow.classList.contains('hidden');
          breakdownRow.classList.toggle('hidden', !isHidden);
          btn.textContent = isHidden ? 'Hide cost breakdown' : 'Show cost breakdown';
        };
      });
      body.querySelectorAll('.remove-item-btn').forEach(btn => {
        btn.onclick = (e) => {
          const idx = parseInt(e.target.dataset.index, 10);
          summaryItems.splice(idx, 1);
          renderSummaryItems();
          markDirty();
        };
      });

      body.querySelectorAll('.summary-row').forEach((row, idx) => {
        row.onclick = async (event) => {
          if (event.target.closest('.remove-item-btn')) return;
          if (event.target.closest('.quotation-tag')) return;
          if (event.target.closest('.cost-breakdown-toggle')) return;
          body.querySelectorAll('.summary-row').forEach((r) => r.classList.remove('quotation-item-active'));
          row.classList.add('quotation-item-active');
          const idx = parseInt(row.querySelector('.remove-item-btn').dataset.index, 10);
          const item = summaryItems[idx];
          if (item) {
            editingItemIndex = idx;
            if ($('itemTitle')) $('itemTitle').value = item.title || '';
            if ($('itemSubtitle')) $('itemSubtitle').value = item.subtitle || '';
            if ($('itemQty')) $('itemQty').value = item.quantity || 1;
            if ($('selectedItemId')) $('selectedItemId').value = item.itemId || '';

            if ($('isSubcontracted')) {
              $('isSubcontracted').checked = !!item.is_subcontracted;
              const priceInput = $('itemBasePrice');
              const container = $('costContainer');
              if (item.is_subcontracted) {
                if (container) container.classList.remove('hidden');
                if (priceInput) priceInput.classList.add('bg-[#FFFBEB]', 'border-[#F59E0B]');
              } else {
                if (container) container.classList.add('hidden');
                if (priceInput) priceInput.classList.remove('bg-[#FFFBEB]', 'border-[#F59E0B]');
              }
            }

            if ($('itemBasePrice')) {
              $('itemBasePrice').value = item.unit_base_price || item.price || 0;
            }


            // Visual indication of edit mode
            const btnAddItem = $('btnAddItem');
            const btnCancelEdit = $('btnCancelEditItem');
            if (btnAddItem) {
              btnAddItem.textContent = 'Update Item';
              btnAddItem.classList.remove('bg-[#BF0B1B]');
              btnAddItem.classList.add('bg-[#292D32]');
            }
            if (btnCancelEdit) btnCancelEdit.classList.remove('hidden');

            // Scroll to input form
            const inputForm = $('summaryAddRow');
            if (inputForm) {
              inputForm.classList.remove('hidden');
              inputForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }
          const itemId = row.dataset.itemId;
          if (!itemId) {
            await showQuotationItemDetails(summaryItems[idx] || {}, null);
            return;
          }
          try {
            const res = await fetch(`/api/items/${itemId}`, { credentials: 'include' });
            const data = await res.json();
            if (res.ok && data.ok && data.item) {
              const attachments = normalizeItemAttachments(data.item);
              const displayImage = attachments[0] || data.item.itemImage || null;
              await showQuotationItemDetails(data.item, displayImage);
            } else {
              await showQuotationItemDetails(summaryItems[idx] || {}, null);
            }
          } catch (err) {
            console.error('Failed to load item details:', err);
            await showQuotationItemDetails(summaryItems[idx] || {}, null);
          }
        };
      });
      const fin = computeQuotationFinancials();
      const {
        itemsSubtotal,
        additionalTotal,
        markupPctVal,
        markupAmount,
        totalBeforeMarkup,
        subtotalWithMarkup,
        includeTax,
        tax,
        grandTotal,
      } = fin;

      // Debug: breakdown for subtotal/markup/additional costs/tax
      try {
        console.group && console.group('Quotation Totals Debug');
        console.log('items subtotal (catalog lines only):', itemsSubtotal);
        console.log('additional costs total:', additionalTotal);
        console.log('total before markup (items + additional):', totalBeforeMarkup);
        console.log('markup percent:', markupPctVal);
        console.log('markup amount:', markupAmount);
        console.log('subtotal (with markup, before tax):', subtotalWithMarkup);
        console.log('include tax toggle:', includeTax);
        console.log('tax amount (20% if included):', tax);
        console.log('grand total (subtotal + tax):', grandTotal);
        console.groupEnd && console.groupEnd();
      } catch (e) {
        // ignore logging errors
      }
      // "Total Cost (Items)" = catalog lines only; final row = items + additional + markup (+ tax if on).
      if ($('subtotalAmount')) $('subtotalAmount').textContent = formatMoney(itemsSubtotal);
      if ($('markupAmountDisplay')) $('markupAmountDisplay').textContent = formatMoney(markupAmount);
      if ($('taxAmount')) $('taxAmount').textContent = formatMoney(tax);
      if ($('finalQuotationLabel')) $('finalQuotationLabel').textContent = includeTax ? 'Final Quotation (inc Tax)' : 'Final Quotation';
      const addCostSection = $('additionalCostsSection');
      const addCostList = $('additionalCostsList');
      const addCostAmountEl = $('additionalCostsAmount');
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
                <button type="button" class="remove-additional-cost text-[#DC2626] hover:text-[#B91C1C] font-bold text-[16px] leading-none w-5 h-5 flex items-center justify-center rounded hover:bg-[#FEE2E2] transition" data-index="${idx}" aria-label="Remove">×</button>
              </span>
            </div>`;
          }).join('');
          addCostAmountEl.textContent = formatMoney(additionalTotal);
          addCostList.querySelectorAll('.remove-additional-cost').forEach((btn) => {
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
      if ($('markupPercentDisplay')) $('markupPercentDisplay').textContent = markupPctVal + '%';
      if ($('totalAmount')) $('totalAmount').textContent = formatMoney(grandTotal);
      bindQuotationTagPopups();
    }

    function bindQuotationTagPopups() {
      document.querySelectorAll('.quotation-tag-bom, .quotation-tag-routing').forEach((el) => {
        el.onmouseenter = (e) => showQuotationTagPopup(e, el);
        el.onmouseleave = () => scheduleHideQuotationTagPopup();
      });
    }

    let quotationTagPopupEl = null;
    let quotationTagPopupHideTimer = null;

    function scheduleHideQuotationTagPopup() {
      if (quotationTagPopupHideTimer) clearTimeout(quotationTagPopupHideTimer);
      quotationTagPopupHideTimer = setTimeout(() => hideQuotationTagPopup(), 150);
    }

    function cancelHideQuotationTagPopup() {
      if (quotationTagPopupHideTimer) {
        clearTimeout(quotationTagPopupHideTimer);
        quotationTagPopupHideTimer = null;
      }
    }

    function showQuotationTagPopup(e, tagEl) {
      cancelHideQuotationTagPopup();
      hideQuotationTagPopup();
      const index = parseInt(tagEl.dataset.index, 10);
      const item = summaryItems[index];
      if (!item) return;
      const isBom = tagEl.classList.contains('quotation-tag-bom');
      const rect = tagEl.getBoundingClientRect();
      quotationTagPopupEl = document.createElement('div');
      quotationTagPopupEl.className = 'quotation-tag-popup fixed z-[9999] rounded-[10px] border border-[#E2DEF9] bg-white shadow-[0_12px_30px_rgba(0,0,0,0.12)] p-4 min-w-[200px] max-w-[320px]';
      quotationTagPopupEl.style.left = rect.left + 'px';
      quotationTagPopupEl.style.top = (rect.bottom + 6) + 'px';
      quotationTagPopupEl.onmouseenter = cancelHideQuotationTagPopup;
      quotationTagPopupEl.onmouseleave = () => scheduleHideQuotationTagPopup();
      if (isBom) {
        const components = item.bomComponents || [];
        const listHtml = components.length
          ? components.map((c) => `<li class="py-1">${(c.name || '').replace(/</g, '&lt;')}</li>`).join('')
          : '<li class="py-1 text-[#6B7280]">No components</li>';
        const viewUrl = item.itemId ? `/dashboard/index.html?view=item-detail&id=${item.itemId}&tab=bom` : '#';
        quotationTagPopupEl.innerHTML = `
          <div class="font-bold text-[14px] text-[#1F192F] mb-2">BOM Components</div>
          <ul class="list-disc list-inside text-[13px] mb-3">${listHtml}</ul>
          ${item.itemId ? `<a href="${viewUrl}" target="_blank" class="inline-block rounded-[8px] bg-[#BF0B1B] px-3 py-1.5 text-[12px] font-bold text-white hover:opacity-90">View Details</a>` : ''}
        `;
      } else {
        const ops = item.routingOperations || [];
        const listHtml = ops.length
          ? ops.map((op) => {
            const displayName = (op.displayName || op.machineType || op.name || '').replace(/</g, '&lt;');
            const previewUrl = op.machineId ? `/dashboard/index.html?view=machine-detail&id=${op.machineId}&tab=cost-calculator` : null;
            return `<li class="py-1 flex items-center justify-between gap-2">
                <span>${displayName}</span>
                ${previewUrl ? `<a href="${previewUrl}" target="_blank" class="text-[11px] font-semibold text-[#BF0B1B] hover:underline">Preview</a>` : ''}
              </li>`;
          }).join('')
          : '<li class="py-1 text-[#6B7280]">No operations</li>';
        const viewUrl = item.itemId ? `/dashboard/index.html?view=item-detail&id=${item.itemId}&tab=routing` : '#';
        quotationTagPopupEl.innerHTML = `
          <div class="font-bold text-[14px] text-[#1F192F] mb-2">Routing Operations</div>
          <ul class="list-none text-[13px] mb-3 space-y-1">${listHtml}</ul>
          ${item.itemId ? `<a href="${viewUrl}" target="_blank" class="inline-block rounded-[8px] bg-[#BF0B1B] px-3 py-1.5 text-[12px] font-bold text-white hover:opacity-90">View Details</a>` : ''}
        `;
      }
      document.body.appendChild(quotationTagPopupEl);
      const popupRect = quotationTagPopupEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      if (spaceBelow < popupRect.height + 12 && spaceAbove > spaceBelow) {
        quotationTagPopupEl.style.top = (rect.top - popupRect.height - 6) + 'px';
      }
    }

    function hideQuotationTagPopup() {
      if (quotationTagPopupHideTimer) {
        clearTimeout(quotationTagPopupHideTimer);
        quotationTagPopupHideTimer = null;
      }
      if (quotationTagPopupEl && quotationTagPopupEl.parentNode) {
        quotationTagPopupEl.parentNode.removeChild(quotationTagPopupEl);
        quotationTagPopupEl = null;
      }
    }

    async function generateGenericPdfThumbnail(container, url) {
      try {
        await loadQuotationPdfJs();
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

    function renderFileList() {
      const list = document.querySelector('.file-list');
      if (!list) return;
      if (currentFiles.length === 0) {
        list.innerHTML = '<p>No files attached.</p>';
        return;
      }
      list.innerHTML = ''; // Clear first to append elements

      currentFiles.forEach((f, i) => {
        const clean = f.startsWith('/') ? f.substring(1) : f;
        const url = f.startsWith('http') ? f : `/${clean}`;
        const isPdf = isPdfAttachment(f);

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
          // Generic image or file icon
          const imgStyle = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; object-fit: cover; background: #fff;";
          iconDiv.innerHTML = `<img src="${url}" style="${imgStyle}" onerror="this.src='data:image/svg+xml;base64,...'" alt="File">`;
          // For non-images, we might want a generic icon, but let's assume images for now or broken image icon
          const ext = f.split('.').pop().toLowerCase();
          if (!['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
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
          const idx = parseInt(e.target.dataset.index, 10);
          currentFiles.splice(idx, 1);
          renderFileList();
          markDirty();
        };
      });
    }

    function normalizeItemAttachments(item) {
      if (!item) return [];
      if (Array.isArray(item.attachments)) return item.attachments.filter(Boolean);
      if (typeof item.attachments === 'string' && item.attachments.trim()) {
        try {
          const parsed = JSON.parse(item.attachments);
          if (Array.isArray(parsed)) return parsed.filter(Boolean);
        } catch (_) {
          return item.attachments.split(',').map((entry) => entry.trim()).filter(Boolean);
        }
      }
      return [];
    }

    function normalizeAttachmentUrl(path) {
      if (!path) return '';
      if (path.startsWith('http')) return path;
      if (path.startsWith('/')) return path;
      return `/${path}`;
    }

    function isPdfAttachment(path) {
      return (path || '').toLowerCase().endsWith('.pdf');
    }

    function isVideoAttachment(path) {
      const lowered = (path || '').toLowerCase();
      return lowered.endsWith('.mp4') || lowered.endsWith('.webm') || lowered.endsWith('.ogg');
    }

    let quotationPdfLoader = null;

    function loadQuotationPdfJs() {
      if (window.pdfjsLib) return Promise.resolve();
      if (quotationPdfLoader) return quotationPdfLoader;
      quotationPdfLoader = new Promise((resolve, reject) => {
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
      return quotationPdfLoader;
    }

    async function fetchAttachmentRaw(itemId, path) {
      if (!itemId || !path) return null;
      try {
        const res = await fetch(`/api/items/${itemId}/attachments/raw?path=${encodeURIComponent(path)}`, {
          credentials: 'include',
          cache: 'no-store'
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return null;
        return data;
      } catch (err) {
        console.error('Failed to load attachment:', err);
        return null;
      }
    }

    async function renderQuotationPdf(container, raw) {
      await loadQuotationPdfJs();
      if (!window.pdfjsLib) {
        container.textContent = 'No image available';
        return;
      }

      // Force block display so scrolling works
      container.style.display = 'block';
      container.style.padding = '16px';

      const binary = atob(raw.data);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;

      container.innerHTML = '';
      const pages = document.createElement('div');
      pages.style.display = 'flex';
      pages.style.flexDirection = 'column';
      pages.style.gap = '16px';
      // pages.style.alignItems = 'center'; // removed to avoid overflow clipping
      pages.style.width = '100%';
      // Removed height: 100% and overflow: auto to let parent handle scroll
      container.appendChild(pages);

      const dpr = window.devicePixelRatio || 1;
      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(container.clientWidth - 32, 320);
        const baseScale = availableWidth / viewport.width;
        const displayViewport = page.getViewport({ scale: baseScale });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = displayViewport.width * dpr;
        canvas.height = displayViewport.height * dpr;
        canvas.style.width = `${displayViewport.width}px`;
        canvas.style.height = `${displayViewport.height}px`;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        await page.render({ canvasContext: context, viewport: displayViewport }).promise;
        pages.appendChild(canvas);
      }
    }

    async function renderQuotationAttachmentPreview(container, itemId, path) {
      if (!container) return;
      container.style.display = ''; // Reset display to (css) flex
      container.style.padding = ''; // Reset padding
      container.innerHTML = '';
      if (!path) {
        container.textContent = 'No image available';
        return;
      }
      const url = normalizeAttachmentUrl(path);
      if (isVideoAttachment(path)) {
        const video = document.createElement('video');
        video.src = url;
        video.controls = true;
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'contain';
        video.addEventListener('click', (e) => e.stopPropagation());
        container.appendChild(video);
        return;
      }
      if (isPdfAttachment(path)) {
        const raw = await fetchAttachmentRaw(itemId, path);
        if (!raw) {
          container.textContent = 'No image available';
          return;
        }
        await renderQuotationPdf(container, raw);
        return;
      }
      const img = document.createElement('img');
      img.src = url;
      img.alt = 'Attachment';
      img.style.maxWidth = '100%';
      img.style.maxHeight = '100%';
      img.style.objectFit = 'contain';
      img.onerror = () => { container.textContent = 'No image available'; };
      container.appendChild(img);
    }

    function openItemDetailFromQuotation(itemId) {
      if (!itemId) return;
      const url = `/dashboard/index.html?view=item-detail&id=${encodeURIComponent(itemId)}&focus=attachments`;
      window.open(url, '_blank', 'noopener');
    }

    async function showQuotationItemDetails(item, attachmentPath) {
      const overlay = document.getElementById('quotationItemOverlay');
      const panel = document.getElementById('quotationItemDetailsPanel');
      const title = document.getElementById('quotationItemPreviewTitle');
      const subtitle = document.getElementById('quotationItemPreviewSubtitle');
      const preview = document.getElementById('quotationItemAttachmentPreview');
      const name = document.getElementById('quotationItemAttachmentName');
      if (!panel || !preview || !overlay) return;

      if (title) title.textContent = item?.itemName || item?.itemTitle || item?.title || 'Item';

      const isSub = !!item?.is_subcontracted;
      const vendorName = item?.vendor_name || (item?.vendor?.vendorName) || '';

      if (subtitle) {
        if (isSub) {
          subtitle.innerHTML = `
            <div class="flex items-center gap-2 mt-1">
              <span class="text-[12px] text-[#555]">${item?.itemSubtitle || item?.subtitle || ''}</span>
              <span class="px-2 py-0.5 rounded-full bg-[#E0E7FF] text-[#4338CA] text-[10px] font-bold border border-[#C7D2FE] flex items-center gap-1">
                <i class="fa-solid fa-truck-fast"></i> SUBCONTRACTED
              </span>
            </div>
            ${vendorName ? `<div class="text-[11px] text-[#4338CA] font-bold mt-1 ml-0.5">Vendor: ${vendorName}</div>` : ''}
          `;
        } else {
          subtitle.textContent = item?.itemSubtitle || item?.subtitle || '';
        }
      }

      if (name) name.textContent = attachmentPath ? attachmentPath.split('/').pop() : 'No attachment';

      // Handle Tab Visibility
      const bomTabBtn = panel.querySelector('.tab-btn[data-tab="bom"]');
      if (bomTabBtn) {
        if (isSub) {
          bomTabBtn.classList.add('hidden');
          // If we were on BOM, switch to Details
          const currentActive = panel.querySelector('.tab-btn.active');
          if (currentActive && currentActive.dataset.tab === 'bom') {
            setItemDetailTab('details');
          }
        } else {
          bomTabBtn.classList.remove('hidden');
        }
      }


      // Store item ID for tabs
      panel.dataset.itemId = item?.id || item?.itemId || '';

      await renderQuotationAttachmentPreview(preview, item?.id || item?.itemId, attachmentPath);

      preview.onclick = () => openItemDetailFromQuotation(item?.id || item?.itemId);
      await loadItemHistoryDetails(item?.id || item?.itemId);
      setItemDetailTab('details');
      overlay.classList.remove('hidden');
    }

    function hideQuotationItemDetails() {
      const overlay = document.getElementById('quotationItemOverlay');
      if (overlay) overlay.classList.add('hidden');
    }

    function setItemDetailTab(tabName) {
      const panel = document.getElementById('quotationItemDetailsPanel');
      if (!panel) return;
      const buttons = panel.querySelectorAll('.tab-btn');
      const panes = panel.querySelectorAll('.tab-pane');
      buttons.forEach((btn) => {
        const isActive = btn.dataset.tab === tabName;
        btn.classList.toggle('active', isActive);
        btn.classList.toggle('border-[#BF0B1B]', isActive);
        btn.classList.toggle('text-[#BF0B1B]', isActive);
        btn.classList.toggle('border-transparent', !isActive);
        btn.classList.toggle('text-[#6B7280]', !isActive);
      });
      panes.forEach((pane) => {
        pane.classList.toggle('hidden', pane.id !== `tab-${tabName}`);
        pane.classList.toggle('block', pane.id === `tab-${tabName}`);
      });
    }

    function bindItemDetailTabs() {
      const panel = document.getElementById('quotationItemDetailsPanel');
      if (!panel || panel.dataset.tabsBound === 'true') return;
      panel.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          const target = btn.dataset.tab;
          if (target) {
            setItemDetailTab(target);
            if (target === 'bom') {
              const itemId = panel.dataset.itemId;
              if (itemId) loadItemBOMDetails(itemId);
            }
          }
        });
      });
      panel.dataset.tabsBound = 'true';
    }

    function formatHistoryDate(value) {
      if (!value) return '-';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '-';
      return window.formatDateTime(date);
    }

    function renderHistoryCards(container, entries, options) {
      if (!container) return;
      const { emptyText, titleKey, subtitleKey, metaLabel, onClick } = options;
      if (!Array.isArray(entries) || entries.length === 0) {
        container.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-10">${emptyText}</div>`;
        return;
      }
      container.innerHTML = '';
      entries.forEach((entry) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'w-full rounded-[14px] border border-[#EAEAEA] bg-white px-4 py-3 text-left shadow-[0_6px_14px_rgba(31,25,47,0.08)] transition hover:border-[#BF0B1B] hover:shadow-[0_12px_24px_rgba(191,11,27,0.12)]';
        card.innerHTML = `
          <div class="flex items-center justify-between gap-3">
            <div class="text-[14px] font-extrabold text-[#1F192F]">${entry[titleKey] || '-'}</div>
            <div class="text-[11px] font-semibold text-[#8B86A3]">${formatHistoryDate(entry[metaLabel])}</div>
          </div>
          <div class="mt-1 text-[12px] font-semibold text-[#6B7280]">${entry[subtitleKey] || '-'}</div>
          <div class="mt-2 inline-flex items-center gap-2 rounded-full bg-[#FFF0F0] px-3 py-[4px] text-[11px] font-bold text-[#BF0B1B]">${entry.status || 'Unknown'}</div>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          if (onClick) onClick(entry);
        });
        container.appendChild(card);
      });
    }

    async function loadItemHistoryDetails(itemId) {
      const quotationBox = document.getElementById('quotationHistoryContent');
      const salesOrderBox = document.getElementById('salesOrderHistoryContent');
      const purchaseOrderBox = document.getElementById('purchaseOrderHistoryContent');
      if (!itemId) {
        renderHistoryCards(quotationBox, [], { emptyText: 'No quotations found for this item.' });
        renderHistoryCards(salesOrderBox, [], { emptyText: 'No sales orders found for this item.' });
        renderHistoryCards(purchaseOrderBox, [], { emptyText: 'No purchase orders found for this item.' });
        return;
      }

      if (quotationBox) quotationBox.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-10">Loading quotations...</div>`;
      if (salesOrderBox) salesOrderBox.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-10">Loading sales orders...</div>`;
      if (purchaseOrderBox) purchaseOrderBox.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-10">Loading purchase orders...</div>`;

      try {
        const [qRes, soRes, poRes] = await Promise.all([
          fetch(`/api/items/${itemId}/quotations`, { credentials: 'include' }),
          fetch(`/api/items/${itemId}/sales-orders`, { credentials: 'include' }),
          fetch(`/api/items/${itemId}/purchase-orders`, { credentials: 'include' }),
        ]);

        const qData = await qRes.json();
        const soData = await soRes.json();
        const poData = await poRes.json();

        renderHistoryCards(quotationBox, qData?.quotations || [], {
          emptyText: 'No quotations found for this item.',
          titleKey: 'quotationNumber',
          subtitleKey: 'customerName',
          metaLabel: 'quotedDate',
          onClick: (entry) => {
            if (!entry?.id) return;
            window.open(`/dashboard/index.html?view=create-quotation&id=${entry.id}`, '_blank', 'noopener');
          },
        });

        renderHistoryCards(salesOrderBox, soData?.salesOrders || [], {
          emptyText: 'No sales orders found for this item.',
          titleKey: 'salesOrderNumber',
          subtitleKey: 'customerName',
          metaLabel: 'orderDate',
          onClick: (entry) => {
            if (!entry?.id) return;
            window.open(`/dashboard/index.html?view=create-sales-order&id=${entry.id}`, '_blank', 'noopener');
          },
        });

        renderHistoryCards(purchaseOrderBox, poData?.purchaseOrders || [], {
          emptyText: 'No purchase orders found for this item.',
          titleKey: 'purchaseOrderNumber',
          subtitleKey: 'vendorName',
          metaLabel: 'orderDate',
          onClick: (entry) => {
            if (!entry?.id) return;
            window.open(`/dashboard/index.html?view=purchase-orders/create-purchase-order&id=${entry.id}`, '_blank', 'noopener');
          },
        });
      } catch (err) {
        renderHistoryCards(quotationBox, [], { emptyText: 'Failed to load quotations.' });
        renderHistoryCards(salesOrderBox, [], { emptyText: 'Failed to load sales orders.' });
        renderHistoryCards(purchaseOrderBox, [], { emptyText: 'Failed to load purchase orders.' });
      }
    }

    async function loadItemBOMDetails(itemId) {
      const container = document.getElementById('bomDetailsContent');
      if (!container) return;

      container.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-10">Loading BOM components...</div>`;

      if (!itemId) {
        container.innerHTML = `<div class="flex items-center justify-center text-[#8B86A3] py-10">No item selected.</div>`;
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
          // Only if no BOM, check type to give specific message
          const isMakeItem = type.includes('make');
          if (!isMakeItem && type !== '') { // If explicitly not make
            container.innerHTML = `
                    <div class="flex flex-col items-center justify-center text-[#8B86A3] py-10 gap-2">
                    <i class="fa-solid fa-circle-info text-[24px]"></i>
                    <span>BOM components are only available for 'make' items.</span>
                    </div>`;
            return;
          }

          container.innerHTML = `
            <div class="flex flex-col items-center justify-center text-[#8B86A3] py-10 gap-2">
              <i class="fa-solid fa-box-open text-[24px]"></i>
              <span>No BOM components found for this item.</span>
            </div>`;
          return;
        }

        let html = `
          <div class="overflow-hidden rounded-[12px] border border-[#EAEAEA]">
            <table class="w-full text-left text-[14px]">
              <thead class="bg-[#F9FAFB] text-[12px] font-semibold text-[#6B7280]">
                <tr>
                  <th class="px-4 py-3">Component Name</th>
                  <th class="px-4 py-3 text-center">Qty</th>
                  <th class="px-4 py-3 text-right">UoM</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#EAEAEA]">
        `;

        bom.forEach(comp => {
          const compItemName = comp.componentItem?.itemName || comp.componentItem?.itemTitle || 'Unknown Item';
          const compItemId = comp.componentItem?.itemId || '';
          const displayCode = compItemId ? `<span class="hidden sm:inline text-[#8B86A3] mr-1">${compItemId}</span>` : '';

          html += `
                <tr class="hover:bg-[#F9FAFB]">
                  <td class="px-4 py-3 font-medium text-[#1F192F]">
                    ${displayCode} ${compItemName}
                  </td>
                  <td class="px-4 py-3 text-center text-[#6B7280]">${comp.quantityPerUnit}</td>
                  <td class="px-4 py-3 text-right text-[#6B7280]">${comp.unitOfMeasure || '-'}</td>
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
        container.innerHTML = `<div class="flex items-center justify-center text-[#EF4444] py-10">Failed to load BOM components.</div>`;
      }
    }

    async function handleFileUpload(file) {
      if (!file) return;
      const formData = new FormData();
      formData.append('file', file);
      if (lastCreatedQuotationId) {
        formData.append('quotation_id', String(lastCreatedQuotationId));
      }
      try {
        const res = await fetch('/api/uploads', { method: 'POST', body: formData, credentials: 'include' });
        const data = await res.json();
        if (data && data.filePath) {
          currentFiles.push(data.filePath);
          renderFileList();
          markDirty();
        } else {
          Swal.fire('Error', 'File upload failed', 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'Upload failed', 'error');
      }
    }

    async function saveQuotationItems(quotationId) {
      if (!quotationId) return;
      const catalogItems = summaryItems.map((item) => ({
        item_title: item.title,
        item_subtitle: item.subtitle,
        item_id: item.itemId || null,
        quantity: Number(item.quantity) || 1,
        price: Number(item.price ?? item.total) || 0,
        total: Number(item.total ?? item.price) || 0,
        is_subcontracted: !!item.is_subcontracted,
        vendor_id: item.vendor_id
      }));
      const additionalItems = additionalCosts.map((a) => ({
        item_title: a.name,
        item_subtitle: 'Additional Cost',
        item_id: null,
        quantity: 1,
        price: Number(a.amount) || 0,
        total: Number(a.amount) || 0,
        is_subcontracted: false,
        vendor_id: null
      }));

      const payload = { items: [...catalogItems, ...additionalItems] };
      try {
        const res = await fetch(`/api/quotation-items/${quotationId}/bulk`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'include',
        });
        if (!res.ok) throw new Error('Failed to sync items');
      } catch (err) {
        Swal.fire('Warning', 'Quotation saved but items could not be synced.', 'warning');
      }
    }

    async function saveQuotationComments(quotationId) {
      console.log('[Debug] saveQuotationComments called for ID:', quotationId);
      console.log('[Debug] Current comments queue:', quotationComments);
      if (!quotationId || quotationComments.length === 0) return;
      for (const c of quotationComments) {
        try {
          const res = await fetch('/api/quotation-comments/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              quotation_id: quotationId,
              comment: c.comment,
              created_by: c.created_by,
              attachment_path: c.attachment_path || null,
              mentioned_user_ids: c.mentions || [] 
            }),
            credentials: 'include',
          });
          
          const data = await res.json().catch(() => ({}));
          // If there's a reaction on this unsaved note, persist it now
          if (res.ok && data.comment?.id && c.reaction) {
            try {
              await fetch('/api/internal-note-reactions/add', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  note_id: data.comment.id,
                  note_type: 'quotation',
                  emoji: c.reaction
                }),
                credentials: 'include'
              });
            } catch (reErr) {
              console.error('Failed to save reaction for comment', data.comment.id, reErr);
            }
          }
        } catch (err) {
          console.error('Failed to save comment', err);
          Swal.fire('Error', 'Failed to save one or more internal notes.', 'error');
        }
      }
      quotationComments = [];
    }

    function renderLinkedSalesOrderBanner(salesOrderOrId) {
      const banner = $('quotationLinkageBanner');
      const anchor = document.getElementById('linkedSalesOrderAnchor');
      const noLinked = document.getElementById('noLinkedSo');
      const btnLink = $('btnManualLinkSo');
      const jobsLabel = document.getElementById('linkedJobsLabel');
      const jobsList = document.getElementById('linkedJobsList');
      const poLabel = document.getElementById('linkedPoLabel');
      const poList = document.getElementById('linkedPoList');
      if (!banner) return;
      if (!salesOrderOrId) {
        if (lastCreatedQuotationId) {
          banner.classList.remove('hidden');
          if (anchor) anchor.classList.add('hidden');
          if (noLinked) noLinked.classList.remove('hidden');
          if (btnLink) btnLink.classList.remove('hidden');
          if (jobsLabel) jobsLabel.classList.add('hidden');
          if (jobsList) jobsList.textContent = '';
          if (poLabel) poLabel.classList.add('hidden');
          if (poList) poList.textContent = '';
        } else {
          banner.classList.add('hidden');
        }
        return;
      }
      banner.classList.remove('hidden');
      const so = typeof salesOrderOrId === 'object' ? salesOrderOrId : null;
      const soId = so?.id ?? salesOrderOrId;
      const soNum = so?.sales_order_number ?? `SO-${soId}`;
      const linkedJobs = Array.isArray(so?.linked_jobs) ? so.linked_jobs : [];
      const linkedPos = Array.isArray(so?.linked_purchase_orders) ? so.linked_purchase_orders : [];
      if (anchor) {
        anchor.href = `/dashboard/index.html?view=create-sales-order&id=${soId}`;
        anchor.textContent = soNum;
        anchor.classList.remove('hidden');
      }
      if (noLinked) noLinked.classList.add('hidden');
      if (btnLink) btnLink.classList.remove('hidden');
      if (jobsLabel && jobsList) {
        if (linkedJobs.length > 0) {
          jobsLabel.classList.remove('hidden');
          jobsList.innerHTML = linkedJobs.map(j =>
            `<a href="/dashboard/index.html?view=edit-job&id=${j.id}" target="_blank" class="text-[#2563eb] font-semibold mr-2">#${j.id}</a>`
          ).join('');
        } else {
          jobsLabel.classList.add('hidden');
          jobsList.textContent = '';
        }
      }
      if (poLabel && poList) {
        if (linkedPos.length > 0) {
          poLabel.classList.remove('hidden');
          poList.innerHTML = linkedPos.map(po =>
            `<a href="/dashboard/index.html?view=purchase-orders/create-purchase-order&id=${po.id}" target="_blank" class="text-[#2563eb] font-semibold mr-2">${po.po_number || 'PO#' + po.id}</a>`
          ).join('');
        } else {
          poLabel.classList.add('hidden');
          poList.textContent = '';
        }
      }
    }

    async function handleSaveQuotation() {
      const required = ['customerName', 'status', 'currencyCode', 'salesPerson'];
      for (const id of required) {
        const el = $(id);
        if (!el || !el.value.trim()) {
          Swal.fire('Missing Field', `Please fill in ${id}`, 'warning');
          return;
        }
      }

      // Validate BOM and Routing for all items
      const itemsWithoutItemId = summaryItems.filter((i) => !i.itemId);
      if (itemsWithoutItemId.length > 0) {
        Swal.fire(
          'Incomplete items',
          'All items must be selected from the catalog. BOM and Routing are required for cost calculation.',
          'warning'
        );
        return;
      }
      const itemsMissingRouting = summaryItems.filter((i) => i.itemId && !i.hasRouting && !i.is_subcontracted);
      if (itemsMissingRouting.length > 0) {
        Swal.fire(
          'Routing operations missing',
          'Please create routing operations before saving the quotation.',
          'warning'
        );
        return;
      }
      const itemsMissingBom = summaryItems.filter((i) => i.itemId && !i.hasBom && !i.is_subcontracted);
      if (itemsMissingBom.length > 0) {
        Swal.fire(
          'BOM components missing',
          'BOM components are missing for one or more items. Please complete the BOM before creating the quotation.',
          'warning'
        );
        return;
      }

      const quotationId = lastCreatedQuotationId;
      const isEdit = Boolean(quotationId);
      const newStatus = $('status')?.value || 'pending';
      const isApprovedOrWonStatus = (value) => {
        const normalized = String(value ?? '').trim().toLowerCase();
        return normalized === 'won' || normalized === 'approved';
      };
      const statusLabel = isApprovedOrWonStatus(newStatus) ? (newStatus.toLowerCase() === 'won' ? 'Won' : 'Approved') : '';

      let shouldPrompt = false;
      let existingHasSalesOrder = false;
      let prevStatus = null;
      if (isEdit) {
        const existing = await fetch(`/api/quotations/${quotationId}`, { credentials: 'include' })
          .then(r => r.json())
          .then(d => d.quotation)
          .catch(() => null);
        prevStatus = existing?.status ?? null;
        existingHasSalesOrder = Boolean(existing?.sales_order_id || existing?.salesOrder?.id);
      }

      if (isApprovedOrWonStatus(newStatus)) {
        shouldPrompt = isEdit
          ? (!isApprovedOrWonStatus(prevStatus) && !existingHasSalesOrder)
          : true;
      }

      if (shouldPrompt) {
        const result = await Swal.fire({
          title: 'Quotation Approved',
          html: `The quotation status is set to ${statusLabel}. Do you want to create a Sales Order?`,
          icon: 'question',
          showCancelButton: false,
          showDenyButton: true,
          confirmButtonText: 'Yes, create Sales Order',
          denyButtonText: 'No, I will create the Sales Order manually',
        });

        await promptForAdditionalCosts();
        await performSaveQuotation();
        if (result.isConfirmed) {
          try {
            const res = await fetch('/api/sales-orders/from-quotation', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ quotation_id: lastCreatedQuotationId || quotationId }),
              credentials: 'include',
            });
            const data = await res.json();
            if (res.ok && data.salesOrder?.id) {
              Swal.fire('Success', 'Sales Order created! Redirecting...', 'success');
              if (typeof loadView === 'function') {
                loadView(`pages/sales-order/create.html?id=${data.salesOrder.id}`, false);
              } else {
                window.location.href = `/dashboard/index.html?view=create-sales-order&id=${data.salesOrder.id}`;
              }
              return;
            }
          } catch (e) {
            console.error('Create SO from quotation failed:', e);
            Swal.fire('Error', 'Failed to create Sales Order. Quotation was saved.', 'error');
          }
        }
        return;
      }

      await promptForAdditionalCosts();
      await performSaveQuotation();
    }

    async function promptForAdditionalCosts() {
      let addMore = true;
      while (addMore) {
        const { value: wantAdd } = await Swal.fire({
          title: 'Additional Costs',
          text: 'Would you like to add any additional cost (e.g., carriage cost)?',
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Yes',
          cancelButtonText: 'No',
        });

        if (wantAdd) {
          const { value: formValues } = await Swal.fire({
            title: 'Add Additional Cost',
            html:
              '<label class="block text-left text-[14px] font-bold mb-1">Cost Name</label>' +
              '<input id="swal-cost-name" class="swal2-input mt-0" placeholder="e.g. Carriage Cost">' +
              '<label class="block text-left text-[14px] font-bold mb-1 mt-4">Amount (£)</label>' +
              '<input id="swal-cost-amount" type="number" class="swal2-input mt-0" placeholder="0.00">',
            focusConfirm: false,
            preConfirm: () => {
              const name = document.getElementById('swal-cost-name').value;
              const amount = document.getElementById('swal-cost-amount').value;
              if (!name || !amount) {
                Swal.showValidationMessage('Please enter both name and amount');
                return false;
              }
              return { name, amount: parseFloat(amount) };
            }
          });

          if (formValues) {
            additionalCosts.push({ name: formValues.name, amount: formValues.amount });
            renderSummaryItems();
          }
        } else {
          addMore = false;
        }
      }
    }

    async function performSaveQuotation() {
      const quotationId = lastCreatedQuotationId;
      const isEdit = Boolean(quotationId);

      // Attempt auto-resolve if ID is missing but name is present
      if (!selectedCustomerId && !initialCustomerId && $('customerName')?.value.trim()) {
        const nameVal = $('customerName').value.trim();
        try {
          const res = await fetch(`/api/customers/search?q=${encodeURIComponent(nameVal)}`);
          const customers = await res.json();
          if (Array.isArray(customers) && customers.length > 0) {
            // Precise match check
            const match = customers.find(c => c.customerName.toLowerCase() === nameVal.toLowerCase());
            if (match) {
              selectedCustomerId = match.id;
              selectedCustomerEmail = match.emailAddress || '';
            }
          }
        } catch (e) {
          // ignore auto-resolve error
        }
      }

      const customerIdToUse = selectedCustomerId || initialCustomerId;
      if (!customerIdToUse) {
        Swal.fire('Select Customer', 'Please choose an existing customer from the suggestions before saving.', 'warning');
        return;
      }

      const fin = computeQuotationFinancials();
      const subtotal = fin.subtotalWithMarkup;
      const tax = fin.tax;
      const total = fin.grandTotal;
      const include_tax = fin.includeTax;
      const markup_percent = fin.markupPctVal;

      const quotationData = {
        quotation_number: getCurrentQuotationNumber(),
        customer_id: customerIdToUse,
        customer_name: $('customerName')?.value || '',
        customer_address: $('billingAddress')?.value || '',
        customer_phone: $('customerContact')?.value || '',
        customer_email: selectedCustomerEmail || initialCustomerEmail || '',
        payment_terms: $('paymentTerms')?.value || '',
        status: isEdit ? ($('status')?.value || 'pending') : ($('status')?.value || 'draft'),
        priority: $('priority')?.value || 'low',
        currency_code: $('currencyCode')?.value || 'GBP',
        customer_tier: $('customerTier')?.value || 'gold',
        customer_po: $('customerPO')?.value || '',
        sales_person: (windowUser && windowUser.fullName) ? windowUser.fullName : ($('salesPerson')?.value || ''),
        expiration_date: $('expirationDate')?.value || '',
        quoted_date: $('quotedDate')?.value || '',
        customer_notes: $('customerNotes')?.value || '',
        subtotal,
        tax_amount: tax,
        total_amount: total,
        include_tax,
        markup_percent,
        attachments: currentFiles.join(',') || null,
      };

      const endpoint = isEdit ? `/api/quotations/${quotationId}` : '/api/quotations/add';
      const method = isEdit ? 'PUT' : 'POST';

      try {
        const res = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(quotationData),
          credentials: 'include',
        });
        const data = await res.json();
        if (!res.ok || !data.quotation) {
          throw new Error(data.message || 'Failed to save quotation');
        }

        lastCreatedQuotationId = data.quotation.id;
        initialCustomerId = data.quotation.customer?.id || customerIdToUse;
        selectedCustomerId = initialCustomerId;
        initialCustomerEmail =
          data.quotation.customer?.emailAddress ||
          data.quotation.customer?.email ||
          data.quotation.customer_email ||
          selectedCustomerEmail ||
          initialCustomerEmail ||
          '';
        selectedCustomerEmail = initialCustomerEmail;
        syncQuotationIdentifiers(data.quotation);

        await saveQuotationItems(lastCreatedQuotationId);
        await saveQuotationComments(lastCreatedQuotationId);

        resetDirty();
        stopAutoRefresh();
        setQuotationMode('view');
        if (data.quotation?.salesOrder || data.quotation?.sales_order_id) {
          renderLinkedSalesOrderBanner({
            ...(data.quotation.salesOrder || { id: data.quotation.sales_order_id }),
            linked_jobs: data.quotation.linked_jobs || [],
            linked_purchase_orders: data.quotation.linked_purchase_orders || [],
          });
        }
        Swal.fire('Success', isEdit ? 'Quotation updated successfully!' : 'Quotation saved successfully!', 'success');
      } catch (err) {
        Swal.fire('Error', err.message || 'Failed to save quotation', 'error');
      }
    }

    function bindSummaryButtons() {
      const btnAddOther = $('btnAddOther');
      const btnAddItem = $('btnAddItem');
      const btnCancelEdit = $('btnCancelEditItem');
      const itemTitleInput = $('itemTitle');
      const btnCreateNewItem = $('btnCreateNewItem');

      if (btnCreateNewItem) {
        btnCreateNewItem.onclick = (e) => {
          e.preventDefault();
          if (window.CreateItemModal) {
            window.CreateItemModal.open((newItem) => {
              // Populate the add item row with the new item details
              if ($('itemTitle')) $('itemTitle').value = newItem.title || '';
              if ($('itemSubtitle')) $('itemSubtitle').value = newItem.subtitle || '';
              if ($('itemQty')) $('itemQty').value = 1;
              if ($('selectedItemId')) $('selectedItemId').value = newItem.id || '';

              // Trigger input event to simulate search selection if needed, 
              // or just leave it populated for the user to review and click Add.
              // We reset editing index to ensure it's added as new.
              editingItemIndex = -1;
              if (btnCancelEdit) btnCancelEdit.classList.add('hidden');
              if (btnAddItem) {
                btnAddItem.textContent = 'Add Item';
                btnAddItem.classList.add('bg-[#BF0B1B]');
                btnAddItem.classList.remove('bg-[#292D32]');
              }
            });
          } else {
            console.warn('CreateItemModal component not ready');
          }
        };
      }

      if (itemTitleInput) {
        itemTitleInput.addEventListener('input', (e) => {
          if ($('selectedItemId')) $('selectedItemId').value = ''; // Force re-selection
          fetchItemSuggestions(e.target.value);
        });
        document.addEventListener('click', (e) => {
          const suggestionsBox = $('itemSuggestions');
          if (suggestionsBox && !itemTitleInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
            suggestionsBox.classList.add('hidden');
          }
        });
      }

      if (btnAddOther) {
        btnAddOther.onclick = (e) => {
          e.preventDefault();
          const row = $('summaryAddRow');
          if (row) {
            if (row.classList.contains('hidden')) {
              row.classList.remove('hidden');
              row.classList.add('flex');
            } else {
              row.classList.add('hidden');
              row.classList.remove('flex');
            }
          }
        };
      }


      if (btnCancelEdit) {
        btnCancelEdit.onclick = (e) => {
          e.preventDefault();
          editingItemIndex = -1;
          $('itemTitle').value = '';
          $('itemSubtitle').value = '';
          $('itemQty').value = '1';
          if ($('selectedItemId')) $('selectedItemId').value = '';

          if (btnAddItem) {
            btnAddItem.textContent = 'Add Item';
            btnAddItem.classList.add('bg-[#BF0B1B]');
            btnAddItem.classList.remove('bg-[#292D32]');
          }
          btnCancelEdit.classList.add('hidden');

          // Clear selection highlight
          const body = $('summaryItemsBody');
          if (body) body.querySelectorAll('.summary-row').forEach((r) => r.classList.remove('quotation-item-active'));


          if ($('isSubcontracted')) $('isSubcontracted').checked = false;
          if ($('costContainer')) $('costContainer').classList.add('hidden');
          if ($('itemBasePrice')) {
            $('itemBasePrice').value = '';
            $('itemBasePrice').classList.remove('bg-[#FFFBEB]', 'border-[#F59E0B]');
            $('itemBasePrice').classList.add('bg-[#F9FAFB]');
          }
        };
      }

      if ($('isSubcontracted')) {
        $('isSubcontracted').addEventListener('change', (e) => {
          const priceInput = $('itemBasePrice');
          const container = $('costContainer');
          if (e.target.checked) {
            // Subcontracting ON: Show field and highlight manual entry
            if (container) container.classList.remove('hidden');
            if (priceInput) {
              priceInput.classList.add('bg-[#FFFBEB]', 'border-[#F59E0B]');
              priceInput.classList.remove('bg-[#F9FAFB]');
              priceInput.placeholder = "Enter price...";
              priceInput.focus();
            }
          } else {
            // Subcontracting OFF: Hide field and restore standard look
            if (container) container.classList.add('hidden');
            if (priceInput) {
              priceInput.classList.remove('bg-[#FFFBEB]', 'border-[#F59E0B]');
              priceInput.classList.add('bg-[#F9FAFB]');
              if (currentSelectedItem) {
                priceInput.value = currentSelectedItem.default_unit_price || currentSelectedItem.perUnitPrice || 0;
              }
            }
          }
        });
      }

      if (btnAddItem) {
        btnAddItem.onclick = async (e) => {
          e.preventDefault();
          if (btnAddItem.disabled) return;
          btnAddItem.disabled = true;
          try {
          const title = $('itemTitle')?.value.trim();
          const subtitle = $('itemSubtitle')?.value.trim();
          const qtyVal = $('itemQty')?.value.trim();
          const selectedItemId = $('selectedItemId')?.value;

          if (!selectedItemId) {
            Swal.fire('Select item', 'Please select an item from the inventory list. Cost is calculated from BOM and Routing.', 'warning');
            return;
          }

          if (!title) {
            Swal.fire('Missing fields', 'Item name is required', 'warning');
            return;
          }

          const quantity = parseFloat(qtyVal) || 1;
          const isSubcontracted = $('isSubcontracted')?.checked || false;
          const manualPrice = parseFloat($('itemBasePrice')?.value) || 0;

          // Fetch cost from BOM + Routing
          let costData;
          try {
            if (isSubcontracted) {
              // Subcontracted items ignore internal BOM/Routing costs per user instruction
              costData = {
                setupCost: 0,
                unitRuntimeCost: 0,
                unitBomCost: 0,
                totalCost: manualPrice * quantity,
                hasBom: true,
                hasRouting: true,
                costBreakdown: {
                  totalCost: manualPrice * quantity,
                  bomCost: 0,
                  routingCost: 0,
                  bomLines: [{ componentName: "Subcontracted Service (Manual Price)", lineCost: manualPrice * quantity, includeCost: true }],
                  routingLines: []
                }
              };
            } else {
              costData = await fetchItemCost(selectedItemId, quantity);
            }

            // Calculation Logic:
            // 1. If subcontracted: Total = manualPrice * quantity
            // 2. If not subcontracted: Total = setupCost + (unitRuntime + unitBom + manualPrice) * quantity
            const setupCost = Number(costData.setupCost) || 0;
            const unitRuntime = Number(costData.unitRuntimeCost) || 0;
            const unitBom = Number(costData.unitBomCost) || 0;

            let lineTotal;
            if (isSubcontracted) {
              lineTotal = manualPrice * quantity;
            } else {
              // manualPrice here contains either the warehouse price (auto-populated) or a user override
              lineTotal = setupCost + (unitRuntime + unitBom + manualPrice) * quantity;
            }

            const unitCost = quantity > 0 ? lineTotal / quantity : 0;

            // Assign back to costData so it's consistent for the payload
            costData.totalCost = lineTotal;
            costData.price = unitCost;

          } catch (err) {
            Swal.fire('Cost calculation failed', err.message || 'Could not fetch item cost. Ensure BOM and Routing are set up.', 'error');
            return;
          }

          const lineTotal = costData.totalCost;
          const unitCost = costData.price;


          // Capture image and description from selected item
          let itemImage = null;
          let attachments = null;
          let description = null;
          if (currentSelectedItem && String(currentSelectedItem.id) === String(selectedItemId)) {
            itemImage = currentSelectedItem.itemImage;
            attachments = currentSelectedItem.attachments;
            description = currentSelectedItem.description || currentSelectedItem.itemDescription || null;
          }
          currentSelectedItem = null;

          const itemPayload = {
            title,
            subtitle: subtitle || '',
            description: description || '',
            price: unitCost,
            quantity,
            total: lineTotal,
            unit: 'Unit',
            itemId: selectedItemId,
            itemImage,
            attachments,
            bomCost: costData.bomCost,
            routingCost: costData.routingCost,
            totalCost: lineTotal,
            bomComponents: costData.bomComponents || [],
            routingOperations: costData.routingOperations || [],
            hasBom: costData.hasBom,
            hasRouting: costData.hasRouting,
            costBreakdown: costData.costBreakdown || null,
            is_subcontracted: isSubcontracted,
            unit_base_price: manualPrice,
          };


          if (editingItemIndex >= 0) {
            summaryItems[editingItemIndex] = {
              ...summaryItems[editingItemIndex],
              ...itemPayload,
              itemImage: itemImage || summaryItems[editingItemIndex].itemImage,
              attachments: attachments || summaryItems[editingItemIndex].attachments,
            };
            editingItemIndex = -1;
            btnAddItem.textContent = 'Add Item';
            btnAddItem.classList.add('bg-[#BF0B1B]');
            btnAddItem.classList.remove('bg-[#292D32]');
            if (btnCancelEdit) btnCancelEdit.classList.add('hidden');
          } else {
            summaryItems.push(itemPayload);
          }

          $('itemTitle').value = '';
          $('itemSubtitle').value = '';
          $('itemQty').value = '1';
          if ($('selectedItemId')) $('selectedItemId').value = '';
          if ($('isSubcontracted')) $('isSubcontracted').checked = false;
          if ($('vendorSearchContainer')) {
            $('vendorSearchContainer').classList.add('hidden');
            $('vendorSearchContainer').classList.remove('flex');
          }
          if ($('subcontractVendorSearch')) $('subcontractVendorSearch').value = '';
          if ($('subcontractVendorId')) $('subcontractVendorId').value = '';
          $('itemSuggestions')?.classList.add('hidden');

          renderSummaryItems();
          // Scroll to newly added item
          const itemsBody = document.getElementById('summaryItemsBody');
          if (itemsBody) itemsBody.scrollTop = itemsBody.scrollHeight;
          markDirty();
          startAutoRefreshIfNeeded();
          } finally {
            btnAddItem.disabled = false;
          }
        };
      }

      // Markup input change handler
      const markupInput = $('quotationMarkup');
      if (markupInput) {
        markupInput.addEventListener('input', () => {
          renderSummaryItems();
          markDirty();
        });
        markupInput.addEventListener('change', () => {
          renderSummaryItems();
        });
      }
      // Add additional cost (e.g. carriage) from main screen
      const btnAddAdditionalCost = $('btnAddAdditionalCost');
      if (btnAddAdditionalCost) {
        btnAddAdditionalCost.onclick = async () => {
          const { value: formValues } = await Swal.fire({
            title: 'Add Additional Cost',
            html:
              '<label class="block text-left text-[14px] font-bold mb-1">Cost Name</label>' +
              '<input id="swal-cost-name" class="swal2-input mt-0" placeholder="e.g. Carriage Cost">' +
              '<label class="block text-left text-[14px] font-bold mb-1 mt-4">Amount (£)</label>' +
              '<input id="swal-cost-amount" type="number" class="swal2-input mt-0" placeholder="0.00">',
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'Add',
            preConfirm: () => {
              const name = document.getElementById('swal-cost-name')?.value?.trim();
              const amount = document.getElementById('swal-cost-amount')?.value;
              if (!name || amount === '' || amount == null) {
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
        };
      }
    }

    async function initInternalNotesComponent() {
      console.log('[Debug] initInternalNotesComponent called');
      const container = document.querySelector('[data-component="internal-notes"]');
      if (!container) {
        console.error('[Debug] Internal notes container not found');
        return null;
      }
      if (!window.InternalNotesComponent) {
        console.error('[Debug] window.InternalNotesComponent is missing (Retry in 500ms)');
        // Simple retry mechanism if script is still parsing
        await new Promise(r => setTimeout(r, 500));
        if (!window.InternalNotesComponent) return null;
      }
      console.log('[Debug] Initializing InternalNotesComponent');

      const renderAttachmentPreviewHelper = async (container, path) => {
        if (!container || !path) return;
        const url = normalizeAttachmentUrl(path);
        const isPdf = isPdfAttachment(path);

        if (isPdf) {
          container.innerHTML = `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-white text-[8px] font-bold text-[#1F192F]">PDF</div>`;
          await generateGenericPdfThumbnail(container, url);
        } else {
          // Determine if image
          const ext = path.split('.').pop().toLowerCase();
          if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
            const imgStyle = "width: 28px; height: 28px; border-radius: 6px; border: 1px solid #E2DEF9; object-fit: cover; background: #fff;";
            container.innerHTML = `<img src="${url}" style="${imgStyle}" alt="File">`;
          } else {
            container.innerHTML = `<div class="w-[28px] h-[28px] rounded-[6px] border border-[#E2DEF9] flex items-center justify-center bg-[#F9FAFB] text-[#CCC] text-[8px] font-bold">${ext.toUpperCase().substring(0, 3)}</div>`;
          }
        }
      };

      const contextKey = lastCreatedQuotationId || getQueryParam('id');
      if (contextKey) {
        container.dataset.contextKey = `quotation:${contextKey}`;
      }
      const api = window.InternalNotesComponent.init(container, {
        renderAttachmentPreview: renderAttachmentPreviewHelper,
        contextKey: contextKey ? `quotation:${contextKey}` : `quotation:temp-${Date.now()}`, // Temporary key if new
        quotationId: contextKey,
        markReadUrl: '/api/quotation-comments/mark-read-bulk',
        reactionAddUrl: '/api/internal-note-reactions/add',
        reactionNoteType: 'quotation'
      });
      if (!api) {
        console.error('[Debug] InternalNotesComponent.init returned null');
        return null;
      }
      internalNotesApi = api;
      const initialContextId = lastCreatedQuotationId || getQueryParam('id');
      if (initialContextId) {
        container.dataset.contextKey = `quotation:${initialContextId}`;
      }

      container.addEventListener('internal-notes:attach-request', async () => {
        if (!lastCreatedQuotationId) {
          Swal.fire('Info', 'Save the quotation first to attach a file.', 'info');
          return;
        }
        const input = document.getElementById('noteAttachmentInput');
        if (input) input.click();
      });

      container.addEventListener('internal-notes:file-selected', async (event) => {
        const file = event.detail?.file;
        if (!file) return;
        try {
          const activeId = lastCreatedQuotationId || getQueryParam('id');
          if (!activeId) {
            // Allow upload for new quotation
            // If no ID, we can't upload to a specific folder easily unless we have a temp ID or just general upload.
            // For now, let's blocking upload until save to keep it simple, or implement temp upload.
            // User only asked for "internal notes", usually implies text. 
            // If we really want to support attachments on UNSAVED quotations, we need backend support or temp storage.
            // Let's stick to text notes for unsaved for now to avoid complexity, or allow if we have a general upload endpoint.
            // But existing endpoint requires quotation_id.
            Swal.fire('Info', 'Please save the quotation first to attach a file.', 'info');
            return;
          }
          lastCreatedQuotationId = Number(activeId);
          const formData = new FormData();
          formData.append('file', file);
          if (cachedQuotationNumber) formData.append('quotation_number', cachedQuotationNumber);
          formData.append('quotation_id', String(lastCreatedQuotationId));
          const res = await fetch('/api/quotation-comments/upload', { method: 'POST', body: formData, credentials: 'include' });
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
        const attachmentPath = event.detail?.attachmentPath || pendingNoteAttachment;
        const mentions = event.detail?.mentions || [];
        if (!text && !attachmentPath) return;

        const activeId = lastCreatedQuotationId || getQueryParam('id');
        if (!activeId) {
          // Optimistic Note Handling
          const user = windowUser?.fullName || 'You';
          const messageText = text || 'Attachment';
          const noteObj = {
            comment: messageText,
            created_by: user,
            attachment_path: attachmentPath || null,
            mentions: mentions,
            reaction: null // To be filled by internal-notes:reaction
          };
          quotationComments.push(noteObj);

          api.appendNote({
            message: messageText,
            attachmentPath,
            isSelf: true,
            avatarUrl: '',
            timeLabel: 'Just now',
            authorName: user,
            commentId: null // Temp ID
          });

          pendingNoteAttachment = null;
          markDirty();
          return;
          // Swal.fire('Save Required', 'Please save the quotation before adding internal notes.', 'info');
          // return;
        }
        const numericId = Number(activeId);
        if (!numericId || Number.isNaN(numericId)) {
          Swal.fire('Error', 'Invalid quotation ID. Please reload the page.', 'error');
          return;
        }
        lastCreatedQuotationId = numericId;

        const user = windowUser?.fullName || 'You';
        const messageText = text || 'Attachment';
        try {
          const res = await fetch('/api/quotation-comments/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quotation_id: numericId, comment: messageText, created_by: user, attachment_path: attachmentPath || null, mentioned_user_ids: mentions }),
            credentials: 'include'
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data?.message || 'Failed to save note');
          }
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
          Swal.fire('Error', err.message || 'Failed to save note. Please try again.', 'error');
        }
      });

      container.addEventListener('internal-notes:reaction', (event) => {
        const { noteAuthor, noteMessage, emoji } = event.detail;
        console.log('[Debug] Received offline reaction:', { noteAuthor, noteMessage, emoji });
        
        // Find the note in our local queue
        // We match by author and message (approximate since it's local draft)
        const note = quotationComments.find(n => n.created_by === noteAuthor && n.comment === noteMessage);
        if (note) {
          note.reaction = emoji;
          console.log('[Debug] Updated local note with reaction:', note);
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

    async function initEditModeIfNeeded() {
      let id = getQueryParam('id');
      if (!id) {
        id = sessionStorage.getItem('editQuotationId');
      }
      if (!id) return;
      lastCreatedQuotationId = Number(id);
      const notesContainer = document.querySelector('[data-component="internal-notes"]');
      if (notesContainer && lastCreatedQuotationId) {
        notesContainer.dataset.contextKey = `quotation:${lastCreatedQuotationId}`;
      }

      try {
        const res = await fetch(`/api/quotations/${id}`, { credentials: 'include' });
        const data = await res.json();
        const q = data?.quotation;
        if (!res.ok || !q) return;

        syncQuotationIdentifiers(q);
        if ($('createQuotationBtn')) $('createQuotationBtn').textContent = 'Update Quotation';

        if (q.salesOrder || q.sales_order_id) {
          renderLinkedSalesOrderBanner({
            ...(q.salesOrder || { id: q.sales_order_id }),
            linked_jobs: q.linked_jobs || [],
            linked_purchase_orders: q.linked_purchase_orders || [],
          });
        } else {
          renderLinkedSalesOrderBanner(null);
        }

        selectedCustomerId = q.customer_id || q.customer?.id;
        $('customerName').value = q.customer_name || q.customer?.customerName || '';
        $('billingAddress').value = q.customer_address || q.customer?.address || q.customer?.billingAddress || '';
        $('paymentTerms').value = q.payment_terms || q.customer?.paymentTerms || '';
        $('status').value = q.status || 'pending';
        $('priority').value = q.priority || 'low';
        $('currencyCode').value = q.currency_code || q.customer?.currency || 'GBP';
        $('customerTier').value = q.customer_tier || 'gold';
        $('customerPO').value = q.customer_po || '';
        if (q.sales_person) $('salesPerson').value = q.sales_person;
        $('expirationDate').value = (q.expiration_date || '').split('T')[0];
        $('quotedDate').value = (q.quoted_date || '').split('T')[0];
        $('customerNotes').value = q.customer_notes || '';

        if ($('includeTaxToggle')) {
          $('includeTaxToggle').checked = q.include_tax !== undefined ? (q.include_tax === true || q.include_tax === 1) : false;
        }
        if ($('quotationMarkup') && q.markup_percent !== undefined && q.markup_percent !== null) {
          $('quotationMarkup').value = Number(q.markup_percent) || 0;
        }

        const storedContact = q.customer_phone || q.customer?.phoneNo || '';
        if (q.customer && selectedCustomerId) {
          selectCustomer(q.customer);
          const pocSelect = $('customerContact');
          if (pocSelect && storedContact) {
            const hasMatch = Array.from(pocSelect.options).some(o => o.value === storedContact);
            if (!hasMatch && storedContact) {
              const opt = document.createElement('option');
              opt.value = storedContact;
              opt.textContent = 'Saved: ' + (storedContact.length > 30 ? storedContact.slice(0, 30) + '...' : storedContact);
              pocSelect.appendChild(opt);
            }
            pocSelect.value = storedContact;
            updatePocDisplayFields();
          }
        } else {
          const pocSelect = $('customerContact');
          if (pocSelect) {
            pocSelect.innerHTML = '<option value="">Select customer first</option>';
            if (storedContact) {
              const opt = document.createElement('option');
              opt.value = storedContact;
              opt.textContent = 'Saved: ' + (storedContact.length > 30 ? storedContact.slice(0, 30) + '...' : storedContact);
              pocSelect.appendChild(opt);
              pocSelect.value = storedContact;
            }
            updatePocDisplayFields();
          }
        }

        if (q.attachments) {
          currentFiles = q.attachments.split(',').map((file) => file.trim()).filter(Boolean);
        } else {
          currentFiles = [];
        }
        renderFileList();

        const itemsSource = Array.isArray(q.items) ? q.items : [];
        const hasCatalogItemId = (it) => {
          const id = it.item_id ?? it.itemId;
          return id != null && id !== '';
        };
        const catalogItemsSource = itemsSource.filter(hasCatalogItemId);
        const additionalItemsSource = itemsSource.filter((it) => !hasCatalogItemId(it));
        additionalCosts = additionalItemsSource.map((it) => ({
          name: it.item_title || 'Additional',
          amount: (Number(it.price) || Number(it.total) || 0),
        }));
        summaryItems = catalogItemsSource.map((it) => {
          const isSub =
            it.is_subcontracted === true ||
            it.is_subcontracted === 1 ||
            String(it.is_subcontracted || '').toLowerCase() === 'true';
          return {
            title: it.item_title,
            subtitle: it.item_subtitle,
            description: it.item?.description || it.item?.itemDescription || null,
            price: Number(it.price) || 0,
            quantity: Number(it.quantity) || 1,
            total: Number(it.total ?? it.price) || 0,
            unit: it.unit || 'Unit',
            itemId: it.item_id || it.itemId || null,
            itemImage: it.item?.itemImage || null,
            attachments: it.item?.attachments || null,
            // Subcontracted lines use manual pricing — treat BOM/routing as satisfied so auto-refresh does not refetch BOM cost.
            hasBom: isSub ? true : null,
            hasRouting: isSub ? true : null,
            bomComponents: [],
            routingOperations: [],
            is_subcontracted: isSub,
            vendor_id: it.vendor_id,
            vendor_name: it.vendor?.vendorName || null,
          };
        });

        for (let i = 0; i < summaryItems.length; i++) {
          const it = summaryItems[i];
          if (it.itemId && !it.is_subcontracted) { // Skip auto-overriding cost for subcontracted items
            try {
              const costData = await fetchItemCost(it.itemId, it.quantity);

              summaryItems[i] = {
                ...it,
                price: costData.totalCost / (it.quantity || 1),
                total: costData.totalCost,
                totalCost: costData.totalCost,
                bomCost: costData.bomCost,
                routingCost: costData.routingCost,
                bomComponents: costData.bomComponents || [],
                routingOperations: costData.routingOperations || [],
                hasBom: costData.hasBom,
                hasRouting: costData.hasRouting,
                costBreakdown: costData.costBreakdown || null,
              };
            } catch (_) { /* keep existing */ }
          }
        }
        renderSummaryItems();
        startAutoRefreshIfNeeded();

        const commentsSource = Array.isArray(q.comments) ? q.comments : [];
        if (internalNotesApi) {
          internalNotesApi.renderNotes(
            commentsSource.map((c) => ({
              id: c.id || c.comment_id || null,
              comment: c.comment,
              created_by: c.created_by || 'User',
              attachment_path: c.attachment_path || null,
              createdAt: c.created_at || c.createdAt || new Date().toISOString(),
              reactions: c.reactions || [],
              myReactions: c.myReactions || [],
              readBy: c.readBy || [],
            })),
            { getAvatarUrl, isCurrentUserName, formatRelativeTime }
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

        initialCustomerId = q.customer?.id || q.customer_id || null;
        selectedCustomerId = initialCustomerId;
        initialCustomerEmail = q.customer_email || q.customer?.emailAddress || q.customer?.email || '';
        selectedCustomerEmail = initialCustomerEmail || selectedCustomerEmail;
        lastCreatedQuotationId = q.id;
        setQuotationMode('view');

        // Listen for highlight request from dashboard (to avoid reload)
        window.removeEventListener('dashboard:highlight-note', window._quotationHighlightHandler);
        window._quotationHighlightHandler = (e) => {
          if (internalNotesApi && e.detail && e.detail.noteId) {
            internalNotesApi.highlightNote(e.detail.noteId);
          }
        };
        window.addEventListener('dashboard:highlight-note', window._quotationHighlightHandler);

      } catch (err) {
        console.warn('Edit mode init failed:', err);
      }
    }

    function collectPreviewData() {
      const items = summaryItems.map((item, index) => ({
        index: index + 1,
        title: item.title,
        subtitle: item.subtitle,
        price: Number(item.price ?? item.total ?? 0) || 0,
        quantity: Number(item.quantity) || 1,
        unit: item.unit || 'Unit',
        total: Number(item.total ?? item.price ?? 0) || 0,
      }));

      // Include additional costs in preview
      additionalCosts.forEach((ac, idx) => {
        items.push({
          index: items.length + 1,
          title: ac.name,
          subtitle: 'Additional Cost',
          price: Number(ac.amount) || 0,
          quantity: 1,
          unit: 'Unit',
          total: Number(ac.amount) || 0,
        });
      });

      const fin = computeQuotationFinancials();
      return {
        quotationId: lastCreatedQuotationId || null,
        quotationNumber: cachedQuotationNumber || null,
        customerId: selectedCustomerId || initialCustomerId || null,
        customerEmail: selectedCustomerEmail || initialCustomerEmail || '',
        generatedAt: new Date().toISOString(),
        returnPath: window.currentViewPath || 'pages/quotation/create.html',
        totals: {
          // Preview/PDF distribution expects subtotal = pre-tax total including markup (matches line sums + markup share).
          subtotal: formatMoney(fin.subtotalWithMarkup),
          tax: formatMoney(fin.tax),
          total: formatMoney(fin.grandTotal),
        },
        details: {
          customer: $('customerName')?.value || '-',
          status: $('status')?.value || '-',
          currency: $('currencyCode')?.value || '-',
          tier: $('customerTier')?.value || '-',
          priority: $('priority')?.value || '-',
          customerPO: $('customerPO')?.value || '-',
          salesPerson: $('salesPerson')?.value || '-',
          customerContact: $('customerContact')?.value || '-',
          customerEmail: selectedCustomerEmail || initialCustomerEmail || '',
          paymentTerms: $('paymentTerms')?.value || '-',
          billingAddress: $('billingAddress')?.value || '-',
          customerNotes: $('customerNotes')?.value || '',
        },
        timeline: {
          expiration: $('expirationDate')?.value || '-',
          quoted: $('quotedDate')?.value || '-',
        },
        attachments: [...currentFiles],
        items,
      };
    }

    function bindPreview() {
      const previewBtn = $('previewQuotationBtn');
      if (!previewBtn) return;
      previewBtn.onclick = () => {
        const previewData = collectPreviewData();
        const storageKey = `quotationPreview:${Date.now()}`;
        try {
          localStorage.setItem(storageKey, JSON.stringify(previewData));
        } catch (err) {
          Swal.fire('Error', 'Unable to open preview at the moment.', 'error');
          return;
        }
        const basePath = window.location.pathname.includes('/dashboard/')
          ? '/dashboard/views/quotation-preview.html'
          : 'quotation-preview.html';
        const targetUrl = `${basePath}?previewKey=${encodeURIComponent(storageKey)}`;
        window.open(targetUrl, '_blank', 'noopener');
      };
    }

    async function initQuotationPage(force = false) {
      if (quotationPageInitialized && !force) return;
      quotationPageInitialized = true;
      window.__quotationSuppressDirty = true;
      resetState();
      bindSummaryButtons();
      await fetchCurrentUser();
      bindSectionToggles(root);
      await initInternalNotesComponent();
      await initCustomerNotesComponent();
      bindPreview();
      bindDirtyTracking();
      // Re-calculate items list height on every window resize
      window.addEventListener('resize', adjustItemsListHeight);

      const taxToggleInit = $('includeTaxToggle');
      if (taxToggleInit && !taxToggleInit.dataset.quotationTotalsBound) {
        taxToggleInit.dataset.quotationTotalsBound = 'true';
        taxToggleInit.addEventListener('change', () => {
          renderSummaryItems();
          markDirty();
        });
      }

      // Edit Mode Indicator
      document.addEventListener('click', (e) => {
        if (!isQuotationPageActive()) return;
        if (isQuotationInEditMode()) return;
        const el = e.target;
        if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
          if (el.disabled || el.readOnly) {
            showToast('You are in view-only mode. Click Edit to make changes.');
          }
        }
      }, true);

      const createBtn = $('createQuotationBtn');
      if (createBtn) createBtn.onclick = handleSaveQuotation;
      const editBtn = $('editQuotationBtn');
      if (editBtn) editBtn.onclick = () => {
        setQuotationMode('edit');
        showToast('You are now in edit mode.');
      };
      const historyBtn = document.getElementById('quotationHistoryBtn');
      if (historyBtn) {
        historyBtn.onclick = () => showEditHistory(getActiveQuotationId());
      }

      const uploadBtn = $('uploadQuotationFileBtn');
      if (uploadBtn) {
        uploadBtn.onclick = () => $('fileInput')?.click();
      }
      const fileInput = $('fileInput');
      if (fileInput) {
        fileInput.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          handleFileUpload(file);
          fileInput.value = '';
        });
      }

      const overlay = document.getElementById('quotationItemOverlay');
      const overlayBackdrop = document.getElementById('quotationItemOverlayBackdrop');
      const overlayClose = document.getElementById('quotationItemDetailsClose');
      if (overlayBackdrop) overlayBackdrop.onclick = hideQuotationItemDetails;
      if (overlayClose) overlayClose.onclick = hideQuotationItemDetails;
      if (overlay) {
        overlay.addEventListener('click', (event) => {
          if (event.target === overlay) hideQuotationItemDetails();
        });
      }
      bindItemDetailTabs();


      const customerNameInput = $('customerName');
      if (customerNameInput && !customerNameInput.dataset.boundClear) {
        customerNameInput.addEventListener('input', () => {
          selectedCustomerId = null;
          selectedCustomerEmail = null;
          initialCustomerId = null; // Force re-selection
          fetchCustomerSuggestions(customerNameInput.value);
        });
        // Enforce selection on blur
        customerNameInput.addEventListener('blur', () => {
          // Delay slightly to allow click event on suggestion to fire first
          setTimeout(() => {
            if (!selectedCustomerId && !initialCustomerId) {
              if (customerNameInput.value.trim() !== '') {
                customerNameInput.value = '';
                Swal.fire('Restricted', 'Please select a valid Customer from the list.', 'warning');
              }
            }
          }, 200);
        });
        customerNameInput.dataset.boundClear = 'true';
      }

      const pocSelect = $('customerContact');
      if (pocSelect && !pocSelect.dataset.boundRefresh) {
        pocSelect.addEventListener('focus', () => refreshPocDropdownFromCustomer());
        pocSelect.addEventListener('change', () => updatePocDisplayFields());
        pocSelect.dataset.boundRefresh = 'true';
      }

      const btnManualLink = $('btnManualLinkSo');
      const modalLink = document.getElementById('manualLinkSoModal');
      const closeLinkModal = document.getElementById('closeManualLinkSoModal');
      const soSearchInput = document.getElementById('soSearchInLinkModal');
      const soLinkSuggestions = document.getElementById('soLinkSuggestions');
      const confirmLinkSo = document.getElementById('confirmLinkSo');
      let selectedSoForLink = null;

      if (btnManualLink) {
        btnManualLink.onclick = async () => {
          if (!lastCreatedQuotationId) return;
          selectedSoForLink = null;
          if (confirmLinkSo) confirmLinkSo.disabled = true;
          if (soSearchInput) soSearchInput.value = '';
          if (modalLink) {
            modalLink.classList.remove('hidden');
            modalLink.classList.add('flex');
            modalLink.style.display = 'flex';
          }
          try {
            const res = await fetch('/api/sales-orders/all', { credentials: 'include' });
            const data = await res.json();
            const orders = (data.orders || []).filter(o => !o.quotation_id || o.quotation_id === lastCreatedQuotationId);
            renderSoLinkList(orders, soLinkSuggestions, (so) => {
              selectedSoForLink = so;
              if (confirmLinkSo) confirmLinkSo.disabled = false;
            });
          } catch (e) {
            if (soLinkSuggestions) soLinkSuggestions.innerHTML = '<div class="p-4 text-[#6B7280]">Failed to load sales orders.</div>';
          }
        };
      }
      if (closeLinkModal) closeLinkModal.onclick = () => {
        if (modalLink) { modalLink.classList.add('hidden'); modalLink.style.display = 'none'; }
      };
      if (soSearchInput && soLinkSuggestions) {
        soSearchInput.oninput = async () => {
          const q = soSearchInput.value.trim().toLowerCase();
          try {
            const res = await fetch('/api/sales-orders/all', { credentials: 'include' });
            const data = await res.json();
            let orders = (data.orders || []).filter(o => !o.quotation_id || o.quotation_id === lastCreatedQuotationId);
            if (q) orders = orders.filter(o =>
              (o.sales_order_number || '').toLowerCase().includes(q) ||
              (o.customer_name || '').toLowerCase().includes(q)
            );
            renderSoLinkList(orders, soLinkSuggestions, (so) => {
              selectedSoForLink = so;
              if (confirmLinkSo) confirmLinkSo.disabled = false;
            });
          } catch (e) { /* ignore */ }
        };
      }
      if (confirmLinkSo) {
        confirmLinkSo.onclick = async () => {
          if (!selectedSoForLink || !lastCreatedQuotationId) return;
          try {
            const res = await fetch(`/api/quotations/${lastCreatedQuotationId}/link-sales-order`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sales_order_id: selectedSoForLink.id }),
              credentials: 'include',
            });
            const data = await res.json();
            if (res.ok && data.quotation) {
              renderLinkedSalesOrderBanner({
                ...(data.quotation.salesOrder || { id: data.quotation.sales_order_id }),
                linked_jobs: data.quotation.linked_jobs || [],
                linked_purchase_orders: data.quotation.linked_purchase_orders || [],
              });
              if (modalLink) { modalLink.classList.add('hidden'); modalLink.style.display = 'none'; }
              showToast('Linked to Sales Order successfully.');
            } else throw new Error(data.message || 'Link failed');
          } catch (e) {
            Swal.fire('Error', e.message || 'Failed to link', 'error');
          }
        };
      }

      function renderSoLinkList(orders, container, onSelect) {
        if (!container) return;
        if (!orders.length) {
          container.innerHTML = '<div class="p-4 text-[#6B7280] text-center">No sales orders found.</div>';
          return;
        }
        container.innerHTML = orders.slice(0, 20).map(so => `
          <div class="so-link-item flex cursor-pointer items-center justify-between border-b border-[#F3F4F6] px-4 py-3 hover:bg-[#FFF7F7] transition" data-so-id="${so.id}">
            <div class="font-semibold text-[#1F192F]">${so.sales_order_number || 'SO-' + so.id}</div>
            <div class="text-[12px] text-[#8B86A3]">${so.customer_name || '-'}</div>
          </div>
        `).join('');
        container.querySelectorAll('.so-link-item').forEach(el => {
          el.onclick = () => {
            const id = parseInt(el.dataset.soId, 10);
            const so = orders.find(o => o.id === id);
            if (so) onSelect(so);
          };
        });
      }

      window.__quotationSuppressDirty = false;
      resetDirty();

      await initEditModeIfNeeded();

      const id = getQueryParam('id');
      if (!id) {
        setQuotationMode('edit');
        if (editBtn) editBtn.classList.add('hidden');
        if (createBtn) createBtn.textContent = 'Create Quotation';
        const headerInfo = document.getElementById('quoteHeaderInfo');
        if (headerInfo) headerInfo.classList.remove('hidden');
        if (document.getElementById('headerQuoteNo')) {
          const next = await fetchNextQuotationNumber();
          if (next) {
            draftQuotationNumber = next;
            document.getElementById('headerQuoteNo').textContent = next;
          } else {
            document.getElementById('headerQuoteNo').textContent = getDraftQuotationNumber();
          }
        }
        setupQuotationNumberEditable(true);
      } else {
        setupQuotationNumberEditable(false);
      }
    }

    initQuotationPage(true);
  }

  function initQuotationList() {
    const root = document.getElementById('quotationListRoot');
    if (!root) return;

    if (root.dataset.initialized === 'true') return; // Prevent double init
    root.dataset.initialized = 'true';

    const API_URL = '/api/quotations/all?v=' + Date.now();
    const ROWS_PER_PAGE = 8;

    const STATUS_FILTERS = [
      { key: 'all', label: 'All', color: '#FF3D68' },
      { key: 'open', label: 'Open', color: '#FF8B5F' },
      { key: 'draft', label: 'Draft', color: '#9F8BFF' },
      { key: 'sent', label: 'Sent', color: '#FFCF5C' },
      { key: 'approved', label: 'Approved', color: '#4CD4A9' },
      { key: 'completed', label: 'Completed', color: '#5C8DFF' },
    ];

    const STATUS_EQUIVALENTS = {
      all: ['all'],
      open: ['open', 'active', 'pending', 'review', 'negotiation'],
      draft: ['draft', 'saved', ''],
      sent: ['sent'],
      approved: ['approved', 'won', 'accepted'],
      completed: ['completed', 'closed', 'inactive'],
    };

    const STATUS_CLASS_MAP = {
      all: 'bg-[#FF3D68]',
      open: 'bg-[#FF8B5F]',
      draft: 'bg-[#9F8BFF]',
      sent: 'bg-[#FFCF5C]',
      approved: 'bg-[#4CD4A9]',
      completed: 'bg-[#5C8DFF]',
      active: 'bg-[#FF8B5F]',
      pending: 'bg-[#FFCF5C]',
      saved: 'bg-[#9F8BFF]',
      won: 'bg-[#4CD4A9]',
      accepted: 'bg-[#4CD4A9]',
      closed: 'bg-[#5C8DFF]',
      inactive: 'bg-[#A0AEC0]',
      lost: 'bg-[#A0AEC0]',
      declined: 'bg-[#A0AEC0]',
      '': 'bg-[#9F8BFF]'
    };

    let quotations = [];
    let filtered = [];
    let activeStatus = 'all';
    let currentPage = 1;
    let searchTerm = '';

    const statusGrid = document.getElementById('quotationStatusGrid');
    const searchInput = document.getElementById('quotationSearch');
    const sortSelect = document.getElementById('sortSelect');
    const tableBody = document.getElementById('quotationTableBody');
    const tableSummary = document.getElementById('tableSummary');
    const paginationEl = document.getElementById('pagination');
    const downloadCsvBtn = document.getElementById('downloadQuotationCsvBtn');

    function formatCurrency(value) {
      return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
      }).format(Number(value) || 0);
    }

    function formatDate(value) {
      if (!value) return '—';
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' });
    }

    function normalizeStatus(status) {
      return (status || '').toLowerCase().trim();
    }

    function formatStatusLabel(status) {
      const cleaned = (status || '').toString().trim();
      if (!cleaned) return 'Draft';
      return cleaned.replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
    }

    function matchesStatus(filterKey, status) {
      if (filterKey === 'all') return true;
      const normalized = normalizeStatus(status);
      const equivalents = STATUS_EQUIVALENTS[filterKey] || [filterKey];
      return equivalents.includes(normalized);
    }

    async function deleteQuotation(id) {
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
          const res = await fetch(`/api/quotations/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (res.ok) {
            Swal.fire('Deleted!', 'Quotation has been deleted.', 'success');
            fetchQuotations();
          } else {
            Swal.fire('Error!', data.message || 'Failed to delete.', 'error');
          }
        } catch (err) {
          Swal.fire('Error!', 'Server connection failed.', 'error');
        }
      }
    }

    function renderStatusFilters() {
      if (!statusGrid) return;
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
        const matches = key === 'all' ? quotations : quotations.filter(q => matchesStatus(key, q.status));
        const total = matches.reduce((sum, q) => sum + (Number(q.total_amount) || 0), 0);
        const countEl = document.querySelector(`[data-count="${key}"]`);
        const totalEl = document.querySelector(`[data-total="${key}"]`);
        if (countEl) countEl.textContent = matches.length;
        if (totalEl) totalEl.textContent = formatCurrency(total);
      });
    }

    function applyFilters() {
      const term = searchTerm.toLowerCase();
      filtered = quotations.filter(q => {
        const statusMatch = matchesStatus(activeStatus, q.status);
        const searchMatch = !searchTerm || [
          q.quotation_number,
          q.customer_name,
          q.customer?.customerName,
          q.sales_person,
          q.status,
          q._itemSearchText
        ].some(val => String(val || '').toLowerCase().includes(term));

        return statusMatch && searchMatch;
      });
      currentPage = 1;
      applySort();
    }

    function getOrderIdSortValue(q) {
      const num = q.quotation_number || `QT-${q.id}`;
      const match = String(num).match(/\d+/);
      return match ? parseInt(match[0], 10) : (q.id || 0);
    }

    function applySort() {
      const sorter = sortSelect ? sortSelect.value : 'order-id-desc';
      filtered.sort((a, b) => {
        if (sorter === 'order-id-desc') return getOrderIdSortValue(b) - getOrderIdSortValue(a);
        if (sorter === 'order-id-asc') return getOrderIdSortValue(a) - getOrderIdSortValue(b);
        if (sorter === 'newest') return new Date(b.createdAt || b.created_at) - new Date(a.createdAt || a.created_at);
        if (sorter === 'oldest') return new Date(a.createdAt || a.created_at) - new Date(b.createdAt || b.created_at);
        if (sorter === 'value-high') return (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0);
        if (sorter === 'value-low') return (Number(a.total_amount) || 0) - (Number(b.total_amount) || 0);
        return getOrderIdSortValue(b) - getOrderIdSortValue(a);
      });
      renderTable();
    }

    function renderTable() {
      if (!tableBody) return;
      if (!filtered.length) {
        tableBody.innerHTML = '<tr><td colspan="8" class="px-4 py-12 text-center text-[16px] text-[#8B86A3]">No quotations found.</td></tr>';
        if (tableSummary) tableSummary.textContent = 'Showing 0 of 0 entries';
        if (paginationEl) paginationEl.innerHTML = '';
        return;
      }

      const start = (currentPage - 1) * ROWS_PER_PAGE;
      const end = Math.min(start + ROWS_PER_PAGE, filtered.length);
      const pageItems = filtered.slice(start, end);

      tableBody.innerHTML = pageItems.map(q => {
        const st = normalizeStatus(q.status);
        const colorClass = STATUS_CLASS_MAP[st] || 'bg-[#9F8BFF]';
        const displayStatus = formatStatusLabel(q.status);
        const customerName = escapeHtml(q.customer_name || q.customer?.customerName || '—');
        const customerEmail = escapeHtml(q.customer?.email || q.customer_email || '');
        const quotationNumber = escapeHtml(q.quotation_number || `QT-${String(q.id).padStart(5, '0')}`);
        const editUrl = `/dashboard/index.html?view=create-quotation&id=${encodeURIComponent(q.id)}`;

        return `
          <tr class="border-b border-[#F1ECFB] hover:bg-[#F7F5FF]">
            <td class="px-4 py-4 font-bold">
              <a class="text-[#1F192F] hover:underline" href="${editUrl}" target="_blank" rel="noopener">${quotationNumber}</a>
            </td>
            <td class="px-4 py-4">
              <div class="flex flex-col gap-1">
                <strong>${customerName}</strong>
                ${customerEmail ? `<span class="text-[13px] text-[#8B86A3]">${customerEmail}</span>` : ''}
              </div>
            </td>
            <td class="px-4 py-4">
              <span class="inline-flex items-center gap-2 rounded-full border border-[#E2DEF9] bg-[rgba(92,141,255,0.12)] px-3 py-1 text-[13px] font-bold text-[#1F192F]"><span class="h-[10px] w-[10px] rounded-full ${colorClass} shadow-[0_0_0_4px_rgba(92,141,255,0.16)]"></span>${displayStatus}</span>
            </td>
            <td class="px-4 py-4">${q.sales_person || '—'}</td>
            <td class="px-4 py-4 font-bold">${formatCurrency(q.total_amount)}</td>
            <td class="px-4 py-4">${formatDate(q.createdAt || q.created_at)}</td>
            <td class="px-4 py-4">${formatDate(q.expiration_date)}</td>
            <td class="px-4 py-4">
              <div class="flex items-center gap-2">
                <button class="view-btn rounded-xl bg-gradient-to-b from-[#D71123] to-[#BF0B1B] px-4 py-2 text-[13px] font-bold text-white" data-id="${q.id}">View</button>
                <button class="delete-btn flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[#BF0B1B] bg-white" data-id="${q.id}">
                  <img src="https://cdn-icons-png.flaticon.com/512/3405/3405244.png" alt="Delete" class="h-[18px] w-[18px]" />
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      if (tableSummary) tableSummary.textContent = `Showing ${start + 1} to ${end} of ${filtered.length} entries`;
      renderPagination();
    }

    function renderPagination() {
      if (!paginationEl) return;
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

    async function fetchQuotations() {
      try {
        const response = await fetch(API_URL, { credentials: 'include' });
        const data = await response.json();
        quotations = Array.isArray(data.quotations) ? data.quotations : [];
        renderStatusFilters();
        updateStatusCounts();
        applyFilters();
      } catch (error) {
        console.error(error);
        if (tableBody) {
          tableBody.innerHTML = '<tr><td colspan="8" class="px-4 py-12 text-center text-[16px] text-[#8B86A3]">Error loading data.</td></tr>';
        }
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

    function parsePocFields(quotation) {
      const raw = quotation.customer_phone || '';
      const parts = String(raw).split(/\s*\|\s*/).map((p) => p.trim());
      const name = parts[0] || '';
      const phone = parts[1] || quotation.customer?.phoneNo || '';
      const email = parts[2] || quotation.customer_email || quotation.customer?.emailAddress || '';
      return { name, phone, email };
    }

    function deriveQuotationItemType(item) {
      const isSub =
        item.is_subcontracted === true ||
        item.is_subcontracted === 1 ||
        String(item.is_subcontracted || '').toLowerCase() === 'true';
      if (isSub) return 'Fully Subcontracted';
      const hasVendor = !!(item.vendor_id || item.vendor?.id);
      if (hasVendor) return 'Partially Subcontracted';
      return 'Standard';
    }

    function buildQuotationExportRows(quotationList) {
      const rows = [];
      quotationList.forEach((q) => {
        const poc = parsePocFields(q);
        const items = Array.isArray(q.items) && q.items.length ? q.items : [null];
        const quotationNumber = q.quotation_number || `QT-${q.id}`;
        const customerName = q.customer_name || q.customer?.customerName || '';
        const status = formatStatusLabel(q.status);
        const tier = q.customer_tier || '';
        const rfq = q.customer_po || '';
        const revenue = Number(q.total_amount || 0).toFixed(2);
        const quotedDate = formatCsvDate(q.quoted_date);
        const expirationDate = formatCsvDate(q.expiration_date);
        const lowPriorityDate = formatCsvDate(q.low_priority_date);
        const moderatePriorityDate = formatCsvDate(q.moderate_priority_date);
        const highPriorityDate = formatCsvDate(q.high_priority_date);
        const paymentTerms = q.payment_terms || '';
        const billingAddress = q.customer_address || q.customer?.billingAddress || q.customer?.address || '';

        items.forEach((item) => {
          const qty = item ? Number(item.quantity || 0) : '';
          const unitCost = item ? Number(item.price || 0).toFixed(2) : '';
          const lineTotal = item
            ? Number(item.total != null ? item.total : (Number(item.price || 0) * Number(item.quantity || 0))).toFixed(2)
            : '';
          rows.push([
            quotationNumber,
            customerName,
            status,
            tier,
            rfq,
            poc.name,
            poc.phone,
            poc.email,
            item ? (item.item_title || '') : '',
            item ? (item.item_subtitle || '') : '',
            item ? deriveQuotationItemType(item) : '',
            qty,
            unitCost,
            lineTotal,
            revenue,
            quotedDate,
            expirationDate,
            lowPriorityDate,
            moderatePriorityDate,
            highPriorityDate,
            paymentTerms,
            billingAddress,
          ]);
        });
      });
      return rows;
    }

    function downloadQuotationsCsv() {
      const exportRows = buildQuotationExportRows(filtered);
      const headers = [
        'Quotation Number',
        'Customer Name',
        'Status',
        'Customer Tier',
        'RFQ Number',
        'Point of Contact Name',
        'Point of Contact Phone',
        'Point of Contact Email',
        'Item',
        'Item Description',
        'Item Type',
        'Quantity',
        'Unit Cost',
        'Line Total',
        'Total Revenue',
        'Quoted Date',
        'Expiration Date',
        'Low Priority Date',
        'Moderate Priority Date',
        'High Priority Date',
        'Payment Terms',
        'Billing Address',
      ];

      const totalRevenue = filtered.reduce((sum, q) => sum + (Number(q.total_amount) || 0), 0);
      const summaryRow = [
        'SUMMARY',
        `Quotations Exported: ${filtered.length}`,
        `Rows Exported: ${exportRows.length}`,
        `Total Revenue: ${totalRevenue.toFixed(2)}`,
        '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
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
      link.download = `Quotations_Export_${stamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    }

    if (searchInput) searchInput.oninput = (e) => { searchTerm = e.target.value.trim(); applyFilters(); };
    if (sortSelect) sortSelect.onchange = applySort;
    if (downloadCsvBtn) downloadCsvBtn.addEventListener('click', downloadQuotationsCsv);

    const newQuotationBtn = document.getElementById('newQuotationBtn');
    if (newQuotationBtn) {
      newQuotationBtn.onclick = () => {
        sessionStorage.removeItem('editQuotationId');
        if (typeof loadView === 'function') loadView('pages/quotation/create.html');
        else window.location.href = '/dashboard/index.html?view=create-quotation';
      };
    }

    if (tableBody) {
      tableBody.onclick = (e) => {
        const viewBtn = e.target.closest('.view-btn');
        if (viewBtn) {
          const id = viewBtn.dataset.id;
          sessionStorage.setItem('editQuotationId', id);
          const editUrl = `/dashboard/index.html?view=create-quotation&id=${encodeURIComponent(id)}`;
          window.open(editUrl, '_blank', 'noopener');
          return;
        }
        const delBtn = e.target.closest('.delete-btn');
        if (delBtn) {
          const id = delBtn.dataset.id;
          deleteQuotation(id);
        }
      };
    }

    fetchQuotations();
  }

  async function boot() {
    // If we've already booted this session (e.g. script re-run), try to clean up or just proceed carefully

    const createRoot = document.getElementById('quotationCreateRoot');
    const viewRoot = document.getElementById('quotationListRoot');

    if (createRoot) {
      if (createRoot.dataset.componentsLoaded !== 'true') {
        await loadQuotationComponents(createRoot);
        createRoot.dataset.componentsLoaded = 'true';
      }
      initCreateQuotation();
    }
    if (viewRoot) {
      if (viewRoot.dataset.componentsLoaded !== 'true') {
        await loadQuotationComponents(viewRoot);
        viewRoot.dataset.componentsLoaded = 'true';
      }
      initQuotationList();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

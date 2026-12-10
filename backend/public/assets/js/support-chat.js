(function () {
  const AUTO_REPLY_TEXT = "The team will respond to you shortly.";
  const POLL_INTERVAL_MS = 15000;
  const API_BASE = "/api/support-chat/messages";
  const RESET_ENDPOINT = "/api/support-chat/reset";
  const SESSION_KEY = "supportChatThreadStarted";
  const LAST_READ_KEY = "supportChatLastReadId";
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  let pdfjsLib = null;

  let pollingTimer = null;
  let lastMessageId = 0;
  let lastReadId = Number(localStorage.getItem(LAST_READ_KEY) || 0);

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function ensureWidget() {
    if (document.getElementById("supportChatWidget")) return;
    const wrapper = document.createElement("div");
    wrapper.id = "supportChatWidget";
    wrapper.className = "support-chat-widget";
    wrapper.innerHTML = `
      <button class="support-chat-launcher" id="supportChatLauncher" aria-label="Support chat">
        <i class="fas fa-comment-dots"></i>
        <span class="support-chat-badge" id="supportChatBadge" style="display: none;"></span>
      </button>
      <div class="support-chat-panel" id="supportChatPanel" aria-hidden="true">
        <div class="support-chat-header">
          <div class="support-header-info">
            <div class="support-header-title">Ampracore Support</div>
            <div class="support-header-timings">Mon-Fri: 9:00 AM - 6:00 PM</div>
          </div>
          <div class="support-chat-actions">
            <button class="support-chat-minimize" id="supportChatMinimize" aria-label="Minimize chat">—</button>
            <button class="support-chat-close" id="supportChatClose" aria-label="Close chat">×</button>
          </div>
        </div>
        <div class="support-chat-messages" id="supportChatMessages"></div>
        <div id="supportChatFileStatusContainer"></div>
        <form class="support-chat-form" id="supportChatForm">
          <input class="support-chat-input" id="supportChatInput" type="text" placeholder="Type a message..." />
          <label class="support-chat-attach" title="Attach file">
            <input type="file" id="supportChatFile" />
            <i class="fas fa-paperclip"></i>
          </label>
          <button class="support-chat-send" type="submit">Send</button>
        </form>
      </div>
    `;
    document.body.appendChild(wrapper);
  }

  function renderMessages(messages) {
    const list = document.getElementById("supportChatMessages");
    if (!list) return;
    if (!messages.length) {
      list.innerHTML = `<div class="support-chat-empty">No messages yet.</div>`;
      return;
    }
    let firstUnreadFound = false;
    list.innerHTML = messages
      .map((msg, idx) => {
        const type = msg.senderType || "support";
        const body = escapeHtml(msg.body || "");
        // Highlight if it's new since the panel was opened or since last visit
        const isUnread = type !== "user" && (msg.id > (window.sessionReadId || 0));

        let separator = "";
        if (isUnread && !firstUnreadFound) {
          firstUnreadFound = true;
          separator = `<div class="support-chat-new-separator"><span>New Messages</span></div>`;
        }

        const isImage = msg.attachmentName?.toLowerCase().match(/\.(jpg|jpeg|png|gif|webp)$/);
        const isPdf = msg.attachmentName?.toLowerCase().match(/\.pdf$/);

        const attachmentHtml = msg.attachmentPath ? `
          <div class="support-chat-attachment ${isImage ? 'is-image' : ''} ${isPdf ? 'is-pdf' : ''}" data-path="${msg.attachmentPath}">
            <div class="attachment-preview">
              ${isImage ? `<img src="${msg.attachmentPath}" onclick="window.open('${msg.attachmentPath}', '_blank')" />` : ''}
              ${isPdf ? `<canvas class="pdf-preview" data-src="${msg.attachmentPath}" onclick="window.open('${msg.attachmentPath}', '_blank')"></canvas>` : ''}
              ${(!isImage && !isPdf) ? '<div class="attachment-icon">📄</div>' : ''}
            </div>
            <div class="attachment-info">
              <div class="attachment-name" title="${escapeHtml(msg.attachmentName)}">${escapeHtml(msg.attachmentName)}</div>
              <a href="${msg.attachmentPath}" target="_blank" class="attachment-download">Download</a>
            </div>
          </div>
        ` : "";

        if (type === "user") {
          return `${separator}<div class="support-chat-message user">${body}${attachmentHtml}</div>`;
        } else if (body.trim() === AUTO_REPLY_TEXT) {
          return `${separator}<div class="support-chat-message support auto-reply ${isUnread ? "unread" : ""}" style="align-self: flex-start; margin-bottom: 4px;">${body}</div>`;
        } else {
          return `
            ${separator}
            <div class="support-message-row ${isUnread ? "unread" : ""}">
              <div class="support-avatar" title="Ampracore Support" data-name="Ampracore Support">S</div>
              <div class="support-chat-message support">${body}${attachmentHtml} ${isUnread ? '<span class="unread-dot"></span>' : ''}</div>
            </div>
          `;
        }
      })
      .join("");

    // Trigger PDF rendering after a short delay to ensure DOM is ready
    setTimeout(renderPdfPreviews, 50);
    list.scrollTop = list.scrollHeight;
  }

  async function renderPdfPreviews() {
    const canvases = document.querySelectorAll('.pdf-preview[data-src]:not([data-rendered])');
    if (!canvases.length) return;

    console.log(`[SupportChat] rendering ${canvases.length} PDF previews...`);

    if (!pdfjsLib) {
      if (!window.pdfjsLib) {
        console.log("[SupportChat] loading pdf.js library...");
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = PDFJS_CDN;
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
      }
      pdfjsLib = window.pdfjsLib;
      pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
    }

    canvases.forEach(async (canvas) => {
      canvas.setAttribute('data-rendered', 'true');
      const url = canvas.getAttribute('data-src');
      console.log(`[SupportChat] loading PDF: ${url}`);
      try {
        const loadingTask = pdfjsLib.getDocument({
          url: url,
        });
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(1);

        // Use a fixed scale to get a decent resolution thumbnail
        const viewport = page.getViewport({ scale: 1.0 });
        const context = canvas.getContext('2d');

        // Set canvas internal dimensions
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport: viewport }).promise;
        console.log(`[SupportChat] PDF rendered: ${url}`);
      } catch (err) {
        console.error("[SupportChat] PDF preview error:", err, url);
        canvas.parentElement.innerHTML = '<div class="attachment-icon" style="font-size: 10px;">PDF</div>';
      }
    });
  }

  function updateBadge() {
    const badge = document.getElementById("supportChatBadge");
    if (!badge) return;

    if (lastMessageId > lastReadId) {
      console.log(`[SupportChat] BADGE SHOW: Msg=${lastMessageId} > Read=${lastReadId}`);
      badge.style.display = "block";
    } else {
      console.log(`[SupportChat] BADGE HIDE: Msg=${lastMessageId} <= Read=${lastReadId}`);
      badge.style.display = "none";
    }
  }

  async function fetchMessages() {
    try {
      const panel = document.getElementById("supportChatPanel");
      const isOpen = panel && panel.classList.contains("open");

      const query = `?viewing=${isOpen ? 1 : 0}`;
      const res = await fetch(API_BASE + query, {
        credentials: "include",
        headers: {
          "X-Support-New-Thread": sessionStorage.getItem(SESSION_KEY) ? "0" : "1",
        },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok) return;
      const messages = Array.isArray(data.messages) ? data.messages : [];
      const newest = messages[messages.length - 1];
      if (newest && newest.id) {
        lastMessageId = Math.max(lastMessageId, Number(newest.id));

        if (isOpen) {
          lastReadId = lastMessageId;
          localStorage.setItem(LAST_READ_KEY, lastReadId);
        }

        updateBadge();
      }
      renderMessages(messages);
      if (data.threadStarted) {
        sessionStorage.setItem(SESSION_KEY, "1");
      }
    } catch (err) {
      console.debug("Support chat fetch failed:", err);
    }
  }

  async function sendMessage(text, file) {
    try {
      const payload = new FormData();
      if (text) payload.append("message", text);
      if (file) payload.append("file", file); // Backend expects "file"

      const res = await fetch(API_BASE, {
        method: "POST",
        credentials: "include",
        headers: {
          "X-Support-New-Thread": sessionStorage.getItem(SESSION_KEY) ? "0" : "1",
        },
        body: payload,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok) return;
      const messages = Array.isArray(data.messages) ? data.messages : [];
      const newest = messages[messages.length - 1];
      if (newest && newest.id) {
        lastMessageId = Math.max(lastMessageId, Number(newest.id));
        lastReadId = lastMessageId;
        localStorage.setItem(LAST_READ_KEY, lastReadId);
        updateBadge();
      }
      renderMessages(messages);
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch (err) {
      console.debug("Support chat send failed:", err);
    }
  }

  async function resetChat() {
    try {
      await fetch(RESET_ENDPOINT, {
        method: "POST",
        credentials: "include",
      });
      sessionStorage.removeItem(SESSION_KEY);
      lastMessageId = 0;
      renderMessages([]);
    } catch (err) {
      console.debug("Support chat reset failed:", err);
    }
  }

  function startPolling() {
    if (pollingTimer) return;
    pollingTimer = setInterval(fetchMessages, POLL_INTERVAL_MS);
  }

  function stopPolling() {
    if (pollingTimer) {
      clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  function init() {
    ensureWidget();
    const launcher = document.getElementById("supportChatLauncher");
    const panel = document.getElementById("supportChatPanel");
    const closeBtn = document.getElementById("supportChatClose");
    const minimizeBtn = document.getElementById("supportChatMinimize");
    const form = document.getElementById("supportChatForm");
    const input = document.getElementById("supportChatInput");
    const fileInput = document.getElementById("supportChatFile");

    if (!launcher || !panel || !form || !input) return;

    fileInput?.addEventListener("change", () => {
      const file = fileInput.files[0];
      console.log("[SupportChat] File selected:", file?.name);
      if (file) {
        let container = document.getElementById("supportChatFileStatusContainer");
        if (!container) return;
        container.innerHTML = `<div class="support-chat-file-status"><span>📎 ${file.name}</span><button type="button" id="supportChatFileClear">×</button></div>`;
        document.getElementById("supportChatFileClear").onclick = (e) => {
          e.preventDefault();
          fileInput.value = "";
          container.innerHTML = "";
        };
      }
    });

    launcher.addEventListener("click", () => {
      panel.classList.toggle("open");
      const open = panel.classList.contains("open");
      panel.setAttribute("aria-hidden", open ? "false" : "true");
      if (open) {
        // Capture what was unread BEFORE opening to highlight them in the list
        sessionReadId = Number(localStorage.getItem(LAST_READ_KEY) || 0);

        // Now update lastReadId to reflect that we've seen current state
        lastReadId = lastMessageId;
        localStorage.setItem(LAST_READ_KEY, lastReadId);
        updateBadge();
        fetchMessages();
      }
    });

    minimizeBtn?.addEventListener("click", () => {
      panel.classList.remove("open");
      panel.setAttribute("aria-hidden", "true");
    });

    closeBtn?.addEventListener("click", async () => {
      await resetChat();
      panel.classList.remove("open");
      panel.setAttribute("aria-hidden", "true");
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      const file = fileInput?.files?.[0] || null;
      if (!text && !file) return;

      // Clear inputs immediately for better UX
      input.value = "";
      if (fileInput) fileInput.value = "";

      const statusContainer = document.getElementById("supportChatFileStatusContainer");
      if (statusContainer) statusContainer.innerHTML = "";

      sendMessage(text, file);
      setTimeout(fetchMessages, 500);
    });

    startPolling();
    updateBadge();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

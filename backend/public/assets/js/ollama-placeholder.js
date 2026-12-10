/**
 * AmpraCore Ollama AI assistant widget.
 * Calls /api/ai when AI_PROVIDER=ollama is enabled on the server.
 */
(function () {
  const STATUS_URL = "/api/ai/status";
  const CHAT_URL = "/api/ai/chat";
  const HISTORY_URL = "/api/ai/history";
  const SESSIONS_URL = "/api/ai/sessions";
  const SESSION_KEY = "ollama_active_session_id";

  const SECTION_MAP = {
    OVERDUE: { className: "ollama-section-overdue", title: "⚠ OVERDUE", cardClass: "ollama-job-overdue", pill: "overdue" },
    "DUE TODAY": { className: "ollama-section-today", title: "TODAY", cardClass: "ollama-job-today", pill: "today" },
    "DUE THIS WEEK": { className: "ollama-section-week", title: "THIS WEEK", cardClass: "ollama-job-week", pill: "days" },
    "DUE THIS MONTH": { className: "ollama-section-month", title: "THIS MONTH", cardClass: "ollama-job-month", pill: "days" },
  };

  let aiStatus = null;
  let chatHistory = [];
  let isSending = false;
  let historyLoaded = false;
  let activeSessionId = localStorage.getItem(SESSION_KEY) || null;
  let chatSessions = [];
  let historyPanelOpen = false;

  function getUserFirstName() {
    const full =
      aiStatus?.userName ||
      (typeof window !== "undefined" && window.currentUserFullName) ||
      "";
    const trimmed = String(full).trim();
    if (!trimmed) return "there";
    return trimmed.split(/\s+/)[0];
  }

  function getWelcomeMessage() {
    const first = escapeHtml(getUserFirstName());
    return (
      `Hello ${first}, how may I help you today?<br><br>` +
      "I can answer questions about jobs, sales orders, quotations, purchase orders, customers, and vendors in your MRP system."
    );
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function daysUntilDue(dueStr) {
    if (!dueStr || dueStr === "—") return null;
    const parts = dueStr.split("/");
    if (parts.length !== 2) return null;
    const today = new Date();
    const due = new Date(today.getFullYear(), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((due - t0) / 86400000);
  }

  const JOB_PAGE = "/dashboard/index.html?view=edit-job&id=";

  function getPageContextJobId() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("view") !== "edit-job") return null;
      const id = parseInt(params.get("id") || "", 10);
      return Number.isFinite(id) && id > 0 ? id : null;
    } catch (_err) {
      return null;
    }
  }

  function jobIdFromLabel(label) {
    const m = String(label || "").match(/Job\s+#(\d+)/i);
    return m ? parseInt(m[1], 10) : null;
  }

  function jobLinkHtml(jobId, text) {
    if (!jobId) return escapeHtml(text);
    return `<a href="${JOB_PAGE}${jobId}" target="_blank" rel="noopener noreferrer" class="ollama-job-link">${escapeHtml(text)}</a>`;
  }

  function parseJobLine(text) {
    const withCustomer = text.match(
      /^(Job\s+#?\S+)\s+—\s+(.+?)\s+—\s+Customer:\s+(.+?)\s+·\s+Due\s+(\S+)\s+—\s+(.+)$/i
    );
    if (withCustomer) {
      const label = withCustomer[1].trim();
      return {
        jobId: jobIdFromLabel(label),
        label,
        part: withCustomer[2].trim(),
        customer: withCustomer[3].trim(),
        due: withCustomer[4].trim(),
        status: withCustomer[5].trim(),
      };
    }

    const basic = text.match(/^(Job\s+#?\S+)\s+—\s+(.+?)\s+—\s+Due\s+(\S+)\s+—\s+(.+)$/i);
    if (basic) {
      const label = basic[1].trim();
      return {
        jobId: jobIdFromLabel(label),
        label,
        part: basic[2].trim(),
        customer: null,
        due: basic[3].trim(),
        status: basic[4].trim(),
      };
    }

    return null;
  }

  function linkifyJobMentions(html) {
    if (!html || html.includes("<a ")) return html;
    return html.replace(/Job\s+#(\d+)/gi, (match, id) => jobLinkHtml(parseInt(id, 10), match));
  }

  function formatLineWithLinks(line) {
    if (!line) return "";
    const mdRe = /\[([^\]]+)\]\(([^)]+)\)/g;
    if (!mdRe.test(line)) {
      return linkifyJobMentions(escapeHtml(line));
    }
    mdRe.lastIndex = 0;
    let html = "";
    let last = 0;
    let match;
    while ((match = mdRe.exec(line)) !== null) {
      html += linkifyJobMentions(escapeHtml(line.slice(last, match.index)));
      const url = match[2];
      const label = match[1];
      const isDownload = /csv|export|\/raw|download/i.test(`${url} ${label}`);
      const cls = isDownload ? "ollama-download-link" : "ollama-chat-link";
      html += `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="${cls}">${escapeHtml(label)}</a>`;
      last = match.index + match[0].length;
    }
    html += linkifyJobMentions(escapeHtml(line.slice(last)));
    return html;
  }

  function renderJobCard(job, sectionKey) {
    const section = SECTION_MAP[sectionKey] || {
      cardClass: "ollama-job-default",
      pill: "status",
    };

    const metaParts = [];
    if (job.customer) metaParts.push(`Customer: ${escapeHtml(job.customer)}`);
    metaParts.push(`Due ${escapeHtml(job.due)}`);

    let pillText = job.status;
    if (section.pill === "overdue") {
      pillText = "Overdue";
    } else if (section.pill === "today") {
      pillText = "Today";
    } else if (section.pill === "days") {
      const days = daysUntilDue(job.due);
      pillText = days != null ? `${days} day${days === 1 ? "" : "s"}` : job.status;
    }

    const labelHtml = jobLinkHtml(job.jobId, job.label);
    return `
      <div class="ollama-job-card ${section.cardClass}">
        <div class="ollama-job-main">${labelHtml} — ${escapeHtml(job.part)}</div>
        <div class="ollama-job-meta">${metaParts.join(" · ")}</div>
        <span class="ollama-job-pill">${escapeHtml(pillText)}</span>
      </div>`;
  }

  function renderInlineStats(text) {
    const lines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length || !/^JOB OVERVIEW:?$/i.test(lines[0])) return null;

    const stats = {};
    for (let i = 1; i < lines.length; i++) {
      const m = lines[i].match(/^(.+?):\s*(\d+)$/);
      if (m) stats[m[1].toLowerCase()] = m[2];
    }

    const cards = [
      { num: stats.total, label: "Total" },
      { num: stats["in progress"], label: "In Progress" },
      { num: stats.completed, label: "Completed" },
    ].filter((c) => c.num != null);

    if (!cards.length) return null;

    return `
      <div class="ollama-inline-stats">
        <p class="ollama-ai-section-title">Job Overview</p>
        <div class="ollama-inline-stats-grid">
          ${cards
            .map(
              (c) => `
            <div class="ollama-stat-card">
              <span class="ollama-stat-num">${escapeHtml(String(c.num))}</span>
              <span class="ollama-stat-label">${escapeHtml(c.label)}</span>
            </div>`
            )
            .join("")}
        </div>
      </div>`;
  }

  function renderJobDetailBlock(lines) {
    const jobLine = lines.find((l) => l.startsWith("•") && /Job\s+#\d+/i.test(l));
    const extra = lines.filter((l) => l.startsWith("•") && !/Job\s+#\d+/i.test(l));
    if (!jobLine) return null;

    const job = parseJobLine(jobLine.replace(/^•\s+/, "").trim());
    if (!job) return null;

    const metaParts = [];
    if (job.customer) metaParts.push(`Customer: ${escapeHtml(job.customer)}`);
    metaParts.push(`Due ${escapeHtml(job.due)}`);
    extra.forEach((line) => {
      metaParts.push(escapeHtml(line.replace(/^•\s+/, "").trim()));
    });

    const labelHtml = jobLinkHtml(job.jobId, job.label);
    return `
      <div class="ollama-ai-response">
        <div class="ollama-ai-section ollama-section-default">
          <p class="ollama-ai-section-title">Job Detail</p>
          <div class="ollama-job-card ollama-job-default">
            <div class="ollama-job-main">${labelHtml} — ${escapeHtml(job.part)}</div>
            <div class="ollama-job-meta">${metaParts.join(" · ")}</div>
            <span class="ollama-job-pill">${escapeHtml(job.status)}</span>
          </div>
        </div>
      </div>`;
  }

  function formatAIResponse(text) {
    const statsHtml = renderInlineStats(text);
    if (statsHtml) return statsHtml;

    const rawLines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
    if (rawLines[0] && /^JOB DETAIL:?$/i.test(rawLines[0])) {
      const detailHtml = renderJobDetailBlock(rawLines.slice(1));
      if (detailHtml) return detailHtml;
    }

    const lines = String(text || "").split("\n");
    let currentSection = null;
    let currentSectionKey = null;
    const sections = [];
    let plainLines = [];
    let listItems = [];
    let titleLine = null;

    const flushPlain = () => {
      if (plainLines.length) {
        sections.push({
          type: "plain",
          html: plainLines.map((l) => `<p>${formatLineWithLinks(l)}</p>`).join(""),
        });
        plainLines = [];
      }
    };

    const flushList = () => {
      if (listItems.length) {
        const section = currentSectionKey ? SECTION_MAP[currentSectionKey] : null;
        sections.push({
          type: "jobs",
          className: section?.className || "ollama-section-default",
          title: currentSection || null,
          sectionKey: currentSectionKey,
          jobs: listItems.slice(),
        });
        listItems = [];
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const sectionMatch = line.match(/^(OVERDUE|DUE TODAY|DUE THIS WEEK|DUE THIS MONTH):?$/i);
      if (sectionMatch) {
        flushPlain();
        flushList();
        currentSectionKey = sectionMatch[1].toUpperCase();
        if (currentSectionKey === "DUE TODAY") currentSectionKey = "DUE TODAY";
        if (currentSectionKey === "DUE THIS WEEK") currentSectionKey = "DUE THIS WEEK";
        if (currentSectionKey === "DUE THIS MONTH") currentSectionKey = "DUE THIS MONTH";
        currentSection = SECTION_MAP[currentSectionKey]?.title || line.replace(/:$/, "");
        continue;
      }

      const titleMatch = line.match(/^(.+):$/);
      if (titleMatch && !line.includes("—") && line.length < 56) {
        flushPlain();
        flushList();
        titleLine = titleMatch[1];
        currentSection = titleLine;
        currentSectionKey = null;
        continue;
      }

      const bulletMatch = line.match(/^[-•*]\s+(.*)$/);
      if (bulletMatch) {
        const job = parseJobLine(bulletMatch[1]);
        if (job) {
          flushPlain();
          listItems.push(job);
        } else {
          flushList();
          plainLines.push(bulletMatch[1]);
        }
        continue;
      }

      const job = parseJobLine(line);
      if (job) {
        flushPlain();
        listItems.push(job);
        continue;
      }

      flushList();
      plainLines.push(line);
    }

    flushList();
    flushPlain();

    const hasStructuredJobs = sections.some((s) => s.type === "jobs" && s.jobs.length);
    if (!hasStructuredJobs && sections.length === 0) {
      return `<p>${linkifyJobMentions(escapeHtml(text))}</p>`;
    }

    if (!hasStructuredJobs) {
      return (
        sections.map((s) => s.html || "").join("") ||
        `<p>${linkifyJobMentions(escapeHtml(text))}</p>`
      );
    }

    let html = '<div class="ollama-ai-response">';
    for (const section of sections) {
      if (section.type === "plain") {
        html += section.html;
        continue;
      }
      if (section.type === "jobs" && section.jobs.length) {
        html += `<div class="ollama-ai-section ${section.className || "ollama-section-default"}">`;
        if (section.title) {
          html += `<p class="ollama-ai-section-title">${escapeHtml(section.title)}</p>`;
        }
        for (const job of section.jobs) {
          html += renderJobCard(job, section.sectionKey);
        }
        html += "</div>";
      }
    }
    html += "</div>";
    return linkifyJobMentions(html);
  }

  function ensureWidget() {
    if (document.getElementById("ollamaWidget")) return;

    const wrapper = document.createElement("div");
    wrapper.id = "ollamaWidget";
    wrapper.className = "ollama-widget";
    wrapper.style.display = "none";

    wrapper.innerHTML = `
      <button class="ollama-launcher" id="ollamaLauncher" aria-label="AI assistant">
        <img src="/assets/ollama.png" alt="AI" class="ollama-launcher-icon" />
      </button>
      <div class="ollama-chat-panel" id="ollamaChatPanel" aria-hidden="true">
        <div class="ollama-chat-header">
          <div class="ollama-chat-header-top">
            <span class="ollama-chat-title">AI Assistant</span>
            <button class="ollama-chat-close" id="ollamaChatClose" aria-label="Close">×</button>
          </div>
          <div class="ollama-chat-toolbar">
            <button type="button" class="ollama-chat-session-btn ollama-chat-history-btn" id="ollamaHistoryBtn" title="Browse chat history">
              History
            </button>
            <button type="button" class="ollama-chat-session-btn ollama-chat-new-btn" id="ollamaNewChatBtn" title="Start a new chat">+ New</button>
          </div>
        </div>
        <div class="ollama-chat-body" id="ollamaChatBody">
          <div class="ollama-chat-history-panel" id="ollamaHistoryPanel" hidden>
            <p class="ollama-chat-history-label">Past conversations</p>
            <div class="ollama-chat-history-list" id="ollamaHistoryList"></div>
          </div>
          <div class="ollama-chat-messages" id="ollamaChatMessages"></div>
        </div>
        <form class="ollama-chat-form" id="ollamaChatForm">
          <input class="ollama-chat-input" id="ollamaChatInput" type="text" placeholder="Ask a question..." autocomplete="off" />
          <button class="ollama-chat-send" id="ollamaChatSend" type="submit">Send</button>
        </form>
      </div>
    `;

    document.body.appendChild(wrapper);
    bindEvents();
  }

  function bindEvents() {
    const launcher = document.getElementById("ollamaLauncher");
    const panel = document.getElementById("ollamaChatPanel");
    const form = document.getElementById("ollamaChatForm");
    const input = document.getElementById("ollamaChatInput");

    launcher?.addEventListener("click", () => {
      panel?.classList.add("open");
      panel?.setAttribute("aria-hidden", "false");
      input?.focus();
    });

    document.getElementById("ollamaChatClose")?.addEventListener("click", () => {
      toggleHistoryPanel(false);
      panel?.classList.remove("open");
      panel?.setAttribute("aria-hidden", "true");
    });

    document.addEventListener("click", (e) => {
      if (!panel?.classList.contains("open")) return;
      const widget = document.getElementById("ollamaWidget");
      if (widget && !widget.contains(e.target)) {
        panel.classList.remove("open");
        panel.setAttribute("aria-hidden", "true");
      }
    });

    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      sendMessage();
    });

    document.getElementById("ollamaNewChatBtn")?.addEventListener("click", () => {
      startNewChat();
    });

    document.getElementById("ollamaHistoryBtn")?.addEventListener("click", () => {
      toggleHistoryPanel(!historyPanelOpen);
    });

    document.getElementById("ollamaHistoryList")?.addEventListener("click", (e) => {
      const deleteBtn = e.target.closest("[data-delete-session]");
      if (deleteBtn) {
        e.preventDefault();
        e.stopPropagation();
        deleteChatSession(deleteBtn.getAttribute("data-delete-session"));
        return;
      }
      const row = e.target.closest("[data-session-id]");
      if (row) {
        switchToSession(row.getAttribute("data-session-id"));
        toggleHistoryPanel(false);
      }
    });
  }

  function formatRelativeTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const diffMs = Date.now() - date.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function toggleHistoryPanel(open) {
    historyPanelOpen = open;
    const historyPanel = document.getElementById("ollamaHistoryPanel");
    const body = document.getElementById("ollamaChatBody");
    const form = document.getElementById("ollamaChatForm");
    const historyBtn = document.getElementById("ollamaHistoryBtn");
    const chatPanel = document.getElementById("ollamaChatPanel");
    if (!historyPanel || !body) return;

    if (open) {
      historyPanel.hidden = false;
      body.classList.add("history-mode");
      form?.classList.add("ollama-chat-form-hidden");
      chatPanel?.classList.add("history-open");
      historyBtn?.classList.add("active");
      if (historyBtn) historyBtn.textContent = "← Back";
      loadSessions();
    } else {
      historyPanel.hidden = true;
      body.classList.remove("history-mode");
      form?.classList.remove("ollama-chat-form-hidden");
      chatPanel?.classList.remove("history-open");
      historyBtn?.classList.remove("active");
      if (historyBtn) historyBtn.textContent = "History";
    }
  }

  function renderHistoryList() {
    const list = document.getElementById("ollamaHistoryList");
    if (!list) return;

    if (!chatSessions.length) {
      list.innerHTML = `
        <div class="ollama-chat-history-empty">
          <p>No chats yet</p>
          <p class="ollama-chat-history-empty-hint">Start a new conversation with + New</p>
        </div>`;
      return;
    }

    list.innerHTML = chatSessions
      .map((s) => {
        const isActive = s.id === activeSessionId;
        const title = (s.title || "New chat").trim();
        const meta = [
          formatRelativeTime(s.updatedAt),
          s.messageCount ? `${s.messageCount} message${s.messageCount === 1 ? "" : "s"}` : "Empty",
        ]
          .filter(Boolean)
          .join(" · ");
        return `
          <div class="ollama-chat-history-item${isActive ? " active" : ""}" data-session-id="${escapeHtml(s.id)}" role="button" tabindex="0">
            <div class="ollama-chat-history-item-body">
              <div class="ollama-chat-history-item-title">${escapeHtml(title)}</div>
              <div class="ollama-chat-history-item-meta">${escapeHtml(meta)}</div>
            </div>
            <button type="button" class="ollama-chat-history-delete" data-delete-session="${escapeHtml(s.id)}" title="Delete chat" aria-label="Delete chat">×</button>
          </div>`;
      })
      .join("");
  }

  async function switchToSession(sessionId) {
    if (!sessionId || sessionId === activeSessionId) return;
    activeSessionId = sessionId;
    localStorage.setItem(SESSION_KEY, activeSessionId);
    historyLoaded = false;
    await loadChatHistory(true);
    renderHistoryList();
  }

  function renderMessages() {
    const list = document.getElementById("ollamaChatMessages");
    if (!list) return;

    if (!chatHistory.length) {
      if (aiStatus?.connected) {
        list.innerHTML = `
          <div class="ollama-message-row ollama-message-from-assistant">
            <span class="ollama-msg-label">AI</span>
            <div class="ollama-chat-message">${getWelcomeMessage()}</div>
          </div>`;
      } else if (aiStatus?.enabled) {
        list.innerHTML = `
          <div class="ollama-message-row ollama-message-from-assistant">
            <span class="ollama-msg-label">AI</span>
            <div class="ollama-chat-message ollama-chat-unavailable">AI assistant is unavailable. Please contact your administrator.</div>
          </div>`;
      }
      return;
    }

    list.innerHTML = chatHistory
      .map((msg) => {
        const isUser = msg.role === "user";
        if (isUser) {
          return `
            <div class="ollama-message-row ollama-message-from-user">
              <span class="ollama-msg-label ollama-msg-label-user">You</span>
              <div class="ollama-chat-message ollama-chat-message-user">${escapeHtml(msg.content)}</div>
            </div>`;
        }
        return `
          <div class="ollama-message-row ollama-message-from-assistant">
            <span class="ollama-msg-label">AI</span>
            <div class="ollama-chat-message">${formatAIResponse(msg.content)}</div>
          </div>`;
      })
      .join("");

    list.scrollTop = list.scrollHeight;
  }

  function setLoading(loading) {
    isSending = loading;
    const input = document.getElementById("ollamaChatInput");
    const sendBtn = document.getElementById("ollamaChatSend");
    if (input) input.disabled = loading || !aiStatus?.connected;
    if (sendBtn) {
      sendBtn.disabled = loading || !aiStatus?.connected;
      sendBtn.textContent = loading ? "..." : "Send";
    }

    const list = document.getElementById("ollamaChatMessages");
    const existing = document.getElementById("ollamaThinkingRow");
    if (loading) {
      if (!existing && list) {
        const row = document.createElement("div");
        row.id = "ollamaThinkingRow";
        row.className = "ollama-message-row ollama-message-from-assistant";
        row.innerHTML = `
          <span class="ollama-msg-label">AI</span>
          <div class="ollama-chat-message ollama-chat-thinking">Thinking...</div>`;
        list.appendChild(row);
        list.scrollTop = list.scrollHeight;
      }
    } else {
      existing?.remove();
    }
  }

  function applyHistoryRows(rows) {
    chatHistory = [];
    rows.forEach((turn) => {
      if (turn.message) chatHistory.push({ role: "user", content: turn.message });
      if (turn.response) chatHistory.push({ role: "assistant", content: turn.response });
    });
    renderMessages();
  }

  async function loadSessions() {
    try {
      const res = await fetch(SESSIONS_URL, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (!data.ok || !Array.isArray(data.sessions)) return;
      chatSessions = data.sessions;
      if (activeSessionId && !chatSessions.some((s) => s.id === activeSessionId)) {
        activeSessionId = chatSessions[0]?.id || null;
        if (activeSessionId) localStorage.setItem(SESSION_KEY, activeSessionId);
        else localStorage.removeItem(SESSION_KEY);
      }
      renderHistoryList();
    } catch (_err) {
      /* ignore */
    }
  }

  async function loadChatHistory(force = false) {
    if (historyLoaded && !force) return;
    try {
      const url = activeSessionId
        ? `${HISTORY_URL}?sessionId=${encodeURIComponent(activeSessionId)}`
        : HISTORY_URL;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (!data.ok || !Array.isArray(data.history)) return;
      if (data.sessionId) {
        activeSessionId = data.sessionId;
        localStorage.setItem(SESSION_KEY, activeSessionId);
      }
      applyHistoryRows(data.history);
      historyLoaded = true;
    } catch (_err) {
      /* ignore — empty history is fine */
    }
  }

  async function startNewChat() {
    try {
      const res = await fetch(SESSIONS_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New chat" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.session?.id) return;
      activeSessionId = data.session.id;
      localStorage.setItem(SESSION_KEY, activeSessionId);
      historyLoaded = true;
      chatHistory = [];
      toggleHistoryPanel(false);
      await loadSessions();
      renderMessages();
    } catch (_err) {
      /* ignore */
    }
  }

  async function deleteChatSession(sessionId) {
    if (!sessionId) return;
    const session = chatSessions.find((s) => s.id === sessionId);
    const label = session?.title || "this chat";
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;

    try {
      const res = await fetch(`${SESSIONS_URL}/${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) return;

      if (activeSessionId === sessionId) {
        activeSessionId = null;
        localStorage.removeItem(SESSION_KEY);
        chatHistory = [];
        historyLoaded = false;
      }

      await loadSessions();

      if (!activeSessionId && chatSessions[0]) {
        activeSessionId = chatSessions[0].id;
        localStorage.setItem(SESSION_KEY, activeSessionId);
        historyLoaded = false;
        await loadChatHistory(true);
      } else if (!chatSessions.length) {
        renderMessages();
      }

      renderHistoryList();
    } catch (_err) {
      /* ignore */
    }
  }

  async function sendMessage() {
    if (isSending || !aiStatus?.connected) return;
    const input = document.getElementById("ollamaChatInput");
    const message = input?.value?.trim();
    if (!message) return;

    chatHistory.push({ role: "user", content: message });
    if (input) input.value = "";
    renderMessages();
    setLoading(true);

    try {
      const res = await fetch(CHAT_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          pageJobId: getPageContextJobId(),
          sessionId: activeSessionId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.reply) {
        const errText = data.message || "AI service unavailable. Try again later.";
        chatHistory.push({ role: "assistant", content: errText });
      } else {
        if (data.sessionId) {
          activeSessionId = data.sessionId;
          localStorage.setItem(SESSION_KEY, activeSessionId);
        }
        chatHistory.push({ role: "assistant", content: data.reply });
        loadSessions();
      }
    } catch (_err) {
      chatHistory.push({
        role: "assistant",
        content: "Could not reach the AI service. Please try again.",
      });
    } finally {
      setLoading(false);
      renderMessages();
    }
  }

  async function bootstrap() {
    ensureWidget();
    const widget = document.getElementById("ollamaWidget");
    const input = document.getElementById("ollamaChatInput");
    const sendBtn = document.getElementById("ollamaChatSend");

    try {
      const res = await fetch(STATUS_URL, { credentials: "include" });
      if (res.status === 404) {
        return;
      }
      const data = await res.json().catch(() => ({}));
      aiStatus = {
        enabled: Boolean(data.enabled),
        connected: Boolean(data.connected),
        model: data.model || "phi3",
        userName: data.userName || null,
      };
    } catch (_err) {
      return;
    }

    if (!aiStatus?.enabled) {
      return;
    }

    if (widget) widget.style.display = "";
    if (input) input.disabled = !aiStatus.connected;
    if (sendBtn) sendBtn.disabled = !aiStatus.connected;

    await loadSessions();
    await loadChatHistory();
    renderMessages();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})();

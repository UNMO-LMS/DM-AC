(function () {
  function init(container, options = {}) {
    if (!container) return null;
    if (container.dataset.internalNotesInit === 'true') {
      return container.__internalNotesApi || null;
    }
    const section = container.querySelector('[data-section="internal-notes"]');
    const toggle = container.querySelector('[data-toggle="internal-notes"]');
    const sendBtn = container.querySelector('#sendNoteBtn');
    const attachBtn = container.querySelector('#attachNoteBtn');
    const mentionDropdown = container.querySelector('#mentionDropdown');
    const input = container.querySelector('#newNoteInput');
    const fileInput = container.querySelector('#noteAttachmentInput');
    const preview = container.querySelector('#noteAttachmentPreview');
    const previewName = container.querySelector('#noteAttachmentName');
    const removeBtn = container.querySelector('#removeNoteAttachment');
    const notesContainer = container.querySelector('.chat-notes');
    const scrollBtn = container.querySelector('#scrollBottomBtn');

    // Reply Context Elements
    const replyContext = container.querySelector('#replyContext');
    const replyAuthorEl = container.querySelector('#replyAuthor');
    const replyTextEl = container.querySelector('#replyText');
    const cancelReplyBtn = container.querySelector('#cancelReplyBtn');

    container.dataset.internalNotesInit = 'true';

    if (toggle && section) {
      toggle.addEventListener('click', () => {
        section.classList.toggle('hidden');
      });
    }

    const state = {
      attachmentPath: null,
      attachmentName: null,
      mentionUsers: [],
      selectedMentions: [],
      latestNoteMs: 0,
      replyingTo: null
    };

    const contextKey = options.contextKey || container.dataset.contextKey || '';
    const userKey = window.currentUserId || window.user?.id || 'anon';
    const storageKey = contextKey ? `internalNotes:lastSeen:${contextKey}:${userKey}` : '';

    const getLastSeenMs = () => {
      if (!storageKey) return 0;
      const raw = localStorage.getItem(storageKey);
      return raw ? Number(raw) || 0 : 0;
    };

    const setLastSeenMs = (ms) => {
      if (!storageKey || !ms) return;
      localStorage.setItem(storageKey, String(ms));
    };

    const getAvatarUrl = (name, profileImage) => {
      if (profileImage) return profileImage.startsWith('http') ? profileImage : `/uploads/${profileImage}`;
      const safeName = (name || 'User').trim();
      const parts = safeName.split(/\s+/).filter(Boolean);
      const initials = parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`
        : safeName.slice(0, 2);
      const seed = initials.toUpperCase();
      return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(seed)}`;
    };

    const escapeHtml = (value) =>
      String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const formatMessage = (value) => {
      const escaped = escapeHtml(value);
      return escaped.replace(/@admin\b/gi, (match) => `<span class="font-semibold text-[#7C3AED]">${match}</span>`);
    };

    const REPLY_PREFIX = '[[reply:';
    const REPLY_SUFFIX = ']]';

    const buildReplyTag = (reply) => {
      if (!reply || !reply.author) return '';
      const payload = {
        author: String(reply.author || ''),
        text: String(reply.text || '')
      };
      return `${REPLY_PREFIX}${encodeURIComponent(JSON.stringify(payload))}${REPLY_SUFFIX}`;
    };

    const applyReplyToMessage = (message, reply) => {
      const text = String(message || '').trim();
      if (!reply || !reply.author) return text;
      const tag = buildReplyTag(reply);
      return `${tag}\n${text}`.trim();
    };

    const parseReplyFromComment = (comment) => {
      const raw = String(comment || '');
      if (raw.startsWith(REPLY_PREFIX)) {
        const endIdx = raw.indexOf(REPLY_SUFFIX);
        if (endIdx > REPLY_PREFIX.length) {
          const encoded = raw.slice(REPLY_PREFIX.length, endIdx);
          try {
            const parsed = JSON.parse(decodeURIComponent(encoded));
            let message = raw.slice(endIdx + REPLY_SUFFIX.length);
            message = message.replace(/^\n+/, '');
            return { reply: parsed, message };
          } catch (err) {
            // Fall through to legacy handling
          }
        }
      }

      const legacyMatch = raw.match(/^> \*\*(.+?)\*\*:\s*([\s\S]*?)(?:\n{2,}|\n$|$)/);
      if (legacyMatch) {
        const author = legacyMatch[1].trim();
        const text = legacyMatch[2].trim();
        let message = raw.slice(legacyMatch[0].length);
        message = message.replace(/^\n+/, '');
        return { reply: { author, text }, message };
      }

      return { reply: null, message: raw };
    };

    const renderReplyHtml = (reply, isSelf) => {
      if (!reply || !reply.author) return '';
      const author = escapeHtml(reply.author);
      const text = escapeHtml(reply.text || '');
      const bgColor = isSelf ? '#EEE7FF' : '#F3F4F6';
      const borderColor = isSelf ? '#D7C8FF' : '#E5E7EB';
      return `
        <div class="note-reply-preview mb-2 rounded-[8px] border border-l-[4px] border-l-[#BF0B1B] px-3 py-2 text-left" style="background:${bgColor}; border-color:${borderColor};">
          <div class="text-[12px] font-bold text-[#BF0B1B]">${author}</div>
          <div class="text-[12px] text-[#6B7280]" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${text}</div>
        </div>
      `;
    };

    const reactionIcons = {
      heart: '❤️',
      laugh: '😂',
      party: '🎉',
      wow: '😮',
      sad: '😢',
      smile: '👍'
    };

    const getReactionIcon = (key) => reactionIcons[key] || reactionIcons.smile;

    const normalizeReactions = (items) => {
      if (!Array.isArray(items)) return [];
      return items
        .map((r) => ({
          emoji: String(r?.emoji || ''),
          count: Number(r?.count || r?.count === 0 ? r?.count : 0)
        }))
        .filter((r) => r.emoji && r.count > 0);
    };

    const renderReactionSummary = (summaryEl, reactions) => {
      if (!summaryEl) return;
      summaryEl.innerHTML = '';
      const list = normalizeReactions(reactions);
      if (!list.length) {
        summaryEl.classList.add('hidden');
        return;
      }
      list.forEach((r) => {
        const pill = document.createElement('span');
        pill.setAttribute('data-emoji', r.emoji);
        pill.className = 'note-reaction-pill inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2 py-[2px] text-[12px] text-[#1F192F]';
        pill.innerHTML = `<span class="text-[14px]">${getReactionIcon(r.emoji)}</span><span class="note-reaction-count">${r.count}</span>`;
        summaryEl.appendChild(pill);
      });
      summaryEl.classList.remove('hidden');
    };

    const positionReactionPicker = (picker, noteItem) => {
      if (!picker || !noteItem || !notesContainer) return;

      // Reset any previous inline styles
      picker.style.top = '';
      picker.style.bottom = '';
      picker.style.marginTop = '';
      picker.style.marginBottom = '';
      picker.style.left = '';
      picker.style.right = '';

      // Get bounding rectangles
      const noteRect = noteItem.getBoundingClientRect();
      const containerRect = notesContainer.getBoundingClientRect();

      // Approximate picker height (actual height with padding)
      const pickerHeight = 70;

      // Calculate available space
      const spaceAbove = noteRect.top - containerRect.top;
      const spaceBelow = containerRect.bottom - noteRect.bottom;

      // Detect if message is left or right aligned
      const isRightAligned = noteItem.classList.contains('justify-end');

      // Set horizontal position based on alignment
      if (isRightAligned) {
        picker.style.right = '0';
        picker.style.left = 'auto';
      } else {
        picker.style.left = '0';
        picker.style.right = 'auto';
      }

      // Position below if not enough space above
      if (spaceAbove < pickerHeight) {
        // Position below the message
        picker.style.top = '100%';
        picker.style.bottom = 'auto';
        picker.style.marginTop = '8px';
      } else {
        // Default: position above the message
        picker.style.top = 'auto';
        picker.style.bottom = '100%';
        picker.style.marginBottom = '8px';
      }
    };

    const ensureUsersLoaded = async () => {
      if (state.mentionUsers.length) return state.mentionUsers;
      try {
        const res = await fetch('/api/auth/all', { credentials: 'include' });
        const data = await res.json();
        if (res.ok && data.ok && Array.isArray(data.users)) {
          state.mentionUsers = data.users;
          // Update ReadReceiptsModule with actual user count if initialized
          if (window.ReadReceiptsModule && state.mentionUsers.length > 0) {
            window.ReadReceiptsModule.setTotalUsers(state.mentionUsers.length);
          }
        }
      } catch (err) {
        console.error('Failed to load users for mentions:', err);
      }
      return state.mentionUsers;
    };

    const filterUsers = (query) => {
      const q = String(query || '').toLowerCase();
      const list = state.mentionUsers || [];
      if (!q) return list.slice(0, 8);
      return list.filter((u) => String(u.fullName || '').toLowerCase().includes(q)).slice(0, 8);
    };

    const closeMentionDropdown = () => {
      if (!mentionDropdown) return;
      mentionDropdown.classList.add('hidden');
      mentionDropdown.innerHTML = '';
      mentionDropdown.style.padding = '0'; // Reset padding
    };

    const renderMentionDropdown = (users, anchorIndex, cursorIndex) => {
      if (!mentionDropdown) return;
      mentionDropdown.style.padding = '4px';
      if (!users.length) {
        mentionDropdown.innerHTML = '<div class="px-3 py-2 text-[12px] text-[#9CA3AF]">No users found</div>';
      } else {
        mentionDropdown.innerHTML = users
          .map((u) => {
            const avatarUrl = getAvatarUrl(u.fullName, u.profileImage);
            const isAdmin = String(u.fullName || '').trim().toLowerCase() === 'admin';
            // Inline styles to enforce size regardless of Tailwind JIT state
            return `
              <button type="button" class="mention-item group flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left transition hover:bg-[#F3F4F6]" 
                      style="display:flex; align-items:center; gap:8px; width:100%; padding:6px 8px; border-radius:6px;"
                      data-user-id="${u.id}" data-user-name="${u.fullName}" data-anchor="${anchorIndex}" data-cursor="${cursorIndex}">
                <img src="${avatarUrl}" class="rounded-full object-cover border border-[#E5E7EB]" 
                     style="width:24px; height:24px; min-width:24px; min-height:24px; border-radius:50%; object-fit:cover;" />
                <span class="truncate font-medium ${isAdmin ? 'text-[#7C3AED]' : 'text-[#1F192F]'} text-[13px]">${u.fullName}</span>
              </button>
            `;
          })
          .join('');
      }
      mentionDropdown.classList.remove('hidden');
    };

    const openMentionDropdown = async (query, anchorIndex, cursorIndex) => {
      await ensureUsersLoaded();
      const filtered = filterUsers(query);
      renderMentionDropdown(filtered, anchorIndex, cursorIndex);
    };

    const updateMentionsFromText = async () => {
      if (!input) return;
      const value = input.value || '';
      const cursor = input.selectionStart ?? value.length;
      const upto = value.slice(0, cursor);
      const atIndex = upto.lastIndexOf('@');
      if (atIndex === -1) {
        closeMentionDropdown();
        return;
      }
      if (atIndex > 0 && !/\s/.test(upto[atIndex - 1])) {
        closeMentionDropdown();
        return;
      }
      const query = upto.slice(atIndex + 1);
      if (query.includes(' ') || query.includes('\n')) {
        closeMentionDropdown();
        return;
      }
      openMentionDropdown(query, atIndex, cursor);
    };

    const addSelectedMention = (user) => {
      if (!user || !user.id) return;
      const exists = state.selectedMentions.some((m) => m.id === user.id);
      if (!exists) state.selectedMentions.push({ id: user.id, fullName: user.fullName });
    };

    const replaceMentionText = (fullName, anchorIndex, cursorIndex) => {
      if (!input) return;
      const value = input.value || '';
      const before = value.slice(0, anchorIndex);
      const after = value.slice(cursorIndex);
      const insertion = `@${fullName} `;
      input.value = `${before}${insertion}${after}`;
      const newCursor = (before + insertion).length;
      input.focus();
      input.setSelectionRange(newCursor, newCursor);
      closeMentionDropdown();
    };

    const collectMentionIds = (text) => {
      if (!text) return [];
      const ids = state.selectedMentions
        .filter((m) => text.includes(`@${m.fullName}`))
        .map((m) => m.id);
      return Array.from(new Set(ids));
    };

    const showPreview = (name) => {
      const preview = container.querySelector('#noteAttachmentPreview');
      const previewName = container.querySelector('#noteAttachmentName');
      if (!preview || !previewName) return;
      previewName.textContent = name || 'Attachment';
      preview.classList.remove('hidden');
      preview.classList.add('flex');
    };

    const hidePreview = () => {
      const preview = container.querySelector('#noteAttachmentPreview');
      const previewName = container.querySelector('#noteAttachmentName');
      if (!preview || !previewName) return;
      previewName.textContent = '';
      preview.classList.add('hidden');
      preview.classList.remove('flex');
    };

    const closeReplyContext = () => {
      state.replyingTo = null;
      if (replyContext) replyContext.classList.add('hidden');
      if (replyAuthorEl) replyAuthorEl.textContent = '';
      if (replyTextEl) replyTextEl.textContent = '';
    };

    const openReplyContext = (author, text) => {
      state.replyingTo = { author, text };
      if (replyAuthorEl) replyAuthorEl.textContent = author;
      if (replyTextEl) replyTextEl.textContent = text;
      if (replyContext) replyContext.classList.remove('hidden');
      if (input) input.focus();
    };

    const clearAttachment = () => {
      state.attachmentPath = null;
      state.attachmentName = null;
      const fileInput = container.querySelector('#noteAttachmentInput');
      if (fileInput) fileInput.value = '';
      hidePreview();
    };

    if (cancelReplyBtn) {
      cancelReplyBtn.addEventListener('click', () => {
        closeReplyContext();
      });
    }

    if (attachBtn && fileInput) {
      attachBtn.addEventListener('click', () => {
        container.dispatchEvent(new CustomEvent('internal-notes:attach-request'));
      });
    }

    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        container.dispatchEvent(new CustomEvent('internal-notes:file-selected', { detail: { file } }));
      });
    }

    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        clearAttachment();
        container.dispatchEvent(new CustomEvent('internal-notes:attachment-removed'));
      });
    }

    if (input) {
      input.addEventListener('input', () => {
        updateMentionsFromText();
      });
      input.addEventListener('click', () => {
        updateMentionsFromText();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (sendBtn) sendBtn.click();
        }
        if (e.key === 'Escape') {
          if (!mentionDropdown.classList.contains('hidden')) {
            closeMentionDropdown();
          } else {
            closeReplyContext();
          }
        }
      });
    }

    if (mentionDropdown) {
      mentionDropdown.addEventListener('click', (e) => {
        const target = e.target.closest('.mention-item');
        if (!target) return;
        const userId = Number(target.getAttribute('data-user-id'));
        const userName = target.getAttribute('data-user-name') || '';
        const anchorIndex = Number(target.getAttribute('data-anchor'));
        const cursorIndex = Number(target.getAttribute('data-cursor'));
        const user = state.mentionUsers.find((u) => u.id === userId) || { id: userId, fullName: userName };
        addSelectedMention(user);
        replaceMentionText(userName, anchorIndex, cursorIndex);
      });
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#mentionDropdown') && !e.target.closest('#newNoteInput')) {
        closeMentionDropdown();
      }
    });

    const INTERNAL_NOTE_MAX_WORDS = 1000;
    const countNoteWords = (text) => {
      const plain = String(text || '').trim();
      if (!plain) return 0;
      return plain.split(/\s+/).filter(Boolean).length;
    };

    if (sendBtn) {
      sendBtn.addEventListener('click', () => {
        console.log('[Debug] Send note clicked');
        const rawText = (input && input.value ? input.value.trim() : '') || '';
        const wordCount = countNoteWords(rawText);
        if (wordCount > INTERNAL_NOTE_MAX_WORDS) {
          const msg = `Internal notes are limited to ${INTERNAL_NOTE_MAX_WORDS} words per message (this message has ${wordCount}).`;
          if (typeof Swal !== 'undefined') {
            Swal.fire('Message too long', msg, 'warning');
          } else {
            alert(msg);
          }
          return;
        }
        let replyMeta = null;

        // Handle Reply Context
        if (state.replyingTo) {
          replyMeta = { author: state.replyingTo.author, text: state.replyingTo.text };
          closeReplyContext();
        }

        const text = applyReplyToMessage(rawText, replyMeta);

        if (!rawText && !state.attachmentPath) return;

        console.log('[Debug] Dispatching send event', { text });
        const mentionIds = collectMentionIds(rawText);
        container.dispatchEvent(new CustomEvent('internal-notes:send', { detail: { text, attachmentPath: state.attachmentPath, mentions: mentionIds } }));
        if (input) input.value = '';
        state.selectedMentions = [];
        clearAttachment();
        setLastSeenMs(Date.now());
      });
    }

    if (notesContainer) {
      const updateLastSeenIfBottom = () => {
        if (!state.latestNoteMs) return;
        const nearBottom = notesContainer.scrollTop + notesContainer.clientHeight >= notesContainer.scrollHeight - 20;
        if (nearBottom) {
          setLastSeenMs(state.latestNoteMs);
          const divider = notesContainer.querySelector('.note-unread-divider');
          if (divider) divider.remove();
        }
      };

      notesContainer.addEventListener('scroll', updateLastSeenIfBottom);

      if (scrollBtn) {
        notesContainer.addEventListener('scroll', () => {
          const dist = notesContainer.scrollHeight - notesContainer.scrollTop - notesContainer.clientHeight;
          scrollBtn.style.display = (dist > 100) ? 'flex' : 'none';
        });
        scrollBtn.addEventListener('click', () => {
          notesContainer.scrollTo({ top: notesContainer.scrollHeight, behavior: 'smooth' });
        });
      }

      notesContainer.addEventListener('click', (e) => {
        const actionBtn = e.target.closest('.note-action-btn');
        if (!actionBtn) return;
        const action = actionBtn.getAttribute('data-action');
        const noteItem = actionBtn.closest('.note-item');
        if (!noteItem) return;

        if (action === 'like') return;

        if (action === 'reaction') {
          const picker = noteItem.querySelector('.note-reaction-picker');
          if (picker) {
            const isHidden = picker.classList.contains('hidden');
            picker.classList.toggle('hidden');
            // Position the picker dynamically when showing it
            if (isHidden) {
              positionReactionPicker(picker, noteItem);
            }
          }
          return;
        }

        if (action === 'reply') {
          const author = noteItem.getAttribute('data-author') || 'Unknown';
          const bubble = noteItem.querySelector('.note-bubble');
          const messageText = noteItem.getAttribute('data-message') || (bubble ? bubble.textContent : '');

          openReplyContext(author, messageText);
          // Removed original logic that inserted @Name into input
        }
      });

      notesContainer.addEventListener('click', async (e) => {
        const emojiBtn = e.target.closest('.note-reaction-option');
        if (!emojiBtn) return;
        const noteItem = emojiBtn.closest('.note-item');
        if (!noteItem) return;
        const emoji = emojiBtn.getAttribute('data-emoji');
        if (!emoji) return;

        const reactedEmoji = noteItem.getAttribute('data-reacted-emoji') || '';
        if (reactedEmoji && reactedEmoji === emoji) {
          const picker = noteItem.querySelector('.note-reaction-picker');
          if (picker) picker.classList.add('hidden');
          return;
        }

        const summary = noteItem.querySelector('.note-reactions');
        if (!summary) return;

        const picker = noteItem.querySelector('.note-reaction-picker');

        const noteId = noteItem.getAttribute('data-comment-id');
        if (options.reactionAddUrl && options.reactionNoteType && noteId) {
          try {
            const res = await fetch(options.reactionAddUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                note_id: Number(noteId),
                note_type: options.reactionNoteType,
                emoji
              })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.ok) {
              renderReactionSummary(summary, data.reactions || []);
              if (Array.isArray(data.myReactions)) {
                const selected = data.myReactions[0] || '';
                if (selected) noteItem.setAttribute('data-reacted-emoji', selected);
                else noteItem.removeAttribute('data-reacted-emoji');
              }
            }
          } catch (err) {
            console.error('Failed to save reaction:', err);
          }
        } else {
          // Handle offline reaction (e.g. for unsaved quotations)
          const previousEmoji = noteItem.getAttribute('data-reacted-emoji');
          
          if (previousEmoji && previousEmoji !== emoji) {
            // Decrement previous emoji count
            const prevPill = summary.querySelector(`[data-emoji="${previousEmoji}"]`);
            if (prevPill) {
              const countEl = prevPill.querySelector('.note-reaction-count');
              const count = Number(countEl?.textContent || '1') - 1;
              if (count <= 0) {
                prevPill.remove();
              } else if (countEl) {
                countEl.textContent = String(count);
              }
            }
          }

          if (previousEmoji !== emoji) {
            let pill = summary.querySelector(`[data-emoji="${emoji}"]`);
            if (!pill) {
              pill = document.createElement('span');
              pill.setAttribute('data-emoji', emoji);
              pill.className = 'note-reaction-pill inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2 py-[2px] text-[12px] text-[#1F192F]';
              pill.innerHTML = `<span class="text-[14px]">${getReactionIcon(emoji)}</span><span class="note-reaction-count">1</span>`;
              summary.appendChild(pill);
            } else {
              const countEl = pill.querySelector('.note-reaction-count');
              const count = Number(countEl?.textContent || '0') + 1;
              if (countEl) countEl.textContent = String(count);
            }
            noteItem.setAttribute('data-reacted-emoji', emoji);
            summary.classList.remove('hidden');

            // Notify parent about the reaction (important for Issue 3)
            container.dispatchEvent(new CustomEvent('internal-notes:reaction', { 
              detail: { 
                noteAuthor: noteItem.getAttribute('data-author'),
                noteMessage: noteItem.getAttribute('data-comment-raw') || noteItem.getAttribute('data-message'),
                emoji: emoji,
                previousEmoji: previousEmoji
              } 
            }));
          }
        }

        if (picker) picker.classList.add('hidden');
        updateLastSeenIfBottom();
      });
    }

    const api = {
      setAttachment(path, name) {
        state.attachmentPath = path;
        state.attachmentName = name || null;
        showPreview(name);
      },
      clearAttachment,
      renderNotes(notes, helpers) {
        if (!notesContainer) return;
        notesContainer.innerHTML = '';
        const lastSeenMs = getLastSeenMs();
        let unreadInserted = false;
        let latestMs = 0;

        // Count unread messages
        const unreadCount = lastSeenMs ? notes.filter(note => {
          const noteTimeMs = new Date(note.createdAt || note.created_at || Date.now()).getTime();
          return noteTimeMs > lastSeenMs;
        }).length : 0;

        notes.forEach((note) => {
          const noteTimeMs = new Date(note.createdAt || note.created_at || note.createdAt || Date.now()).getTime();
          if (noteTimeMs > latestMs) latestMs = noteTimeMs;
          if (lastSeenMs && !unreadInserted && noteTimeMs > lastSeenMs) {
            const divider = document.createElement('div');
            divider.className = 'note-unread-divider flex items-center gap-3 text-[12px] text-[#9CA3AF] my-2';
            const unreadText = unreadCount === 1 ? '1 unread message' : `${unreadCount} unread messages`;
            divider.innerHTML = `<span class="h-[1px] flex-1 bg-[#E5E7EB]"></span><span class="font-semibold text-[#BF0B1B]">${unreadText}</span><span class="h-[1px] flex-1 bg-[#E5E7EB]"></span>`;
            notesContainer.appendChild(divider);
            unreadInserted = true;
          }
          const parsed = parseReplyFromComment(note.comment);
          const messageText = parsed.message || '';
          const isSelf = helpers.isCurrentUserName(note.created_by);
          const replyHtml = renderReplyHtml(parsed.reply, isSelf);
          const avatar = isSelf ? '' : `<img src="${helpers.getAvatarUrl(note.created_by)}" class="note-avatar rounded-full object-cover border border-[#EAEAEA]" style="width:45px;height:45px;min-width:45px;min-height:45px;border-radius:50%;" />`;

          let attachmentHtml = '';
          if (note.attachment_path) {
            // Placeholder for attachment
            attachmentHtml = `<div class="note-attachment-container mt-1"><div class="attachment-preview-box flex items-center gap-2 rounded-[8px] border border-[#E2DEF9] bg-white p-2"></div></div>`;
          }

          const time = helpers.formatRelativeTime(note.createdAt || note.created_at);
          const align = isSelf ? 'justify-end' : 'justify-start';
          // WhatsApp-like bubble tones (self: light green, other: soft gray)
          const bubble = isSelf
            ? 'bg-[#DCF8C6] text-[#1F192F] border border-[#CDEDB8]'
            : 'bg-[#F5F6F7] text-[#1F192F] border border-[#E6E7EA]';
          // Add double check marks for self messages
          const checks = isSelf ? '<i class="fa-solid fa-check-double ml-1 text-[10px] text-[#4CD4A9]" title="Seen by everyone"></i>' : '';

          const item = document.createElement('div');
          item.className = `note-item group flex w-full items-start gap-[12px] ${align}`;
          item.setAttribute('data-author', note.created_by || '');
          item.setAttribute('data-message', messageText);
          if (note.id) item.setAttribute('data-comment-id', String(note.id));
          if (Array.isArray(note.myReactions) && note.myReactions.length) {
            item.setAttribute('data-reacted-emoji', note.myReactions[0]);
          }

          item.innerHTML = `
            ${avatar}
            <div class="note-content relative flex max-w-[75%] min-w-0 flex-col gap-[4px] ${isSelf ? 'items-end text-right' : 'items-start text-left'}">
              <div class="note-bubble rounded-[12px] px-4 py-3 text-[15px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ${bubble}">
                ${replyHtml}
                <div class="note-message whitespace-pre-wrap break-words">${formatMessage(messageText)}</div>
              </div>
              ${attachmentHtml}
              <div class="note-meta flex items-center gap-1 text-[11px] font-semibold text-[#9CA3AF] mt-1">
                ${time}<span class="note-read-status"></span>
              </div>
              <div class="note-actions flex items-center gap-3 px-1 mt-1">
                <button type="button" class="note-action-btn flex items-center justify-center text-[#9CA3AF] hover:text-[#BF0B1B] transition-colors" data-action="reaction" aria-label="Add reaction" title="React">
                  <i class="fa-regular fa-face-smile text-[16px]"></i>
                </button>
                <button type="button" class="note-action-btn flex items-center justify-center text-[#9CA3AF] hover:text-[#BF0B1B] transition-colors" data-action="reply" aria-label="Reply" title="Reply">
                  <i class="fa-solid fa-reply text-[15px]"></i>
                </button>
              </div>
              <div class="note-reactions hidden flex flex-wrap gap-2 mt-1"></div>
              <div class="note-reaction-picker hidden absolute z-10 flex flex-nowrap items-center gap-2 rounded-full border border-[#E6E0F0] bg-white p-2 shadow-lg">
                <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="heart" aria-label="Love" style="font-size:20px;">${reactionIcons.heart}</button>
                <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="laugh" aria-label="Laugh" style="font-size:20px;">${reactionIcons.laugh}</button>
                <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="party" aria-label="Celebrate" style="font-size:20px;">${reactionIcons.party}</button>
                <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="wow" aria-label="Wow" style="font-size:20px;">${reactionIcons.wow}</button>
                <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="sad" aria-label="Sad" style="font-size:20px;">${reactionIcons.sad}</button>
                <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="smile" aria-label="Like" style="font-size:20px;">${reactionIcons.smile}</button>
              </div>
            </div>
          `;

          // Add read receipt if it's self and we have the module
          if (isSelf && window.ReadReceiptsModule && note.id) {
            const statusContainer = item.querySelector('.note-read-status');
            if (statusContainer) {
              const indicator = window.ReadReceiptsModule.createReadReceiptIndicator(note.readBy || [], note.id);
              statusContainer.appendChild(indicator);
            }
          }

          notesContainer.appendChild(item);

          const reactionsEl = item.querySelector('.note-reactions');
          renderReactionSummary(reactionsEl, note.reactions || []);

          // Observe for read tracking
          if (window.ReadReceiptsModule && !isSelf) {
            window.ReadReceiptsModule.observeMessage(item);
          }

          // Post-render processing for attachment
          if (note.attachment_path && options.renderAttachmentPreview) {
            const box = item.querySelector('.attachment-preview-box');
            if (box) {
              const iconContainer = document.createElement('div');
              iconContainer.className = "w-[48px] h-[48px] flex-shrink-0";
              box.appendChild(iconContainer);
              const link = document.createElement('a');
              link.href = note.attachment_path.startsWith('/') ? note.attachment_path : `/${note.attachment_path}`;
              link.target = "_blank";
              link.className = "font-semibold text-[#BF0B1B] text-[12px] truncate";
              link.textContent = "Attached File"; // Or extract filename
              box.appendChild(link);
              options.renderAttachmentPreview(iconContainer, note.attachment_path);
            }
          } else if (note.attachment_path) {
            // Fallback if no helper
            const box = item.querySelector('.attachment-preview-box');
            if (box) box.innerHTML = `<a href="/${note.attachment_path}" target="_blank" class="font-semibold text-[#BF0B1B]">Attached file</a>`;
          }
        });
        state.latestNoteMs = latestMs || state.latestNoteMs;
        if (unreadInserted) {
          const divider = notesContainer.querySelector('.note-unread-divider');
          if (divider) divider.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (latestMs) {
          setLastSeenMs(latestMs);
        }
      },
      appendNote(payload) {
        console.log('[Debug] appendNote called', payload);
        if (!notesContainer) return;
        const parsed = parseReplyFromComment(payload.message);
        const messageText = parsed.message || '';
        const isSelf = payload.isSelf;
        const replyHtml = renderReplyHtml(parsed.reply, isSelf);
        const avatar = isSelf ? '' : `<img src="${payload.avatarUrl}" class="note-avatar rounded-full object-cover border border-[#EAEAEA]" style="width:45px;height:45px;min-width:45px;min-height:45px;border-radius:50%;" />`;

        let attachmentHtml = '';
        if (payload.attachmentPath) {
          attachmentHtml = `<div class="note-attachment-container mt-1"><div class="attachment-preview-box flex items-center gap-2 rounded-[8px] border border-[#E2DEF9] bg-white p-2"></div></div>`;
        }

        const align = isSelf ? 'justify-end' : 'justify-start';
        // WhatsApp-like bubble tones (self: light green, other: soft gray)
        const bubble = isSelf
          ? 'bg-[#DCF8C6] text-[#1F192F] border border-[#CDEDB8]'
          : 'bg-[#F5F6F7] text-[#1F192F] border border-[#E6E7EA]';
        const checks = isSelf ? '<i class="fa-solid fa-check-double ml-1 text-[10px] text-[#4CD4A9]" title="Seen by everyone"></i>' : '';

        const item = document.createElement('div');
        item.className = `note-item group flex w-full items-start gap-[12px] ${align}`;
        item.setAttribute('data-author', payload.authorName || '');
        item.setAttribute('data-message', messageText);
        item.setAttribute('data-comment-raw', payload.message || '');
        if (payload.commentId) item.setAttribute('data-comment-id', String(payload.commentId));
        if (Array.isArray(payload.myReactions) && payload.myReactions.length) {
          item.setAttribute('data-reacted-emoji', payload.myReactions[0]);
        }

        item.innerHTML = `
          ${avatar}
          <div class="note-content relative flex max-w-[75%] min-w-0 flex-col gap-[4px] ${isSelf ? 'items-end text-right' : 'items-start text-left'}">
            <div class="note-bubble rounded-[12px] px-4 py-3 text-[15px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ${bubble}">
              ${replyHtml}
              <div class="note-message whitespace-pre-wrap break-words">${formatMessage(messageText)}</div>
            </div>
            ${attachmentHtml}
            <div class="note-meta flex items-center gap-1 text-[11px] font-semibold text-[#9CA3AF] mt-1">
              ${payload.timeLabel}<span class="note-read-status"></span>
            </div>
            <div class="note-actions flex items-center gap-3 px-1 mt-1">
              <button type="button" class="note-action-btn flex items-center justify-center text-[#9CA3AF] hover:text-[#BF0B1B] transition-colors" data-action="reaction" aria-label="Add reaction" title="React">
                <i class="fa-regular fa-face-smile text-[16px]"></i>
              </button>
              <button type="button" class="note-action-btn flex items-center justify-center text-[#9CA3AF] hover:text-[#BF0B1B] transition-colors" data-action="reply" aria-label="Reply" title="Reply">
                <i class="fa-solid fa-reply text-[15px]"></i>
              </button>
            </div>
            <div class="note-reactions hidden flex flex-wrap gap-2 mt-1"></div>
            <div class="note-reaction-picker hidden absolute z-10 flex flex-nowrap items-center gap-2 rounded-full border border-[#E6E0F0] bg-white p-2 shadow-lg">
              <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="heart" aria-label="Love" style="font-size:20px;">${reactionIcons.heart}</button>
              <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="laugh" aria-label="Laugh" style="font-size:20px;">${reactionIcons.laugh}</button>
              <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="party" aria-label="Celebrate" style="font-size:20px;">${reactionIcons.party}</button>
              <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="wow" aria-label="Wow" style="font-size:20px;">${reactionIcons.wow}</button>
              <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="sad" aria-label="Sad" style="font-size:20px;">${reactionIcons.sad}</button>
              <button type="button" class="note-reaction-option hover:scale-125 transition-transform" data-emoji="smile" aria-label="Like" style="font-size:20px;">${reactionIcons.smile}</button>
            </div>
          </div>
        `;

        // Add read receipt if it's self and we have the module
        if (isSelf && window.ReadReceiptsModule && payload.commentId) {
          const statusContainer = item.querySelector('.note-read-status');
          if (statusContainer) {
            const indicator = window.ReadReceiptsModule.createReadReceiptIndicator(payload.readBy || [], payload.commentId);
            statusContainer.appendChild(indicator);
          }
        }

        notesContainer.appendChild(item);

        const reactionsEl = item.querySelector('.note-reactions');
        renderReactionSummary(reactionsEl, payload.reactions || []);

        // Observe for read tracking
        if (window.ReadReceiptsModule && !isSelf) {
          window.ReadReceiptsModule.observeMessage(item);
        }

        const nowMs = Date.now();
        if (nowMs > state.latestNoteMs) state.latestNoteMs = nowMs;
        if (payload.isSelf) setLastSeenMs(state.latestNoteMs);

        if (payload.attachmentPath && options.renderAttachmentPreview) {
          const box = item.querySelector('.attachment-preview-box');
          if (box) {
            const iconContainer = document.createElement('div');
            iconContainer.className = "w-[48px] h-[48px] flex-shrink-0";
            box.appendChild(iconContainer);

            const link = document.createElement('a');
            link.href = payload.attachmentPath.startsWith('/') ? payload.attachmentPath : `/${payload.attachmentPath}`;
            link.target = "_blank";
            link.className = "font-semibold text-[#BF0B1B] text-[12px] truncate";
            link.textContent = "Attached File";
            box.appendChild(link);

            options.renderAttachmentPreview(iconContainer, payload.attachmentPath);
          }
        } else if (payload.attachmentPath) {
          const box = item.querySelector('.attachment-preview-box');
          if (box) box.innerHTML = `<a href="/${payload.attachmentPath}" target="_blank" class="font-semibold text-[#BF0B1B]">Attached file</a>`;
        }

        // Auto scroll to bottom
        setTimeout(() => {
          notesContainer.scrollTop = notesContainer.scrollHeight;
        }, 100);
      },
      highlightNote(noteId) {
        if (!notesContainer || !noteId) return;
        const target = notesContainer.querySelector(`[data-comment-id="${noteId}"]`);
        if (!target) return;
        const bubble = target.querySelector('.note-bubble');
        if (bubble) {
          const originalShadow = bubble.style.boxShadow;
          bubble.style.boxShadow = '0 0 0 2px rgba(191,11,27,0.35)';
          setTimeout(() => {
            bubble.style.boxShadow = originalShadow;
          }, 2500);
        }
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };

    // Initialize Read Receipts if module is available
    if (window.ReadReceiptsModule && notesContainer && options.quotationId) {
      try {
        window.ReadReceiptsModule.initReadTracking(notesContainer, options.quotationId, {
          markReadUrl: options.markReadUrl,
          totalUsers: options.totalUsers
        });
        console.log('✅ Read receipts initialized for:', options.quotationId);
      } catch (err) {
        console.error('❌ Failed to initialize read receipts:', err);
      }
    }

    container.__internalNotesApi = api;
    return api;
  }

  window.InternalNotesComponent = { init };
})();
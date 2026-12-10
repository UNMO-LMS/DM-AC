/**
 * Read Receipts Module for Internal Notes
 * Tracks when users view messages and displays read status
 */

(function () {
    // Intersection Observer to track visible messages
    let observer = null;
    const visibleMessages = new Map(); // messageId -> timestamp when became visible
    const pendingReads = new Set(); // messageIds waiting to be marked as read
    let markReadTimeout = null;

    let markReadUrl = '/api/quotation-comments/mark-read-bulk';
    let totalUsersCount = 10;

    /**
     * Initialize read tracking for a notes container
     * @param {HTMLElement} notesContainer - The container with messages
     * @param {string} quotationId - The ID for API calls (can be quotation or sales order)
     * @param {Object} options - Configuration options
     */
    function initReadTracking(notesContainer, quotationId, options = {}) {
        if (!notesContainer || !quotationId) return;

        markReadUrl = options.markReadUrl || '/api/quotation-comments/mark-read-bulk';
        totalUsersCount = options.totalUsers || 10;

        // Clean up existing observer
        if (observer) {
            observer.disconnect();
        }

        // Create Intersection Observer to detect when messages are visible
        observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                const messageId = entry.target.getAttribute('data-comment-id');
                if (!messageId) return;

                if (entry.isIntersecting) {
                    // Message became visible
                    if (!visibleMessages.has(messageId)) {
                        visibleMessages.set(messageId, Date.now());
                    }
                } else {
                    // Message left viewport
                    const visibleTime = visibleMessages.get(messageId);
                    if (visibleTime && (Date.now() - visibleTime >= 1000)) {
                        // Was visible for at least 1 second, mark as read
                        pendingReads.add(messageId);
                        scheduleMarkAsRead();
                    }
                    visibleMessages.delete(messageId);
                }
            });
        }, {
            root: notesContainer,
            threshold: 0.5 // Message must be at least 50% visible
        });

        // Observe all existing messages
        const messages = notesContainer.querySelectorAll('[data-comment-id]');
        messages.forEach(msg => observer.observe(msg));
    }

    /**
     * Debounced function to mark messages as read
     */
    function scheduleMarkAsRead() {
        if (markReadTimeout) clearTimeout(markReadTimeout);

        markReadTimeout = setTimeout(async () => {
            if (pendingReads.size === 0) return;

            const idsToMark = Array.from(pendingReads);
            pendingReads.clear();

            try {
                const response = await fetch(markReadUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ comment_ids: idsToMark })
                });

                if (!response.ok) {
                    console.error('Failed to mark messages as read');
                    // Re-add to pending if failed
                    idsToMark.forEach(id => pendingReads.add(id));
                }
            } catch (error) {
                console.error('Error marking messages as read:', error);
                // Re-add to pending if failed
                idsToMark.forEach(id => pendingReads.add(id));
            }
        }, 2000); // Wait 2 seconds before sending
    }

    /**
     * Add a new message to be observed
     * @param {HTMLElement} messageElement - The message element
     */
    function observeMessage(messageElement) {
        if (observer && messageElement) {
            observer.observe(messageElement);
        }
    }

    /**
     * Get read receipt status for a message
     * @param {Array} readBy - Array of read receipt objects
     * @param {number} totalUsers - Total number of users who should see this
     * @returns {Object} - { status: 'sent'|'delivered'|'read', icon: string }
     */
    function getReadStatus(readBy = [], totalUsers = 0) {
        if (!readBy || readBy.length === 0) {
            return { status: 'sent', icon: '✓', color: '#9CA3AF' };
        }

        const readCount = readBy.length;
        if (readCount >= totalUsers && totalUsers > 0) {
            return { status: 'read', icon: '✓✓', color: '#3B82F6' }; // Blue checkmarks
        }

        return { status: 'delivered', icon: '✓✓', color: '#9CA3AF' }; // Gray checkmarks
    }

    /**
     * Create read receipt indicator element
     * @param {Array} readBy - Array of read receipt objects
     * @param {number} commentId - The comment ID
     * @returns {HTMLElement} - The read receipt element
     */
    function createReadReceiptIndicator(readBy = [], commentId) {
        const status = getReadStatus(readBy, totalUsersCount);

        const indicator = document.createElement('button');
        indicator.className = 'read-receipt-indicator ml-1 cursor-pointer hover:opacity-70 transition-opacity';
        indicator.setAttribute('data-comment-id', commentId);
        indicator.style.color = status.color;
        indicator.innerHTML = status.icon;
        indicator.title = `${readBy.length} read`;

        // Click to show read receipt modal
        indicator.addEventListener('click', (e) => {
            e.stopPropagation();
            showReadReceiptModal(readBy, commentId);
        });

        return indicator;
    }

    /**
     * Show modal with read receipt details
     * @param {Array} readBy - Array of read receipt objects
     * @param {number} commentId - The comment ID
     */
    function showReadReceiptModal(readBy = [], commentId) {
        // Remove existing modal if any
        const existing = document.getElementById('readReceiptModal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'readReceiptModal';
        modal.className = 'fixed inset-0 z-[200] flex items-center justify-center bg-black bg-opacity-50';
        modal.innerHTML = `
      <div class="bg-white rounded-[16px] shadow-xl max-w-md w-full mx-4 max-h-[80vh] overflow-hidden flex flex-col">
        <div class="flex items-center justify-between px-6 py-4 border-b border-[#EAEAEA]">
          <h3 class="text-[18px] font-bold text-[#1F192F]">Message Info</h3>
          <button class="close-modal text-[24px] text-[#999] hover:text-[#1F192F] transition-colors">&times;</button>
        </div>
        <div class="flex-1 overflow-y-auto px-6 py-4">
          ${readBy.length > 0 ? `
            <div class="mb-4">
              <h4 class="text-[14px] font-semibold text-[#1F192F] mb-3">Read by</h4>
              ${readBy.map(read => `
                <div class="flex items-center gap-3 mb-3">
                  <div class="w-8 h-8 rounded-full bg-gradient-to-br from-[#BF0B1B] to-[#9F111E] flex items-center justify-center text-white text-[12px] font-bold">
                    ${(read.userName || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div class="flex-1">
                    <div class="text-[14px] font-medium text-[#1F192F]">${escapeHtml(read.userName || 'Unknown')}</div>
                    <div class="text-[12px] text-[#6B7280]">${formatReadTime(read.readAt)}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="text-center py-8 text-[#9CA3AF]">
              <p>No one has read this message yet</p>
            </div>
          `}
        </div>
      </div>
    `;

        document.body.appendChild(modal);

        // Close modal handlers
        const closeBtn = modal.querySelector('.close-modal');
        const closeModal = () => modal.remove();

        closeBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
    }

    /**
     * Format read time for display
     * @param {string} readAt - ISO timestamp
     * @returns {string} - Formatted time string
     */
    function formatReadTime(readAt) {
        if (!readAt) return 'Unknown time';

        const date = new Date(readAt);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
        if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;

        return date.toLocaleDateString() + ' at ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    /**
     * Escape HTML to prevent XSS
     */
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Clean up observers
     */
    function cleanup() {
        if (observer) {
            observer.disconnect();
            observer = null;
        }
        visibleMessages.clear();
        pendingReads.clear();
        if (markReadTimeout) {
            clearTimeout(markReadTimeout);
            markReadTimeout = null;
        }
    }

    /**
     * Update the total users count
     * @param {number} count - New count
     */
    function setTotalUsers(count) {
        totalUsersCount = count;
    }

    // Export API
    window.ReadReceiptsModule = {
        initReadTracking,
        observeMessage,
        createReadReceiptIndicator,
        getReadStatus,
        setTotalUsers,
        cleanup
    };
})();

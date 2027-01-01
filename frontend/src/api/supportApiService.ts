export interface SupportMessageItem {
  id: number;
  senderType: 'user' | 'admin' | 'agent' | 'system' | 'support' | string;
  senderName?: string;
  message: string;
  body?: string;
  fileUrl?: string;
  fileName?: string;
  createdAt: string;
}

export interface SupportTicketSummary {
  id: number;
  title: string;
  snippet: string;
  status: 'open' | 'resolved' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export const supportApiService = {
  /**
   * Fetch all support conversations/tickets for the user.
   */
  async getConversations(userEmail?: string, userCompanyKey?: string): Promise<{ ok: boolean; conversations: SupportTicketSummary[] }> {
    try {
      const headers: Record<string, string> = {
        'x-company-key': userCompanyKey || 'mrp-default-tenant',
      };
      // NOTE: auth_token is an httpOnly cookie — sent automatically by the browser.
      // Do NOT attempt to read it from localStorage (it's not stored there).

      const params = new URLSearchParams();
      if (userEmail) {
        params.append('user_email', userEmail);
        params.append('userEmail', userEmail);
      }

      const res = await fetch(`/api/support-system/conversations?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
        headers,
      });

      if (!res.ok) {
        return { ok: false, conversations: [] };
      }

      const data = await res.json();
      return {
        ok: true,
        conversations: data.conversations || [],
      };
    } catch (err) {
      console.error('[SupportAPI] getConversations error:', err);
      return { ok: false, conversations: [] };
    }
  },

  /**
   * Fetch conversation & message history for a specific conversation ID or latest.
   */
  async getMessages(
    conversationId?: number | null,
    userEmail?: string,
    userCompanyKey?: string
  ): Promise<{ ok: boolean; conversationId?: number; messages: SupportMessageItem[]; conversationStatus?: string; adminTyping?: boolean }> {
    try {
      const headers: Record<string, string> = {
        'x-company-key': userCompanyKey || 'mrp-default-tenant',
      };
      // NOTE: auth_token is an httpOnly cookie — sent automatically by the browser.

      const params = new URLSearchParams();
      if (conversationId) {
        params.append('conversation_id', String(conversationId));
        params.append('conversationId', String(conversationId));
      }
      if (userEmail) {
        params.append('user_email', userEmail);
        params.append('userEmail', userEmail);
      }
      params.append('viewing', '1');

      const res = await fetch(`/api/support-system/messages?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
        headers,
      });

      if (!res.ok) {
        return { ok: false, messages: [], conversationStatus: 'closed' };
      }

      const data = await res.json();
      return {
        ok: true,
        conversationId: data.conversation_id || conversationId || undefined,
        messages: data.messages || data.data || [],
        conversationStatus: data.status || 'open',
        adminTyping: Boolean(data.adminTyping ?? data.admin_typing ?? data.isTyping),
      };
    } catch (err) {
      console.error('[SupportAPI] getMessages error:', err);
      return { ok: false, messages: [] };
    }
  },

  /**
   * Submit a new message or ticket query to the Support System.
   */
  async sendMessage(
    message: string,
    file?: File | null,
    userInfo?: { name?: string; email?: string; role?: string; department?: string },
    conversationId?: number | null,
    userCompanyKeyOrOptions?: string | {
      category?: string;
      subject?: string;
      origin?: 'form' | 'ai_chat';
      responseChannel?: 'email' | 'chat';
    },
    optionsParam?: {
      category?: string;
      subject?: string;
      origin?: 'form' | 'ai_chat';
      responseChannel?: 'email' | 'chat';
    }
  ): Promise<{ ok: boolean; message?: string; data?: any }> {
    try {
      let userCompanyKey = 'mrp-default-tenant';
      let options = optionsParam;

      if (typeof userCompanyKeyOrOptions === 'object' && userCompanyKeyOrOptions !== null) {
        options = userCompanyKeyOrOptions;
      } else if (typeof userCompanyKeyOrOptions === 'string' && userCompanyKeyOrOptions) {
        // If an email address was mistakenly passed as userCompanyKey, fall back to default tenant
        if (!userCompanyKeyOrOptions.includes('@')) {
          userCompanyKey = userCompanyKeyOrOptions;
        }
      }
      const formData = new FormData();
      formData.append('message', message);
      if (conversationId) {
        formData.append('conversation_id', String(conversationId));
        formData.append('conversationId', String(conversationId));
      }
      if (userInfo) {
        formData.append('userName', userInfo.name || '');
        formData.append('user_name', userInfo.name || '');
        formData.append('userEmail', userInfo.email || '');
        formData.append('user_email', userInfo.email || '');
        formData.append('userRole', userInfo.role || '');
        formData.append('user_role', userInfo.role || '');
        formData.append('department', userInfo.department || '');
      }

      if (options?.category) {
        formData.append('category', options.category);
      }
      if (options?.subject) {
        formData.append('subject', options.subject);
      }
      if (options?.origin) {
        formData.append('origin', options.origin);
        formData.append('source', options.origin);
      }
      if (options?.responseChannel) {
        formData.append('response_channel', options.responseChannel);
        formData.append('responseChannel', options.responseChannel);
        formData.append('channel', options.responseChannel);
      }

      if (file) {
        formData.append('file', file);
      }
      if (options?.origin === 'form') {
        formData.append('forceNewThread', '1');
      }

      const headers: Record<string, string> = {
        'x-company-key': userCompanyKey || 'mrp-default-tenant',
      };
      // NOTE: auth_token is an httpOnly cookie — sent automatically by the browser.
      if (options?.origin === 'form') {
        headers['x-support-new-thread'] = '1';
      }

      const res = await fetch('/api/support-system/messages', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: data.message || 'Failed to submit support query.' };
      }

      return { ok: true, data };
    } catch (err) {
      console.error('[SupportAPI] sendMessage error:', err);
      return { ok: false, message: 'Network error submitting support query.' };
    }
  },

  /**
   * Reset conversation (start a new support ticket).
   */
  async resetConversation(userEmail?: string, userCompanyKey?: string): Promise<boolean> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-company-key': userCompanyKey || 'mrp-default-tenant',
      };
      // NOTE: auth_token is an httpOnly cookie — sent automatically by the browser.

      const res = await fetch('/api/support-system/conversations/reset', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ user_email: userEmail, userEmail }),
      });

      return res.ok;
    } catch (err) {
      console.error('[SupportAPI] resetConversation error:', err);
      return false;
    }
  },
};

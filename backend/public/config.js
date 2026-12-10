(function() {
  'use strict';

  const getApiBaseUrl = function() {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return '';
    }
    return '';
  };

  window.API_CONFIG = {
    BASE_URL: getApiBaseUrl(),
    
    url: function(endpoint) {
      const cleanEndpoint = endpoint.startsWith('/') ? endpoint : '/' + endpoint;
      
      if (this.BASE_URL) {
        return this.BASE_URL + cleanEndpoint;
      } else {
        return cleanEndpoint;
      }
    },
    
    endpoints: {
      auth: {
        login: '/api/auth/login',
        signup: '/api/auth/signup',
        logout: '/api/auth/logout',
        me: '/api/auth/me',
        forgotPassword: '/api/auth/forgot-password',
        resetPassword: '/api/auth/reset-password'
      },
      dashboard: '/api/dashboard-data',
      customers: '/api/customers',
      quotations: '/api/quotations',
      salesOrders: '/api/sales-orders',
      purchaseOrders: '/api/purchase-order',
      items: '/api/items',
      vendors: '/api/vendors',
      uploads: '/api/uploads'
    }
  };

  window.apiFetch = function(endpoint, options = {}) {
    const url = window.API_CONFIG.url(endpoint);
    const defaultOptions = {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    };
    
    return fetch(url, { ...defaultOptions, ...options });
  };

  console.log('API Config initialized:', {
    baseUrl: window.API_CONFIG.BASE_URL || 'relative paths',
    hostname: window.location.hostname
  });
})();

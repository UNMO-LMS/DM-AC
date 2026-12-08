/**
 * Global Date Formatting Utilities
 * Standard Format: DD/MM/YY
 */

window.formatDate = function (dateInput) {
    if (!dateInput) return "";
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;

    // DD/MM/YY
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);

    return `${day}/${month}/${year}`;
};

window.formatDateTime = function (dateInput) {
    if (!dateInput) return "";
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;

    // DD/MM/YY HH:MM
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');

    return `${day}/${month}/${year} ${hours}:${minutes}`;
};

// Helper to get today's date in YYYY-MM-DD for input[type="date"]
// (Note: input type="date" always requires YYYY-MM-DD)
window.getTodayForInput = function () {
    return new Date().toISOString().split('T')[0];
};

// Helper to format currency (GBP) - commonly used alongside dates
window.formatCurrency = function (amount) {
    return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP'
    }).format(Number(amount) || 0);
};

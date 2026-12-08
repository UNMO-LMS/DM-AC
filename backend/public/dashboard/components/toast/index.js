(function () {
  function ensureContainer() {
    let container = document.getElementById('toastContainer');
    if (container) return container;
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'pointer-events-none fixed right-6 top-6 z-[9999] flex flex-col gap-3';
    document.body.appendChild(container);
    return container;
  }

  function show(message, options = {}) {
    const container = ensureContainer();

    const variant = options.variant || 'info';
    const duration = typeof options.duration === 'number' ? options.duration : 2400;

    const colorMap = {
      info: 'border-[#BF0B1B]/40 bg-white text-[#1F192F]',
      success: 'border-[#4CD4A9]/40 bg-white text-[#1F192F]',
      warning: 'border-[#FFCF5C]/60 bg-white text-[#1F192F]'
    };

    const toast = document.createElement('div');
    toast.className = `pointer-events-auto flex items-center gap-3 rounded-[12px] border px-4 py-3 text-[14px] font-semibold shadow-[0_12px_30px_rgba(0,0,0,0.12)] opacity-0 -translate-y-1 transition-all duration-200 ${colorMap[variant] || colorMap.info}`;
    toast.innerHTML = `
      <span class="inline-flex h-[10px] w-[10px] rounded-full bg-[#BF0B1B]"></span>
      <span>${message}</span>
    `;

    container.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.remove('opacity-0', '-translate-y-1');
      toast.classList.add('opacity-100', 'translate-y-0');
    });

    setTimeout(() => {
      toast.classList.remove('opacity-100', 'translate-y-0');
      toast.classList.add('opacity-0', '-translate-y-1');
    }, Math.max(300, duration - 200));

    setTimeout(() => {
      toast.remove();
    }, duration);
  }

  window.Toast = { show };
})();

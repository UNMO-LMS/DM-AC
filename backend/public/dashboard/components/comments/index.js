(function () {
  function init(container) {
    if (!container) return;
    const toggle = container.querySelector('[data-toggle="customer-notes"]');
    const section = container.querySelector('[data-section="customer-notes"]');
    if (toggle && section) {
      toggle.addEventListener('click', () => {
        section.classList.toggle('hidden');
      });
    }
  }
  window.CustomerNotesComponent = { init };
})();
(() => {
  const section = document.querySelector('#scientific-figures');
  const dialog = document.querySelector('#figureDialog');
  if (!section || !dialog) return;
  const full = document.querySelector('#figureFull');
  let trigger;
  section.addEventListener('click', event => {
    const button = event.target.closest('.figure-open');
    if (!button) return;
    trigger = button;
    document.querySelector('#figureDialogTitle').textContent = button.dataset.title;
    full.src = button.dataset.figure;
    full.alt = button.dataset.title;
    dialog.showModal();
  });
  document.querySelector('#figureClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => trigger?.focus());
})();

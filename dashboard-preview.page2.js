const toggle = document.getElementById('toggle');
let visible = false;
toggle.addEventListener('click', () => {
  visible = !visible;
  document.querySelectorAll('.sensitive').forEach(element => {
    if (!element.dataset.hidden) element.dataset.hidden = element.textContent;
    element.textContent = visible ? element.dataset.value : element.dataset.hidden;
  });
  toggle.textContent = visible ? '◉ \u00a0 Hide amounts' : '◉ \u00a0 Show amounts';
  toggle.setAttribute('aria-pressed', String(visible));
});


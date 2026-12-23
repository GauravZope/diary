(() => {
  let allowed = window.top === window;
  if (!allowed) try { allowed = window.top.location.origin === location.origin; } catch {}
  if (!allowed) {
    document.documentElement.style.display = 'none';
    window.stop();
    throw new Error('My Financial Diary refuses to run inside another site.');
  }
})();

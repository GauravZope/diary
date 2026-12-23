if(window.parent!==window)try {
  if(window.parent.location.origin===location.origin && window.parent.financialDiary)document.documentElement.classList.add('diary-pending');
} catch(error) { if(error.name!=='SecurityError')throw error; }


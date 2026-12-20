(function () {
  var VALID = ['pcsc-light', 'pcsc-dark', 'light', 'dark'];
  var DEFAULT_THEME = 'pcsc-light';
  var saved = null;
  try {
    saved = localStorage.getItem('sisp_despacho_theme');
  } catch (e) {}
  var theme = VALID.indexOf(saved) !== -1 ? saved : DEFAULT_THEME;
  document.documentElement.setAttribute('data-theme', theme);
})();

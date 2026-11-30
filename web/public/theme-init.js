// Apply a saved theme before first paint so there is no flash.
// A separate file, not an inline script, so the Content-Security-Policy in _headers can
// allow scripts from this origin only.
try {
  var t = localStorage.getItem('ixp-compare-theme')
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
} catch (e) {}

// pocnote runs as a web page, inside the phone app (a React Native web view) and inside the desktop app (Tauri).
// This small bridge lets links to other sites open in the system browser and lets saved files reach the person.
(() => {
  const rn = window.ReactNativeWebView;
  const tauri = window.__TAURI_INTERNALS__;
  const shell = rn ? 'phone-app' : tauri ? 'desktop-app' : 'web';
  document.documentElement.dataset.shell = shell;
  const external = (url) => { try { const u = new URL(url, location.href); return /^https?:$/.test(u.protocol) && u.origin !== location.origin; } catch { return false; } };
  const openOut = (url) => {
    if (rn) rn.postMessage(JSON.stringify({ type: 'open', url }));
    else if (tauri) tauri.invoke('plugin:opener|open_url', { url }).catch(() => {});
  };
  if (rn || tauri) {
    const open0 = window.open.bind(window);
    window.open = (url, ...rest) => { if (url && external(String(url))) { openOut(new URL(String(url), location.href).href); return null; } return open0(url, ...rest); };
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (a && !a.hasAttribute('download') && external(a.href)) { e.preventDefault(); openOut(a.href); }
    }, true);
  }
  // Save a text file: a download in a browser, the share sheet in the phone app.
  window.pnbSaveFile = (name, text, type = 'text/plain') => {
    if (rn) { rn.postMessage(JSON.stringify({ type: 'save', name, text })); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  window.pnbShell = shell;
})();

/* The only file you need to edit after deploying Code.gs.
   Nothing secret belongs here: every visitor can read this file. */
window.EXAM_CONFIG = {
  // Paste your Google Apps Script web app address between the quotes. It ends in /exec
  apiUrl: 'https://script.google.com/macros/s/AKfycbwPVoi-cDQw0Xnl0Y9Slziqb3OLRcPFYwpZxaLkzlLNBciA4M2M6gyBiO7cwRYSDr2A/exec',
  // Optional: your school name, shown at the top of the pages.
  schoolName: 'Jaada School'
};

/* ---- Do not edit below this line ---- */

// Sends one request to the backend. Retries when the internet drops or the
// server is busy; that is safe because the backend never saves a paper twice.
window.callServer = async function (action, data, tries) {
  const url = window.EXAM_CONFIG.apiUrl;
  if (!url) return { ok: false, code: 'NOT_CONFIGURED' };
  tries = tries || 3;
  let last = { ok: false, code: 'NETWORK' };
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise(r => setTimeout(r, 1500 * i + Math.random() * 1500));
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 45000);
    try {
      // text/plain keeps this a "simple" request, which Apps Script needs.
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action }, data)), signal: stop.signal
      });
      last = await res.json();
      if (last.ok || (last.code !== 'BUSY' && last.code !== 'SERVER_ERROR')) return last;
    } catch (e) {
      last = { ok: false, code: 'NETWORK' };
    } finally { clearTimeout(timer); }
  }
  return last;
};

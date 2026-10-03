export const SUPPORT_EMAIL = 'opencraft@agentmail.to';
export const SUPPORT_SUBJECT = '[Skyline Swing bug]';
export const GAME_BUILD = '2026.10.03-controls.1';
export const GAME_URL = 'https://pure-exploration.arnz.chatgpt.site/world/skyline';

export function reportText(message, category, context, includeDetails) {
  const lines = ['Skyline Swing bug report', `Area: ${category}`, '', message.trim().slice(0, 1500)];
  if (includeDetails) lines.push('', 'Game details', `Build: ${GAME_BUILD}`, `Platform: ${context.platform}`, `Screen: ${context.screen}`, `Graphics: ${context.quality}`, `Viewport: ${context.viewport}`);
  return lines.join('\n');
}

export function resultText(result, suit) {
  const number = (value) => Math.max(0, Math.floor(Number(value) || 0)).toLocaleString('en-US');
  return `My Skyline Swing run: ${number(result.score)} points · ${number(result.dist)}m.\nSuit: ${suit}. Think you can outrun the Ink Hound?\n${GAME_URL}`;
}

export function mountPlayerTools(context) {
  const dialog = document.getElementById('report-dialog');
  const form = document.getElementById('report-form');
  const message = document.getElementById('report-message');
  const category = document.getElementById('report-category');
  const details = document.getElementById('report-details');
  const status = document.getElementById('report-status');
  const email = document.getElementById('report-email');
  let returnFocus;
  const body = () => reportText(message.value, category.value, context(), details.checked);
  const update = () => {
    email.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(SUPPORT_SUBJECT)}&body=${encodeURIComponent(body())}`;
    status.textContent = '';
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  document.getElementById('report-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => returnFocus?.focus());
  email.addEventListener('click', (e) => {
    if (!form.reportValidity() || !message.value.trim()) { e.preventDefault(); message.focus(); return; }
    if (typeof window.SkylineBilling?.openSupportEmail === 'function') {
      e.preventDefault(); window.SkylineBilling.openSupportEmail(body());
    }
    status.textContent = 'Send it from your email app when you’re ready.';
  });
  document.getElementById('report-copy').addEventListener('click', async () => {
    if (!form.reportValidity() || !message.value.trim()) return;
    try { await navigator.clipboard.writeText(`To: ${SUPPORT_EMAIL}\nSubject: ${SUPPORT_SUBJECT}\n\n${body()}`); status.textContent = 'Report copied. Paste it into your email app.'; }
    catch { status.textContent = `Email ${SUPPORT_EMAIL} with the issue and steps to repeat it.`; }
  });
  for (const button of document.querySelectorAll('[data-act="universe-tools"]')) button.hidden = window.parent === window;
  return {
    report() { returnFocus = document.activeElement; update(); dialog.showModal(); },
    async share(result, suit) {
      const text = resultText(result, suit);
      const notice = document.getElementById('run-share-status');
      notice.textContent = 'Choose where to share your run.';
      try {
        if (typeof window.SkylineBilling?.shareRun === 'function') { window.SkylineBilling.shareRun(text); return; }
        if (navigator.share) { await navigator.share({ title: 'My Skyline Swing run', text }); return; }
        await navigator.clipboard.writeText(text); notice.textContent = 'Run copied. Paste it wherever you share.';
      } catch (error) {
        if (error.name === 'AbortError') { notice.textContent = ''; return; }
        try { await navigator.clipboard.writeText(text); notice.textContent = 'Run copied. Paste it wherever you share.'; }
        catch { notice.textContent = text; }
      }
    },
  };
}

// Keep the error surface independent of .NET and graphics initialization.
if (self !== top) document.documentElement.classList.add('embedded');
const loading = document.getElementById('loading'), retry = document.getElementById('retry');
let finished = false, timer;
const waiting = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (finished) return;
    retry.hidden = false;
    document.getElementById('delay').textContent = navigator.onLine
      ? 'This is taking longer than usual. Wait for the download or retry.'
      : 'Your connection was interrupted. Reconnect and retry.';
  }, 30000);
};
retry.onclick = () => location.reload();
window.addEventListener('tapeout-error', e => {
  finished = true;
  clearTimeout(timer);
  loading.classList.remove('done');
  document.getElementById('step').textContent = e.detail;
  document.getElementById('delay').textContent = '';
  retry.hidden = false;
});
window.addEventListener('tapeout-ready', () => {
  finished = true;
  clearTimeout(timer);
  retry.hidden = true;
  document.getElementById('delay').textContent = '';
  loading.classList.add('done');
  parent.postMessage('tapeout-ready', location.origin);
});
waiting();
import('./main.js').catch(() => window.dispatchEvent(new CustomEvent('tapeout-error', { detail: 'Could not download the game. Check your connection and try again.' })));

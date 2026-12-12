(() => {
  'use strict';
  const bundle = JSON.parse(document.getElementById('encrypted-afterword').textContent);
  const screen = document.getElementById('lock-screen');
  const dots = document.getElementById('pin-dots');
  const status = document.getElementById('lock-status');
  const sessionName = 'arina-afterword-key-v1';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const from64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const to64 = value => btoa(String.fromCharCode(...new Uint8Array(value)));
  let pin = '', busy = false;

  const decrypt = (key, record, context) => crypto.subtle.decrypt({
    name: 'AES-GCM', iv: from64(record.iv), additionalData: encoder.encode(context)
  }, key, from64(record.data));
  async function readPage(rawKey) {
    const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
    return decoder.decode(await decrypt(key, bundle.page, 'arina-afterword-page-v1:' + bundle.name));
  }
  function showPage(html) {
    document.open();
    document.write(html);
    document.close();
  }
  function getSession() { try { return sessionStorage.getItem(sessionName); } catch { return null; } }
  function clearSession() { try { sessionStorage.removeItem(sessionName); } catch {} }
  function saveSession(rawKey) { try { sessionStorage.setItem(sessionName, to64(rawKey)); } catch {} }
  function render() {
    [...dots.children].forEach((dot, i) => dot.classList.toggle('filled', i < pin.length));
    dots.setAttribute('aria-label', 'Введено ' + pin.length + ' из 4 цифр');
  }
  function setBusy(value) {
    busy = value;
    screen.classList.toggle('busy', value);
    screen.setAttribute('aria-busy', String(value));
  }
  async function unlock(candidate) {
    const material = await crypto.subtle.importKey('raw', encoder.encode(candidate), 'PBKDF2', false, ['deriveKey']);
    for (const record of bundle.keys) {
      const wrappingKey = await crypto.subtle.deriveKey({
        name: 'PBKDF2', hash: 'SHA-256', salt: from64(record.salt), iterations: bundle.rounds
      }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      let rawKey;
      try { rawKey = await decrypt(wrappingKey, record, sessionName); } catch { continue; }
      const html = await readPage(rawKey);
      saveSession(rawKey);
      showPage(html);
      return true;
    }
    return false;
  }
  async function enter(digit) {
    if (busy || pin.length >= 4) return;
    status.textContent = '';
    dots.classList.remove('error');
    pin += digit;
    render();
    if (pin.length !== 4) return;
    setBusy(true);
    try {
      if (await unlock(pin)) return;
      status.textContent = 'Неверный код. Попробуйте снова.';
    } catch {
      status.textContent = 'Не удалось открыть. Повторите попытку.';
    }
    dots.classList.add('error');
    pin = '';
    render();
    setBusy(false);
  }
  function erase() {
    if (busy) return;
    pin = pin.slice(0, -1);
    render();
    status.textContent = '';
  }
  document.querySelectorAll('[data-digit]').forEach(button => button.addEventListener('click', () => enter(button.dataset.digit)));
  document.getElementById('delete-key').addEventListener('click', erase);
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (/^[0-9]$/.test(event.key)) { event.preventDefault(); enter(event.key); }
    else if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); erase(); }
  });
  (async () => {
    if (!window.crypto?.subtle) {
      status.textContent = 'Откройте сайт по защищённой ссылке HTTPS.';
      setBusy(true);
      return;
    }
    const saved = getSession();
    if (!saved) return;
    setBusy(true);
    try { showPage(await readPage(from64(saved))); }
    catch { clearSession(); setBusy(false); }
  })();
})();

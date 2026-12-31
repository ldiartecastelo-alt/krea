(() => {
  'use strict';
  // Detección local de tableta gráfica / lápiz / tableta táctil / app móvil.
  // Usa PointerEvent (pen), WebHID (si el navegador lo permite) y datos del sistema.
  const K = window.Krea, U = window.KreaUI;
  if (!K || !U) return;
  const $ = (id) => document.getElementById(id);
  const HID_VENDORS = {
    0x056a: 'Wacom', 0x256c: 'Huion', 0x28bd: 'XP-Pen', 0x2f0e: 'VEIKK',
    0x0416: 'Ugee / Genius', 0x08ca: 'Genius', 0x5543: 'Gaomon', 0x20c2: 'XenceLabs'
  };
  const info = { penDetected: false, penName: '', hidDevices: [], mobileApp: !!window.KreaAndroid, platform: 'pc', tablet: false, touch: false };
  function detectPlatform() {
    const ua = navigator.userAgent || '';
    const touchPts = navigator.maxTouchPoints || 0;
    let coarse = false, hover = true;
    try { coarse = window.matchMedia('(pointer: coarse)').matches; hover = !window.matchMedia('(hover: none)').matches; } catch (e) {}
    const ipad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touchPts > 1);
    const android = /Android/i.test(ua);
    const mobileUa = /Mobile|iPhone|iPod/i.test(ua);
    const tablet = ipad || (android && !mobileUa) || /Tablet|Silk|Kindle|PlayBook/i.test(ua);
    const phone = mobileUa && !ipad && !tablet;
    info.touch = touchPts > 0 || coarse;
    info.tablet = tablet || (info.touch && Math.min(window.innerWidth || 0, window.innerHeight || 0) >= 600 && !phone);
    info.platform = phone ? 'phone' : (info.tablet ? 'tablet' : 'pc');
    if (info.mobileApp) info.platform = info.tablet ? 'tablet-app' : 'mobile-app';
  }
  async function scanHid(silent) {
    try {
      if (!navigator.hid || typeof navigator.hid.getDevices !== 'function') { if (!silent) U.showToast && U.showToast('WebHID no disponible en este navegador'); render(); return; }
      let devices = await navigator.hid.getDevices();
      if (!devices.length && !silent && typeof navigator.hid.requestDevice === 'function') {
        try { devices = await navigator.hid.requestDevice({ filters: [] }); } catch (e) { devices = []; }
      }
      info.hidDevices = (devices || []).map((d) => ({ name: d.productName || HID_VENDORS[d.vendorId] || 'Dispositivo HID', vendor: HID_VENDORS[d.vendorId] || ('0x' + Number(d.vendorId || 0).toString(16)), connected: !!d.opened || true }));
      render();
      try { document.dispatchEvent(new CustomEvent('krea:pen-state', { detail: { penDetected: info.penDetected, hid: info.hidDevices.length } })); } catch (err) {}
    } catch (e) { if (!silent) U.showToast && U.showToast('No se pudo consultar WebHID'); render(); }
  }
  function onPen(e) {
    if (e.pointerType !== 'pen') return;
    if (!info.penDetected) {
      info.penDetected = true; info.penName = e.pointerType;
      try { K.state.penDetected = true; } catch (err) {}
      render();
      try { document.dispatchEvent(new CustomEvent('krea:pen-state', { detail: { penDetected: true } })); } catch (err) {}
      try { U.showToast && U.showToast('Lápiz / tableta gráfica detectada'); } catch (err) {}
    }
  }
  function summary() {
    const parts = [];
    if (info.mobileApp) parts.push('Aplicación móvil Krea');
    parts.push(info.platform === 'pc' ? 'PC / escritorio' : (info.tablet ? 'Tableta' : (info.platform === 'phone' ? 'Teléfono' : info.platform)));
    if (info.penDetected) parts.push('Lápiz / tableta gráfica activa');
    if (info.hidDevices.length) parts.push('HID: ' + Array.from(new Set(info.hidDevices.map((d) => d.vendor + ' ' + d.name))).slice(0, 3).join(', '));
    else if (info.touch) parts.push('Táctil (' + (navigator.maxTouchPoints || 1) + ' puntos)');
    if (!info.penDetected && !info.hidDevices.length) parts.push('Sin lápiz/HID detectado aún');
    return parts.join(' · ');
  }
  function render() {
    const el = $('tabletDetectInfo'); if (el) el.textContent = summary();
    document.documentElement.dataset.inputDevice = info.penDetected ? 'pen' : (info.touch ? 'touch' : 'mouse');
    document.documentElement.dataset.kreaPlatform = info.platform;
  }
  function init() {
    detectPlatform(); render();
    window.addEventListener('pointerdown', onPen, true);
    document.addEventListener('krea:pen', () => { info.penDetected = true; render(); });
    try { if (navigator.hid && navigator.hid.addEventListener) navigator.hid.addEventListener('connect', () => scanHid(true)); } catch (e) {}
    scanHid(true);
    window.addEventListener('resize', () => { detectPlatform(); render(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else setTimeout(init, 0);
  window.KreaTablet = { info, check: () => scanHid(false), summary, refresh: () => { detectPlatform(); render(); } };
})();

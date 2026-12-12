'use strict';
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64e = u => { let s = ''; for (const b of new Uint8Array(u)) s += String.fromCharCode(b); return btoa(s); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const KS = 'ruta-tapa-key';
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const LOCK = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const UNLOCKED = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const SHAKE = [{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(0)' }];

let KEY = null, V = '', D = null, S = [], M0 = 0, OFF = 0, unl = [];
let map = null, me = null, pins = [], mode = 'live', playing = 0, prevClock = [];
let CUR = -1, pushed = false, lastFocus = null, toastT = 0, lastTick = 0, ring = false;
let AC = null;
const lastSt = [];
const BLOB = new Map();

/* ---------- cifrado ---------- */
async function getCfg() {
  const r = await fetch('config.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('config');
  const cfg = await r.json();
  V = encodeURIComponent(cfg.salt.slice(0, 10));
  return cfg;
}
async function derive(pw, cfg) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64d(cfg.salt), iterations: cfg.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
}
async function openBin(url) {
  const r = await fetch(`${url}?v=${V}`);
  if (!r.ok) throw new Error('fetch ' + url);
  const u = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, KEY, u.subarray(12));
}
async function loadData() {
  D = JSON.parse(new TextDecoder().decode(await openBin('datos.bin')));
}
function photo(f) {
  if (!BLOB.has(f)) {
    BLOB.set(f, openBin(f).then(b => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))).catch(e => { BLOB.delete(f); throw e; }));
  }
  return BLOB.get(f);
}
function fillCar(car) {
  if (!car) return;
  for (const img of $$('img[data-src]', car)) {
    photo(img.dataset.src).then(u => { img.src = u; const w = $('.wait', car); if (w) w.remove(); }, () => {});
  }
}

/* ---------- acceso ---------- */
const msg = (t, err) => { const m = $('#msg'); m.textContent = t; m.className = err ? 'err' : ''; };

$('#login').addEventListener('submit', async e => {
  e.preventDefault();
  audio(); // el clic de entrar permite al navegador reproducir el aviso más tarde
  if (!window.crypto || !crypto.subtle) { msg('Este navegador no puede abrir la web. Prueba con Chrome, Safari o Firefox actualizados.', 1); return; }
  const btn = $('#go'); btn.disabled = true; msg('Comprobando…');
  try {
    const cfg = await getCfg();
    KEY = await derive($('#pw').value, cfg);
    await loadData();
    try { sessionStorage.setItem(KS, JSON.stringify({ k: b64e(await crypto.subtle.exportKey('raw', KEY)), s: cfg.salt })); } catch {}
    msg('');
    confetti();
    $('#lock').classList.add('bye');
    await sleep(RM.matches ? 0 : 550);
    start();
  } catch (err) {
    KEY = null;
    msg(err && err.name === 'OperationError' ? 'Contraseña incorrecta.' : 'No se ha podido cargar la web. Revisa la conexión.', 1);
    if (!RM.matches) $('#login').animate(SHAKE, { duration: 420 });
    $('#pw').select();
  } finally { btn.disabled = false; }
});

$('#out').addEventListener('click', () => {
  try { sessionStorage.removeItem(KS); } catch {}
  location.href = location.pathname;
});

(async () => {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KS)); } catch {}
  if (!saved || !saved.k || !window.crypto || !crypto.subtle) { $('#pw').focus(); return; }
  try {
    const cfg = await getCfg();
    if (cfg.salt !== saved.s) throw new Error('nueva versión');
    KEY = await crypto.subtle.importKey('raw', b64d(saved.k), 'AES-GCM', true, ['decrypt']);
    await loadData();
    start();
  } catch {
    KEY = null;
    try { sessionStorage.removeItem(KS); } catch {}
    $('#pw').focus();
  }
})();

/* ---------- efectos ---------- */
function confetti() {
  if (RM.matches) return;
  const box = document.createElement('div');
  box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['#ff4d6d', '#ff9f1c', '#2ee6d6', '#7a5cff', '#ffffff', '#ffd166'];
  for (let i = 0; i < 110; i++) {
    const a = Math.random() * Math.PI * 2, r = 160 + Math.random() * 460, s = document.createElement('i');
    s.style.cssText = `background:${cols[i % cols.length]};--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r + 220}px;--r:${Math.random() * 900 - 450}deg;animation-delay:${Math.random() * .15}s;width:${6 + Math.random() * 8}px;height:${8 + Math.random() * 10}px`;
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2200);
}

function effects() {
  const io = 'IntersectionObserver' in window && !RM.matches
    ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); } }), { threshold: .08 })
    : null;
  $$('#timeline > li').forEach((el, i) => { el.style.transitionDelay = `${150 + i * 55}ms`; });
  $$('.reveal').forEach(el => { if (io) io.observe(el); else el.classList.add('in-view'); });

  const bar = $('#progress'), top = $('.topin');
  let raf = 0;
  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const h = document.documentElement;
      bar.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)})`;
      if (!RM.matches) {
        const y = Math.min(scrollY, 400);
        top.style.transform = `translateY(${y * .3}px)`;
        top.style.opacity = String(Math.max(0, 1 - y / 320));
      }
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ---------- aviso «chu chu» de tren (sintetizado, sin archivos de audio) ---------- */
function audio() {
  if (!AC) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    AC = new C();
  }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function noise(ac, secs) {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * secs), ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function env(g, t, peak, len, att = .05, rel = .14) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + att);
  g.gain.setValueAtTime(peak, Math.max(t + att, t + len - rel));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
}
function whistle(ac, out, nb, t, len) {
  const g = ac.createGain(), lp = ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 2800;
  env(g, t, .16, len);
  g.connect(lp); lp.connect(out);
  for (const fr of [440, 554.37, 659.25, 880]) { // acorde de silbato de vapor
    const o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(fr * .92, t);
    o.frequency.exponentialRampToValueAtTime(fr, t + .1);
    lfo.frequency.value = 5.5; lg.gain.value = fr * .007;
    lfo.connect(lg); lg.connect(o.frequency); o.connect(g);
    o.start(t); o.stop(t + len + .05); lfo.start(t); lfo.stop(t + len + .05);
  }
  const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), ng = ac.createGain();
  s.buffer = nb; bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 1.8;
  env(ng, t, .07, len);
  s.connect(bp); bp.connect(ng); ng.connect(out);
  s.start(t); s.stop(t + len + .05);
}
function trainSound(ac, dest, t0) {
  const out = ac.createGain(), comp = ac.createDynamicsCompressor();
  out.gain.value = 1; out.connect(comp); comp.connect(dest);
  const nb = noise(ac, 1.5);
  [0, .3, .55, .76, .95].forEach((dt, k) => { // chaca-chaca de la locomotora
    const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain(), t = t0 + dt;
    s.buffer = nb; bp.type = 'bandpass'; bp.frequency.value = 700 + k * 90; bp.Q.value = .9;
    env(g, t, .55, .18, .012, .15);
    s.connect(bp); bp.connect(g); g.connect(out);
    s.start(t, Math.random() * .8); s.stop(t + .2);
  });
  whistle(ac, out, nb, t0 + 1.2, .45); // chu…
  whistle(ac, out, nb, t0 + 1.8, 1.0); // …chuuu
  return 2.9;
}
let rang = 0;
function chuchu(vib = true) {
  const ac = audio();
  if (ac) trainSound(ac, ac.destination, ac.currentTime + .05);
  const tocado = !navigator.userActivation || navigator.userActivation.hasBeenActive;
  if (vib && tocado && navigator.vibrate) navigator.vibrate([250, 120, 250, 120, 600]);
  rang++;
}
if (LOCAL) window.rutaTest = { trainSound, rang: () => rang };

function toast(html, ms = 4500) {
  const el = $('#toast');
  el.innerHTML = html;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), ms);
}

/* ---------- tiempo ---------- */
const now = () => Date.now() + OFF;
const pad = n => String(n).padStart(2, '0');
const hm = m => { m = Math.round(m); return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; };
function dur(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  if (d) return `${d} d ${h} h ${m} min`;
  if (h) return `${h} h ${pad(m)} min`;
  return `${pad(m)}:${pad(x)}`;
}
function durShort(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600);
  return d ? `${d} d ${h} h` : dur(ms);
}
function parts(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  return [[Math.floor(s / 86400), 'días'], [Math.floor(s % 86400 / 3600), 'horas'], [Math.floor(s % 3600 / 60), 'min'], [s % 60, 'seg']];
}
const state = (p, t) => t < p.ta ? 'pend' : t < p.tb ? 'now' : 'done';

/* dónde está el grupo en un minuto del día: 45 min en cada bar y 15 para moverse */
function where(m) {
  const L = S.length - 1;
  if (m < S[0].a) return { ll: [S[0].lat, S[0].lng], i: 0, txt: `Aún no hemos empezado. Quedamos en ${S[0].n} a las ${S[0].hora}.` };
  for (let i = 0; i <= L; i++) {
    const p = S[i];
    if (m >= p.a && m < p.b) return { ll: [p.lat, p.lng], i, txt: `Estamos en ${p.n} (parada ${i + 1} de ${S.length}).` };
    if (i < L && m >= p.b && m < S[i + 1].a) {
      const q = S[i + 1], k = (m - p.b) / (q.a - p.b);
      return { ll: [p.lat + (q.lat - p.lat) * k, p.lng + (q.lng - p.lng) * k], i: -1, txt: `De camino a ${q.n}. Llegamos a las ${q.hora}.` };
    }
  }
  return { ll: [S[L].lat, S[L].lng], i: L, txt: `Ruta terminada. Seguimos en ${S[L].n}… o no.` };
}

/* ---------- inicio ---------- */
function start() {
  M0 = Date.parse(D.dia);
  S = D.paradas.map(p => ({ ...p, ta: Date.parse(p.desde), tb: Date.parse(p.hasta), a: (Date.parse(p.desde) - M0) / 6e4, b: (Date.parse(p.hasta) - M0) / 6e4 }));
  // ?ahora=14:20 simula otra hora del domingo, solo al probar la web en local
  const sim = LOCAL && new URLSearchParams(location.search).get('ahora');
  const mm = sim && sim.match(/^(\d{1,2}):(\d{2})$/);
  if (mm) OFF = M0 + (+mm[1] * 60 + +mm[2]) * 6e4 - Date.now();
  unl = S.map(p => now() >= p.ta);
  lastTick = now();

  $('#lock').hidden = true;
  $('#app').hidden = false;
  scrollTo(0, 0);
  document.title = D.titulo;
  $('#hfecha').textContent = `${D.fecha} · València`;
  $('#htit').textContent = D.titulo;

  $('#herocar').outerHTML = carHTML(D.portada, 'hero', 'herocar', false);
  $('#timeline').innerHTML = timelineHTML();
  const names = S.map(p => p.n);
  const run = [...names, ...names].map((n, i) => `<span class="${i % 2 ? '' : 'f'}">${esc(n)}</span><span class="dot">✦</span>`).join('');
  $('#mq').innerHTML = run + run;

  initMap();
  bind();
  effects();
  tick();
  fitAll(); // otra vez, ya con la cuenta atrás dibujada y el recuadro a su altura final
  setInterval(tick, 1000);
  setInterval(rotate, 3000);
  if (unl[0]) fillCar($('#herocar'));
  route();
}

/* ---------- HTML ---------- */
function carHTML(list, cls, id, nav = true) {
  const imgs = list.map((f, j) => `<img data-src="${esc(f)}" alt="" class="${j === 0 ? 'on' : ''}" decoding="async">`).join('');
  const ctr = nav && list.length > 1 ? `<button type="button" class="nav prev" aria-label="Foto anterior">‹</button><button type="button" class="nav next" aria-label="Foto siguiente">›</button><div class="dots">${list.map((_, j) => `<i class="${j === 0 ? 'on' : ''}"></i>`).join('')}</div>` : '';
  return `<div class="car ${cls}"${id ? ` id="${id}"` : ''} data-i="0"><div class="wait">Cargando fotos…</div>${imgs}${ctr}</div>`;
}

function timelineHTML() {
  return S.map((p, i) => {
    const q = S[i + 1];
    const stop = `<li class="tl-stop reveal${i === S.length - 1 ? ' roof' : ''}" id="tl${i}">
      <button type="button" class="tl-card" data-open="${i}">
        <span class="num">${i + 1}</span>
        <span class="tl-main"><span class="tl-time">${esc(p.hora)} – ${esc(p.fin)}</span><b>${esc(p.n)}</b><small>${esc(p.dir)}</small></span>
        <span class="tl-state" id="st${i}"></span>
        <span class="bar" hidden><i></i></span>
      </button></li>`;
    const move = q ? `<li class="tl-move reveal" id="mv${i}"><span class="walker"></span><span class="tl-time">${esc(p.fin)} – ${esc(q.hora)}</span> · ${Math.round(q.a - p.b)} min para movernos${p.andar ? ` (${p.andar.min} min a pie)` : ''}</li>` : '';
    return stop + move;
  }).join('');
}

function tlState(i, t) {
  const p = S[i], st = state(p, t);
  if (st === 'pend') return `${LOCK}<span>en ${durShort(p.ta - t)}</span>`;
  if (st === 'now') return i === S.length - 1 ? '<span class="go">Ahora</span><span>Abrir →</span>' : `<span class="go">Ahora · Abrir →</span><span>quedan ${dur(p.tb - t)}</span>`;
  return '<span>Hecha ✓</span><span class="go">Ver →</span>';
}

function sheetHTML(i) {
  const p = S[i];
  const tel = p.tel ? `<dt>Teléfono</dt><dd><a href="tel:+34${esc(p.tel.replace(/\s/g, ''))}">${esc(p.tel)}</a></dd>` : '';
  return `<article class="bscreen${i === S.length - 1 ? ' roof' : ''}">
  ${carHTML(p.fotos, '', '', true)}
  <div class="bs-in">
    <div class="head"><span class="num">${i + 1}</span><div><h2 id="sheettit">${esc(p.n)}</h2><div class="sub">${esc(p.hora)} – ${esc(p.fin)} · ${esc(p.tipo)}</div></div></div>
    <div class="cd" data-cd></div>
    <p class="stars"><em>★ ${esc(p.estrellas)}</em> · ${Number(p.resenas).toLocaleString('es-ES')} reseñas en Google Maps</p>
    <h4>Especialidades</h4>
    <ul class="tags">${p.esp.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h4>Lo que recomienda la gente</h4>
    <ul class="rec">${p.recomiendan.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p class="temas">Lo más mencionado en las reseñas: ${p.temas.map(([a, n]) => `${esc(a)} (${n})`).join(' · ')}</p>
    <dl><dt>Dirección</dt><dd>${esc(p.dir)}</dd><dt>Domingo</dt><dd>${esc(p.horario)}</dd>${tel}<dt>Sitio fuera</dt><dd>${esc(p.fuera)}</dd></dl>
    <div class="acts">
      <a class="main" href="${esc(p.maps)}" target="_blank" rel="noopener">Fotos del local en Google Maps</a>
      <a class="ghost" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking" target="_blank" rel="noopener">Cómo llegar</a>
      <button type="button" class="ghost" data-map="${i}">Ver en el mapa</button>
    </div>
    <div class="nextup"></div>
  </div>
</article>`;
}

function popupHTML(i) {
  const p = S[i];
  return `<b>${i + 1}. ${esc(p.n)}</b><br>${esc(p.hora)} – ${esc(p.fin)} · ${esc(p.dir)}<br><span class="pcd" data-pp="${i}">${esc(ppText(i, now()))}</span>
    <div class="pact">${unl[i] ? `<button type="button" class="chip sm on" data-open="${i}">Abrir la parada</button>` : `${LOCK}<span>Se abre a las ${esc(p.hora)}</span>`}</div>`;
}
function ppText(i, t) {
  const st = state(S[i], t);
  return st === 'pend' ? `Empieza en ${dur(S[i].ta - t)}` : st === 'now' ? 'Estamos aquí' : 'Parada hecha';
}

/* ---------- pantalla de cada bar (solo a partir de su hora) ---------- */
function route() {
  const m = location.hash.match(/^#parada-(\d+)$/);
  const i = m ? +m[1] - 1 : -1;
  if (i < 0 || !S[i]) { pushed = false; hideSheet(); return; }
  if (!unl[i]) {
    history.replaceState(null, '', location.pathname + location.search);
    pushed = false; hideSheet(); lockedMsg(i);
    return;
  }
  showSheet(i);
}
function go(i) {
  if (!S[i]) return;
  if (!unl[i]) { lockedMsg(i); return; }
  const h = `#parada-${i + 1}`;
  if (location.hash === h) return;
  if (CUR >= 0) location.replace(h);
  else { pushed = true; location.hash = h; }
}
function closeSheet() {
  if (CUR < 0) return;
  if (pushed) { pushed = false; history.back(); }
  else { history.replaceState(null, '', location.pathname + location.search); hideSheet(); }
}
function showSheet(i) {
  const was = CUR, sheet = $('#sheet'), body = $('#sheetbody');
  CUR = i;
  body.innerHTML = sheetHTML(i);
  if (sheet.hidden) {
    lastFocus = document.activeElement;
    sheet.hidden = false;
    document.documentElement.classList.add('noscroll');
  } else if (!RM.matches && was !== i) {
    body.animate([{ opacity: 0, transform: `translateX(${i > was ? 40 : -40}px)` }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  sheet.scrollTop = 0;
  fillCar($('.car', body));
  updSheet(now());
  $('#back').focus({ preventScroll: true });
}
function hideSheet() {
  const sheet = $('#sheet');
  if (sheet.hidden) return;
  sheet.hidden = true;
  $('#sheetbody').innerHTML = '';
  CUR = -1;
  document.documentElement.classList.remove('noscroll');
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}
function updSheet(t) {
  if (CUR < 0) return;
  const i = CUR, p = S[i], L = S.length - 1, st = state(p, t);
  const cd = $('#sheetbody [data-cd]');
  if (cd) {
    cd.className = 'cd' + (st === 'now' ? ' now' : '');
    if (st === 'now') {
      const k = Math.round(100 * (t - p.ta) / (p.tb - p.ta));
      cd.innerHTML = i === L ? '<span>Estamos aquí</span><b>Hasta que el cuerpo aguante</b>' : `<span>Estamos aquí · nos movemos en</span><b>${dur(p.tb - t)}</b><span class="bar"><i style="width:${k}%"></i></span>`;
    } else cd.innerHTML = '<span>Parada hecha</span><b>✓</b>';
  }
  $('#prev').disabled = i === 0;
  $('#next').disabled = !(i < L && unl[i + 1]);
  $('#pos').textContent = `${i + 1} / ${S.length}`;
  const nu = $('#sheetbody .nextup');
  if (!nu) return;
  const q = S[i + 1];
  if (!q) { if (nu.dataset.s !== 'end') { nu.dataset.s = 'end'; nu.innerHTML = '<span>Última parada. ¡Gracias por venir!</span>'; } return; }
  if (unl[i + 1]) {
    if (nu.dataset.s !== 'open') { nu.dataset.s = 'open'; nu.innerHTML = `<span>Siguiente: <b>${esc(q.n)}</b> a las ${esc(q.hora)}</span><button type="button" class="btn sm" data-open="${i + 1}">Ir a la parada ${i + 2} →</button>`; }
  } else {
    if (nu.dataset.s !== 'lock') { nu.dataset.s = 'lock'; nu.innerHTML = `${LOCK}<span>Siguiente parada: <b>${esc(q.n)}</b> a las ${esc(q.hora)}. Se abre <span data-nu></span>.</span>`; }
    $('[data-nu]', nu).textContent = `en ${dur(q.ta - t)}`;
  }
}
function lockedMsg(i) {
  const p = S[i];
  toast(`${LOCK}<span><b>${esc(p.n)}</b> se abre a las ${esc(p.hora)}, en ${dur(p.ta - now())}.</span>`);
  const card = $(`#tl${i} .tl-card`);
  if (card && !RM.matches) card.animate(SHAKE, { duration: 420 });
  if (map && CUR < 0) flyToStop(i);
}
function onUnlock(i) {
  const p = S[i];
  if (i === 0) fillCar($('#herocar'));
  p.fotos.forEach(f => photo(f).catch(() => {}));
  confetti();
  ring = true;
  toast(`<span class="tren" aria-hidden="true">🚂</span><span><b>¡Chu chu!</b> ${i === 0 ? 'Empezamos la ruta en' : 'Llegamos a'} <b>${esc(p.n)}</b>. Su pantalla ya está abierta.</span><button type="button" class="chip sm on" data-open="${i}">Abrir</button>`, 12000);
  if (map && pins[i].isPopupOpen()) pins[i].setPopupContent(popupHTML(i));
}

/* ---------- fotos ---------- */
function show(car, i) {
  const imgs = $$('img', car), n = imgs.length;
  if (!n) return;
  i = (i + n) % n;
  imgs.forEach((im, j) => im.classList.toggle('on', j === i));
  $$('.dots i', car).forEach((d, j) => d.classList.toggle('on', j === i));
  car.dataset.i = i;
}
function rotate() {
  if (document.hidden) return;
  const h = $('#herocar');
  if (unl[0] && h && CUR < 0) show(h, +h.dataset.i + 1);
  const c = CUR >= 0 && $('#sheetbody .car');
  if (c && !c.matches(':hover')) show(c, +c.dataset.i + 1);
}

/* ---------- mapa ---------- */
// hacia dónde sale, junto a cada número, lo que falta para que se abra (r, l, t, b), para que no se pisen
const PIN_LAB = ['r', 't', 'r', 'l', 'l', 'r'];
function pinCounts(t) {
  pins.forEach((pn, i) => {
    const em = pn.getElement() && pn.getElement().querySelector('em');
    if (!em) return;
    if (unl[i]) { em.remove(); return; }
    const txt = durShort(S[i].ta - t);
    if (em.lastChild.textContent !== txt) em.lastChild.textContent = txt;
  });
}
function initMap() {
  if (!window.L) { $('#map').innerHTML = '<div class="mapfail">No se ha podido cargar el mapa. Revisa la conexión y recarga la página.</div>'; return; }
  map = L.map('map', { scrollWheelZoom: false, zoomControl: false });
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const ll = S.map(p => [p.lat, p.lng]);
  L.polyline(ll, { className: 'route-glow', interactive: false }).addTo(map);
  L.polyline(ll, { className: 'route', interactive: false }).addTo(map);
  pins = S.map((p, i) => L.marker([p.lat, p.lng], {
    icon: L.divIcon({ className: 'pin' + (i === S.length - 1 ? ' roof' : ''), html: `<span>${i + 1}</span>${unl[i] ? '' : `<em class="${PIN_LAB[i] || 'r'}">${LOCK}<i></i></em>`}`, iconSize: [36, 36], iconAnchor: [18 - ((p.off && p.off[0]) || 0), 18 - ((p.off && p.off[1]) || 0)] }),
    title: p.n, keyboard: true
  }).addTo(map).bindPopup(() => popupHTML(i), { maxWidth: 260, autoPan: false }));
  me = L.marker(ll[0], { icon: L.divIcon({ className: 'me', html: '<i></i><b>Nosotros</b>', iconSize: [20, 20], iconAnchor: [10, 10] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
  fitAll();
}
function fitAll() {
  if (!map) return;
  const wide = innerWidth > 700, cb = $('.countbox');
  // la ruta queda debajo del recuadro de la cuenta atrás, con sitio a los lados para lo que falta de cada número
  const top = wide && cb ? cb.offsetTop + cb.offsetHeight + 35 : 45;
  map.fitBounds(L.latLngBounds(S.map(p => [p.lat, p.lng])), { paddingTopLeft: [wide ? 110 : 85, top], paddingBottomRight: [wide ? 110 : 85, 35] });
}
function flyToStop(i) {
  if (!map) return;
  // deja la parada a la derecha de la cuenta atrás y con sitio para la ventanita
  const z = 17, wide = innerWidth > 700;
  const c = map.unproject(map.project([S[i].lat, S[i].lng], z).subtract([wide ? 170 : 0, wide ? 90 : 70]), z);
  map.flyTo(c, z, { duration: .8 });
  map.once('moveend', () => pins[i].openPopup());
}
function focusPin(i) {
  if (!map) return;
  $('.stage').scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' });
  flyToStop(i);
}

function setLive(on) {
  mode = on ? 'live' : 'manual';
  $('#now').classList.toggle('on', on);
  if (on) { playing = 0; playUI(false); }
}
function playUI(on) {
  const b = $('#play');
  b.classList.toggle('on', on);
  b.textContent = on ? 'Parar' : 'Reproducir el día';
}
function placeAt(m) {
  const t = $('#t');
  t.value = Math.max(+t.min, Math.min(+t.max, Math.round(m)));
  $('#tlabel').textContent = m >= 0 && m < 1440 ? hm(m) : '--:--';
  const w = where(m);
  $('#where').textContent = (mode === 'live' ? 'Ahora mismo: ' : `A las ${hm(m)}: `) + w.txt;
  if (!map) return;
  me.setLatLng(w.ll);
  pins.forEach((pn, i) => { const el = pn.getElement(); if (el) el.classList.toggle('on', i === w.i); });
}

function bind() {
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]');
    if (o) { e.preventDefault(); go(+o.dataset.open); return; }
    const mp = e.target.closest('[data-map]');
    if (mp) { const i = +mp.dataset.map; closeSheet(); setTimeout(() => focusPin(i), 80); return; }
    const nav = e.target.closest('.car .nav');
    if (nav) { const car = nav.closest('.car'); show(car, +car.dataset.i + (nav.classList.contains('next') ? 1 : -1)); }
  });
  const prime = () => audio(); // el navegador solo deja sonar después de un toque
  addEventListener('pointerdown', prime, { once: true });
  addEventListener('keydown', prime, { once: true });
  $('#back').addEventListener('click', closeSheet);
  $('#prev').addEventListener('click', () => go(CUR - 1));
  $('#next').addEventListener('click', () => go(CUR + 1));
  addEventListener('hashchange', route);
  addEventListener('keydown', e => { if (e.key === 'Escape' && CUR >= 0) closeSheet(); });
  $('#t').addEventListener('input', e => { setLive(false); placeAt(+e.target.value); });
  $('#t').addEventListener('pointerdown', () => { playing = 0; playUI(false); });
  $('#now').addEventListener('click', () => { setLive(true); tick(); fitAll(); });
  $('#play').addEventListener('click', () => {
    if (playing) { playing = 0; playUI(false); return; } // segundo toque: parar
    setLive(false);
    audio();
    // el día pasa en ~24 s y se para ~2 s en cada aviso para que suene el tren
    const L = S.length - 1, from = S[0].a - 15, to = S[L].a + 40, MOVE = 24000, HOLD = 2200, id = ++playing;
    const rate = (to - from) / MOVE, ev = [];
    S.forEach((p, i) => {
      ev.push({ m: p.a, txt: i === 0 ? `Empezamos la ruta en <b>${esc(p.n)}</b>` : `Llegamos a <b>${esc(p.n)}</b>` });
      if (i < L) ev.push({ m: p.b, txt: `Hora de movernos a <b>${esc(S[i + 1].n)}</b>` });
    });
    ev.sort((a, b) => a.m - b.m);
    let m = from, k = 0, last = performance.now(), hold = 0;
    playUI(true);
    fitAll();
    placeAt(m);
    const step = ts => {
      if (id !== playing) return;
      const dt = Math.min(100, ts - last); last = ts;
      if (ts < hold) { requestAnimationFrame(step); return; }
      m = Math.min(to, m + dt * rate);
      if (k < ev.length && m >= ev[k].m) {
        m = ev[k].m;
        chuchu(false);
        toast(`<span class="tren" aria-hidden="true">🚂</span><span><b>${hm(m)} · ¡Chu chu!</b> ${ev[k].txt}.</span>`, HOLD + 500);
        hold = ts + HOLD; k++;
      }
      placeAt(m);
      if (m < to || ts < hold) requestAnimationFrame(step);
      else { playing = 0; playUI(false); }
    };
    requestAnimationFrame(step);
  });
}

/* ---------- cada segundo ---------- */
function clock(label, ms) {
  const lab = $('#clabel');
  if (lab.textContent !== label) lab.textContent = label;
  const el = $('#clock');
  if (ms == null) { el.innerHTML = ''; prevClock = []; return; }
  const p = parts(ms), vis = p[0][0] > 0 ? p : p.slice(1);
  if (el.children.length !== vis.length) {
    el.innerHTML = vis.map(([v, l]) => `<div><b><span>${pad(v)}</span></b><small>${l}</small></div>`).join('');
    prevClock = vis.map(x => x[0]);
    return;
  }
  vis.forEach(([v], j) => {
    if (prevClock[j] === v) return;
    el.children[j].firstElementChild.innerHTML = `<span class="roll">${pad(v)}</span>`;
    prevClock[j] = v;
  });
}

function tick() {
  if (!S.length) return;
  const t = now(), L = S.length - 1;
  S.forEach((p, i) => { if (!unl[i] && t >= p.ta) { unl[i] = true; onUnlock(i); } });
  // fin de los 45 min en un bar: toca moverse
  S.forEach((p, i) => {
    if (i < L && lastTick < p.tb && t >= p.tb && t < S[i + 1].ta) {
      const q = S[i + 1];
      ring = true;
      toast(`<span class="tren" aria-hidden="true">🚂</span><span><b>¡Chu chu!</b> Hora de movernos a <b>${esc(q.n)}</b>. Llegamos a las ${esc(q.hora)}.</span>`, 15000);
    }
  });
  lastTick = t;
  if (ring) { ring = false; chuchu(); }

  /* cabecera y cuenta atrás junto al mapa */
  const cur = S.findIndex(p => t >= p.ta && t < p.tb);
  const nxt = S.findIndex(p => p.ta > t);
  let sub, label, target = null;
  if (t < S[0].ta) { sub = `Primera parada: ${S[0].n} a las ${S[0].hora}.`; label = 'Empezamos en'; target = S[0].ta; }
  else if (cur === L) { sub = `Última parada: ${S[L].n}. A disfrutar del atardecer.`; label = `Estamos en ${S[L].n}`; }
  else if (cur >= 0) { sub = `Estamos en ${S[cur].n}. Siguiente: ${S[cur + 1].n} a las ${S[cur + 1].hora}.`; label = `Nos movemos a ${S[cur + 1].n} en`; target = S[cur].tb; }
  else if (nxt >= 0) { sub = `De camino a ${S[nxt].n}.`; label = `Llegamos a ${S[nxt].n} en`; target = S[nxt].ta; }
  else { sub = 'Ruta completada. ¡Hasta la próxima!'; label = 'Ruta completada'; }
  $('#hsub').textContent = sub;
  clock(label, target == null ? null : target - t);

  /* horario */
  S.forEach((p, i) => {
    const st = state(p, t), li = $(`#tl${i}`);
    if (li) {
      li.classList.toggle('locked', st === 'pend');
      li.classList.toggle('now', st === 'now');
      li.classList.toggle('done', st === 'done');
      const h = tlState(i, t);
      if (lastSt[i] !== h) { $(`#st${i}`).innerHTML = h; lastSt[i] = h; }
      const bar = $('.bar', li);
      bar.hidden = !(st === 'now' && i < L);
      if (!bar.hidden) bar.firstElementChild.style.width = `${Math.round(100 * (t - p.ta) / (p.tb - p.ta))}%`;
    }
    const mv = $(`#mv${i}`);
    if (mv) {
      const q = S[i + 1];
      mv.classList.toggle('now', t >= p.tb && t < q.ta);
      mv.classList.toggle('done', t >= q.ta);
    }
  });

  updSheet(t);
  for (const e of $$('[data-pp]')) e.textContent = ppText(+e.dataset.pp, t);
  if (map) pinCounts(t);
  if (mode === 'live') placeAt((t - M0) / 6e4);
}
}

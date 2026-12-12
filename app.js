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
const LOCK_SVG = '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

let KEY = null, V = '', D = null, S = [], M0 = 0, OFF = 0, UNLOCK = 0, open = false;
let map = null, me = null, pins = [], mode = 'live', playing = 0, prevClock = [];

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

/* ---------- acceso ---------- */
const msg = (t, err) => { const m = $('#msg'); m.textContent = t; m.className = err ? 'err' : ''; };

$('#login').addEventListener('submit', async e => {
  e.preventDefault();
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
    if (!RM.matches) $('#login').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-12px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 420 });
    $('#pw').select();
  } finally { btn.disabled = false; }
});

$('#out').addEventListener('click', () => {
  try { sessionStorage.removeItem(KS); } catch {}
  location.reload();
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
    ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -40px 0px' })
    : null;
  $$('.reveal').forEach((el, i) => { if (io) { if (el.closest('#todo')) el.style.transitionDelay = `${(i % 6) * 70}ms`; io.observe(el); } else el.classList.add('in-view'); });

  const bar = $('#progress'), hin = $('#hin');
  let raf = 0;
  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const h = document.documentElement;
      bar.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)})`;
      if (!RM.matches) {
        const y = Math.min(scrollY, innerHeight);
        hin.style.transform = `translateY(${y * .35}px)`;
        hin.style.opacity = String(Math.max(0, 1 - y / (innerHeight * .75)));
      }
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  for (const c of $$('.stop')) {
    c.addEventListener('transitionend', e => { if (e.target === c && e.propertyName === 'transform' && c.classList.contains('in-view')) c.classList.add('ready'); });
  }
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !RM.matches) {
    for (const c of $$('.stop')) {
      c.addEventListener('pointermove', e => {
        const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.style.setProperty('--ry', `${(x - .5) * 5}deg`);
        c.style.setProperty('--rx', `${(.5 - y) * 4}deg`);
        c.style.setProperty('--mx', `${x * 100}%`);
        c.style.setProperty('--my', `${y * 100}%`);
      });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    }
  }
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
function parts(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  return [[Math.floor(s / 86400), 'días'], [Math.floor(s % 86400 / 3600), 'horas'], [Math.floor(s % 3600 / 60), 'min'], [s % 60, 'seg']];
}
const state = (p, t) => t < p.ta ? 'pend' : t < p.tb ? 'now' : 'done';

function where(m) {
  const L = S.length - 1;
  if (m < S[0].a) return { ll: [S[0].lat, S[0].lng], i: 0, txt: `Aún no hemos empezado. Quedamos en ${S[0].n} a las ${S[0].hora}.` };
  for (let i = 0; i <= L; i++) {
    const p = S[i];
    if (m >= p.a && m < p.b) return { ll: [p.lat, p.lng], i, txt: `Estamos en ${p.n} (parada ${i + 1}).` };
    if (i < L && m >= p.b && m < S[i + 1].a) {
      const q = S[i + 1], w = (p.andar && p.andar.min) || 5, k = Math.min(1, (m - p.b) / w);
      const ll = [p.lat + (q.lat - p.lat) * k, p.lng + (q.lng - p.lng) * k];
      return { ll, i: k < 1 ? -1 : i + 1, txt: k < 1 ? `Andando de ${p.n} a ${q.n}.` : `Llegando a ${q.n}; empezamos a las ${q.hora}.` };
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
  UNLOCK = S[0].ta;
  open = now() >= UNLOCK;

  $('#lock').hidden = true;
  $('#app').hidden = false;
  scrollTo(0, 0);
  document.title = D.titulo;
  $('#hfecha').textContent = `${D.fecha} · València`;
  $('#htit').textContent = D.titulo;

  $('#herocar').outerHTML = carHTML(D.portada, 'hero', 'herocar', false);
  const names = S.map(p => p.n);
  const run = [...names, ...names].map((n, i) => `<span class="${i % 2 ? '' : 'f'}">${esc(n)}</span><span class="dot">✦</span>`).join('');
  $('#mq').innerHTML = run + run;
  $('#pills').innerHTML = S.map((p, i) => `<button type="button" class="pill${i === S.length - 1 ? ' roof' : ''}" data-go="${i}"><span class="num">${i + 1}</span><span><b>${esc(p.hora)} · ${esc(p.n)}</b><small data-pc="${i}"></small></span></button>`).join('');
  $('#stops').innerHTML = S.map(stopHTML).join('');
  $('#todo').innerHTML = D.antes.map(([a, b]) => `<li class="reveal"><b>${esc(a)}</b>${esc(b)}</li>`).join('');
  $('#src').innerHTML = `Horarios de domingo, estrellas, recomendaciones y tiempos a pie sacados de Google Maps el ${esc(D.consultado)}. Las fotos de los locales están en cada ficha de Google Maps. <a href="${esc(D.planb)}" target="_blank" rel="noopener">Plan B: Boatella</a>.`;

  initMap();
  bind();
  effects();
  tick();
  setInterval(tick, 1000);
  setInterval(rotate, 3000);
  if (open) decryptPhotos();
}

/* ---------- HTML ---------- */
function carHTML(list, cls, id, nav = true) {
  const imgs = list.map((f, j) => `<img data-src="${esc(f)}" alt="" class="${j === 0 ? 'on' : ''}" decoding="async">`).join('');
  const ctr = nav && list.length > 1 ? `<button type="button" class="nav prev" aria-label="Foto anterior">‹</button><button type="button" class="nav next" aria-label="Foto siguiente">›</button><div class="dots">${list.map((_, j) => `<i class="${j === 0 ? 'on' : ''}"></i>`).join('')}</div>` : '';
  const lock = open ? '' : cls === 'hero'
    ? `<div class="lockv"><div class="lk">${LOCK_SVG}<b>Fotos a partir de las 12:00 del domingo</b></div></div>`
    : `<div class="lockv"><div class="lk">${LOCK_SVG}<b>Fotos bloqueadas</b><span>Se desbloquean al empezar la ruta</span><em data-lockcd></em></div></div>`;
  return `<div class="car ${cls}${open ? '' : ' locked'}"${id ? ` id="${id}"` : ''} data-i="0"><div class="wait">Cargando fotos…</div>${imgs}${ctr}${lock}</div>`;
}

function stopHTML(p, i) {
  const last = i === S.length - 1, next = S[i + 1];
  const tel = p.tel ? `<dt>Teléfono</dt><dd><a href="tel:+34${esc(p.tel.replace(/\s/g, ''))}">${esc(p.tel)}</a></dd>` : '';
  const walk = next && p.andar ? `<div class="walk">${p.andar.min} min andando (${p.andar.m} m) hasta ${esc(next.n)}</div>` : '';
  return `<article class="stop reveal${last ? ' roof' : ''}" id="p${i}">
  ${carHTML(p.fotos, '', '', true)}
  <div class="info">
    <div class="head"><span class="num">${i + 1}</span><div><h3>${esc(p.n)}</h3><div class="sub">${esc(p.hora)} – ${esc(p.fin)} · ${esc(p.tipo)}</div></div></div>
    <div class="cd" data-cd="${i}"></div>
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
      <button type="button" class="ghost" data-go="${i}">Ver en el mapa</button>
    </div>
  </div>
  ${walk}
</article>`;
}

/* ---------- fotos ---------- */
async function decryptPhotos() {
  const all = [...new Set([...D.portada.slice(0, 3), ...S.flatMap(p => p.fotos.slice(0, 1)), ...D.portada, ...S.flatMap(p => p.fotos)])];
  let k = 0;
  const worker = async () => {
    while (k < all.length) {
      const f = all[k++];
      try {
        const url = URL.createObjectURL(new Blob([await openBin(f)], { type: 'image/jpeg' }));
        for (const img of $$(`img[data-src="${CSS.escape(f)}"]`)) {
          img.src = url;
          const w = img.parentElement.querySelector('.wait');
          if (w) w.remove();
        }
      } catch {}
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

function unlockPhotos() {
  open = true;
  confetti();
  for (const car of $$('.car.locked')) {
    car.classList.add('opening');
    setTimeout(() => { car.classList.remove('locked', 'opening'); const l = $('.lockv', car); if (l) l.remove(); }, RM.matches ? 0 : 900);
  }
  decryptPhotos();
}

function show(car, i) {
  const imgs = $$('img', car), n = imgs.length;
  if (!n) return;
  i = (i + n) % n;
  imgs.forEach((im, j) => im.classList.toggle('on', j === i));
  $$('.dots i', car).forEach((d, j) => d.classList.toggle('on', j === i));
  car.dataset.i = i;
}
function rotate() {
  if (!open || document.hidden) return;
  for (const car of $$('.car:not(.locked)')) {
    if (car.matches(':hover') && !car.classList.contains('hero')) continue;
    show(car, +car.dataset.i + 1);
  }
}

/* ---------- mapa ---------- */
function initMap() {
  if (!window.L) { $('#map').innerHTML = '<div class="mapfail">No se ha podido cargar el mapa. Revisa la conexión y recarga la página.</div>'; return; }
  map = L.map('map', { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const ll = S.map(p => [p.lat, p.lng]);
  L.polyline(ll, { className: 'route-glow', interactive: false }).addTo(map);
  L.polyline(ll, { className: 'route', interactive: false }).addTo(map);
  pins = S.map((p, i) => L.marker([p.lat, p.lng], {
    icon: L.divIcon({ className: 'pin' + (i === S.length - 1 ? ' roof' : ''), html: `<span>${i + 1}</span>`, iconSize: [36, 36], iconAnchor: [18 - ((p.off && p.off[0]) || 0), 18 - ((p.off && p.off[1]) || 0)] }),
    title: p.n, keyboard: true
  }).addTo(map).bindPopup(`<b>${i + 1}. ${esc(p.n)}</b><br>${esc(p.hora)} – ${esc(p.fin)} · ${esc(p.dir)}<br><span class="pcd" data-pp="${i}"></span><br><a href="#p${i}">Ver la parada</a>`));
  me = L.marker(ll[0], { icon: L.divIcon({ className: 'me', html: '<i></i><b>Nosotros</b>', iconSize: [20, 20], iconAnchor: [10, 10] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
  map.fitBounds(L.latLngBounds(ll), { padding: [44, 44] });
  map.on('popupopen', tick);
}

function setLive(on) {
  mode = on ? 'live' : 'manual';
  $('#now').classList.toggle('on', on);
  if (on) playing = 0;
}

function placeAt(m, follow) {
  const t = $('#t');
  t.value = Math.max(+t.min, Math.min(+t.max, Math.round(m)));
  $('#tlabel').textContent = hm(((m % 1440) + 1440) % 1440);
  const w = where(m);
  $('#where').textContent = (mode === 'live' ? 'Ahora mismo: ' : `A las ${hm(m)}: `) + w.txt;
  if (!map) return;
  me.setLatLng(w.ll);
  pins.forEach((pn, i) => { const el = pn.getElement(); if (el) el.classList.toggle('on', i === w.i); });
  if (follow) map.panTo(w.ll, { animate: true });
}

function focusStop(i) {
  setLive(false);
  placeAt(S[i].a + 10, false);
  if (map) { map.flyTo([S[i].lat, S[i].lng], 17, { duration: .8 }); pins[i].openPopup(); }
  $('#mapa').scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth' });
}

function bind() {
  document.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go) { focusStop(+go.dataset.go); return; }
    const nav = e.target.closest('.car .nav');
    if (nav) { const car = nav.closest('.car'); show(car, +car.dataset.i + (nav.classList.contains('next') ? 1 : -1)); }
  });
  $('#t').addEventListener('input', e => { setLive(false); placeAt(+e.target.value, false); });
  $('#t').addEventListener('pointerdown', () => { playing = 0; });
  $('#now').addEventListener('click', () => { setLive(true); tick(); if (map) map.fitBounds(L.latLngBounds(S.map(p => [p.lat, p.lng])), { padding: [44, 44] }); });
  $('#play').addEventListener('click', () => {
    setLive(false);
    const t0 = performance.now(), from = S[0].a - 15, to = S[S.length - 1].a + 40, len = 24000, id = ++playing;
    if (map) map.fitBounds(L.latLngBounds(S.map(p => [p.lat, p.lng])), { padding: [44, 44] });
    const step = ts => {
      if (id !== playing) return;
      const k = Math.min(1, (ts - t0) / len);
      placeAt(from + (to - from) * k, false);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------- cada segundo ---------- */
function clock(ms) {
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
  if (!open && t >= UNLOCK) unlockPhotos();
  if (!open) for (const e of $$('[data-lockcd]')) e.textContent = `en ${dur(UNLOCK - t)}`;

  const cur = S.findIndex(p => state(p, t) === 'now');
  const nxt = S.findIndex(p => p.ta > t);
  let sub;
  if (t < S[0].ta) sub = `Faltan para empezar en ${S[0].n} a las ${S[0].hora}.`;
  else if (cur === L) sub = `Última parada: ${S[L].n}. Disfrutad del atardecer.`;
  else if (cur >= 0) sub = `Ahora en ${S[cur].n}. Siguiente: ${S[nxt].n} a las ${S[nxt].hora}.`;
  else if (nxt >= 0) sub = `De camino a ${S[nxt].n}, que empieza a las ${S[nxt].hora}.`;
  else sub = 'Ruta completada. ¡Hasta la próxima!';
  $('#hsub').textContent = sub;
  clock(nxt >= 0 ? S[nxt].ta - t : null);

  S.forEach((p, i) => {
    const st = state(p, t), last = i === L;
    const pc = $(`[data-pc="${i}"]`);
    if (pc) {
      pc.textContent = st === 'pend' ? `en ${dur(p.ta - t)}` : st === 'now' ? (last ? 'aquí ahora' : `aquí · quedan ${dur(p.tb - t)}`) : 'hecho';
      pc.closest('.pill').className = `pill ${st}${last ? ' roof' : ''}`;
    }
    const card = $(`#p${i}`);
    if (card) card.classList.toggle('live', st === 'now');
    const cd = $(`[data-cd="${i}"]`);
    if (cd) {
      cd.className = 'cd' + (st === 'now' ? ' now' : '');
      if (st === 'pend') cd.innerHTML = `<span>Empieza en</span><b>${dur(p.ta - t)}</b>`;
      else if (st === 'now') {
        const k = Math.round(100 * (t - p.ta) / (p.tb - p.ta));
        cd.innerHTML = last ? '<span>Estamos aquí</span><b>Hasta que el cuerpo aguante</b>' : `<span>Estamos aquí · quedan</span><b>${dur(p.tb - t)}</b><div class="bar"><i style="width:${k}%"></i></div>`;
      } else cd.innerHTML = '<span>Parada hecha</span><b>✓</b>';
    }
    const pp = $(`[data-pp="${i}"]`);
    if (pp) pp.textContent = st === 'pend' ? `Empieza en ${dur(p.ta - t)}` : st === 'now' ? 'Estamos aquí' : 'Parada hecha';
  });

  if (mode === 'live') placeAt((t - M0) / 6e4, false);
}
}

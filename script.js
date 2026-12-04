/* CampusPulse AI v2 — Arduino expected to send lines:  smoke,temp,flame,gas   e.g. 18,29.4,0,42  (gas = kitchen MQ-2 / LPG; 4th value optional) */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ld = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d } catch (e) { return d } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} };

const DEF = {
  smokeWarn: 150,
  smokeCrit: 300,
  gasWarn: 150,
  gasCrit: 300,
  tempWarn: 40,
  tempCrit: 55,
  alertSecs: 60,
  logEvery: 5,
  baud: 9600,
  sound: true
};
let cfg = { ...DEF, ...ld('cp_cfg', {}) };
let hist = ld('cp_hist', []);     // {t,s,c,f,r}
let alerts = ld('cp_alerts', []); // {id,t,type,sev,msg,ack}
let events = ld('cp_ev', []);     // {t,msg,col}
const live = [];                  // in-memory, last hour
const RANK = { SAFE: 0, WARNING: 1, CRITICAL: 2 };
const COL = { SAFE: 'var(--ok)', WARNING: 'var(--warn)', CRITICAL: 'var(--bad)' };
const st = { s: null, c: null, f: 0, g: null, r: 0, last: 0, n: 0, ng: 0, min: { s: 1e9, c: 1e9, g: 1e9 }, max: { s: -1e9, c: -1e9, g: -1e9 }, sum: { s: 0, c: 0, g: 0 } };
let latch = { lvl: 'SAFE', until: 0, rank: 0, silenced: false };
let test = 0, muted = false, lastLog = 0, liveMin = 5, tickN = 0;

/* ---------- logic ---------- */
function risk(s, c, f, g) {
  if (f) return 100;

  const smokeScore = Math.min(s / cfg.smokeCrit, 1) * 60;
  const gasScore = Math.min(s / cfg.gasCrit, 1) * 80;
  const tempScore = Math.min(
    Math.max(c - 25, 0) / (cfg.tempCrit - 25), 1
  ) * 40;

  return Math.round(Math.max(smokeScore + tempScore, gasScore));
}
function level(s, c, f, g) {
  if (
    f ||
    s >= cfg.smokeCrit ||
    s >= cfg.gasCrit ||
    c >= cfg.tempCrit
  ) return 'CRITICAL';

  if (
    s >= cfg.smokeWarn ||
    s >= cfg.gasWarn ||
    c >= cfg.tempWarn
  ) return 'WARNING';

  return 'SAFE';
}
const fmtT = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtDT = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function ev(msg, col) {
  events.unshift({ t: Date.now(), msg, col: col || 'var(--ok)' });
  if (events.length > 30) events.length = 30;
  sv('cp_ev', events); renderEvents();
}
function newAlert(L, s, c, f, g) {
  const why = [];

  if (f) why.push('Flame detected');
  if (s >= cfg.smokeWarn) why.push('Smoke level: ' + Math.round(s) + ' ADC');
  if (c >= cfg.tempWarn) why.push('Temperature: ' + c.toFixed(1) + ' °C');

  const type = f ? 'Flame' :
    (s >= cfg.smokeWarn && c >= cfg.tempWarn) ? 'Smoke + Heat' :
    s >= cfg.smokeWarn ? 'Smoke' : 'Temperature';

  alerts.unshift({
    id: Date.now(),
    t: Date.now(),
    type,
    sev: L,
    msg: why.join(', '),
    ack: false
  });

  if (alerts.length > 500) alerts.length = 500;

  sv('cp_alerts', alerts);
  ev(L + ': ' + why.join(', '), COL[L]);
  renderAlerts();
}

function process(s, c, f, raw, g) {
  if (!connected) return;   // dashboard only acts while the Arduino is connected
  g = (g === undefined || g === null || isNaN(g)) ? null : g;
  const now = Date.now();
  if (test > now) { s = Math.max(s, 350); c = Math.max(c, 58); f = 1; }
  st.s = s; st.c = c; st.f = f; st.g = g; st.last = now; st.n++;
  if (g !== null) { st.ng++; st.min.g = Math.min(st.min.g, g); st.max.g = Math.max(st.max.g, g); st.sum.g += g; }
  st.min.s = Math.min(st.min.s, s); st.max.s = Math.max(st.max.s, s); st.sum.s += s;
  st.min.c = Math.min(st.min.c, c); st.max.c = Math.max(st.max.c, c); st.sum.c += c;
  st.r = risk(s, c, f, g);
  const L = level(s, c, f, g);
  if (latch.until <= now) { latch.lvl = 'SAFE'; latch.rank = 0; }
  if (L !== 'SAFE') {
    if (RANK[L] > latch.rank) { newAlert(L, s, c, f, g); latch.lvl = L; latch.rank = RANK[L]; latch.silenced = false; }
    latch.until = now + cfg.alertSecs * 1000;   // alert is held for the configured duration
  }
  live.push({ t: now, s, c, f, g });
  if (live.length > 3600) live.shift();
  if (test <= now && now - lastLog >= cfg.logEvery * 1000) {
    hist.push({ t: now, s: Math.round(s), c: +c.toFixed(1), f, g: g == null ? null : Math.round(g), r: st.r }); lastLog = now;
    if (hist.length > 8000) hist.splice(0, hist.length - 8000);
  }
  if (raw !== undefined) $('#raw').textContent = fmtT(now) + '  ' + raw + '\n' + $('#raw').textContent.split('\n').slice(0, 7).join('\n').replace(/^Waiting.*$/, '');
  render();
}

/* ---------- rendering ---------- */
function setCard(id, col, v, sub, vEl, sEl) {
  $(id).style.setProperty('--c', col); $(vEl).textContent = v; $(sEl).textContent = sub;
}
function render() {
  const has = st.s !== null, s = st.s, c = st.c, f = st.f;
  const sl = has ? (s >= cfg.smokeCrit ? 'CRITICAL' : s >= cfg.smokeWarn ? 'WARNING' : 'SAFE') : null;
  const tl = has ? (c >= cfg.tempCrit ? 'CRITICAL' : c >= cfg.tempWarn ? 'WARNING' : 'SAFE') : null;
  const lab = l => l === 'SAFE' ? '✔ Normal' : l === 'WARNING' ? '⚠ Warning' : '🚨 Critical';
  setCard('#cSmoke', has ? COL[sl] : 'var(--mut)', has ? Math.round(s) + ' ADC' : '--', has ? lab(sl) : 'No data', '#vSmoke', '#sSmoke');
  setCard('#cFlame', has ? (f ? COL.CRITICAL : COL.SAFE) : 'var(--mut)', has ? (f ? 'FLAME!' : 'No Flame') : '--', has ? (f ? '🚨 Danger' : '✔ Safe') : 'No data', '#vFlame', '#sFlame');
  setCard('#cTemp', has ? COL[tl] : 'var(--mut)', has ? c.toFixed(1) + ' °C' : '--', has ? lab(tl) : 'No data', '#vTemp', '#sTemp');
  const gl = has
  ? (s >= cfg.gasCrit ? 'CRITICAL' : s >= cfg.gasWarn ? 'WARNING' : 'SAFE')
  : null;

setCard(
  '#cGas',
  gl ? COL[gl] : 'var(--mut)',
  gl ? Math.round(s) + ' ADC' : '--',
  gl === 'SAFE' ? '✔ No elevated response' :
  gl === 'WARNING' ? '⚠ Possible smoke / gas hazard' :
  gl === 'CRITICAL' ? '🚨 High smoke / gas response' : 'No data',
  '#vGas',
  '#sGas'
);
  const rl = st.r > 60 ? 'CRITICAL' : st.r > 30 ? 'WARNING' : 'SAFE';
  setCard('#cRisk', has ? COL[rl] : 'var(--mut)', has ? st.r + '%' : '--', has ? (rl === 'SAFE' ? 'Low Risk' : rl === 'WARNING' ? 'Medium Risk' : 'High Risk') : 'No data', '#vRisk', '#sRisk');
  // readings view
  const rd = (id, l, big, fill) => { $(id).style.setProperty('--c', l ? COL[l] : 'var(--mut)'); };
  rd('#rSmoke', sl); rd('#rTemp', tl); rd('#rFlame', has ? (f ? 'CRITICAL' : 'SAFE') : null); rd('#rGas', gl);
 $('#rGasV').textContent = has ? Math.round(s) + ' ADC' : '--';
$('#rGasF').style.width = has ? Math.min(s / 10, 100) + '%' : '0';

if (has) {
  $('#rGasMin').textContent = Math.round(st.min.s);
  $('#rGasMax').textContent = Math.round(st.max.s);
  $('#rGasAvg').textContent = Math.round(st.sum.s / st.n);
}
  $('#rSmokeV').textContent = has ? Math.round(s) + ' ADC' : '--'; $('#rSmokeF').style.width = has ? Math.min(s / 10, 100) + '%' : '0';
  $('#rTempV').textContent = has ? c.toFixed(1) + ' °C' : '--'; $('#rTempF').style.width = has ? Math.min(c, 100) + '%' : '0';
  $('#rFlameV').textContent = has ? (f ? 'FLAME' : 'None') : '--'; $('#rFlameS').textContent = has ? (f ? '🚨 Flame detected!' : '✔ No flame detected') : 'No data';
  if (has) {
    $('#rSmokeMin').textContent = Math.round(st.min.s); $('#rSmokeMax').textContent = Math.round(st.max.s); $('#rSmokeAvg').textContent = Math.round(st.sum.s / st.n);
    $('#rTempMin').textContent = st.min.c.toFixed(1); $('#rTempMax').textContent = st.max.c.toFixed(1); $('#rTempAvg').textContent = (st.sum.c / st.n).toFixed(1);
    $('#rN').textContent = st.n; $('#rLast').textContent = fmtT(st.last);
  }
  renderBanner();
  if (!$('#v-dashboard').hidden) drawLive();
}
function renderBanner() {
  const now = Date.now(), active = latch.until > now, b = $('#banner');
  if (!connected) {
    b.className = 'panel banner off'; $('#bIcon').textContent = '🔌'; $('#bTitle').textContent = 'Monitoring OFFLINE';
    $('#bText').textContent = 'Connect the Arduino with the USB cable, then click “Connect Arduino (USB)” to start monitoring.';
    $('#bCount').hidden = true; $('#btnAck').hidden = true;
    const n = alerts.filter(a => !a.ack).length; $('#alertBadge').hidden = !n; $('#alertBadge').textContent = n;
    return;
  }
  const L = active ? latch.lvl : 'SAFE';
  const cur = st.s === null ? null : level(st.s, st.c, st.f, st.g);
  const gasNow = st.g != null && st.g >= cfg.gasWarn && !st.f;
  b.className = 'panel banner ' + (L === 'SAFE' ? 'safe' : L === 'WARNING' ? 'warn' : 'crit') + (latch.silenced ? ' silenced' : '');
  $('#bIcon').textContent = L === 'SAFE' ? '✅' : L === 'WARNING' ? '⚠️' : '🚨';
  $('#bTitle').textContent = 'System Status: ' + L;
  $('#bText').textContent = L === 'SAFE'
    ? (st.s === null ? 'Waiting for sensor data… connect the Arduino.' : 'All parameters are within normal range.')
    : (cur === 'SAFE' ? 'Readings are back to normal — alert is being held for the set duration.'
      : gasNow ? (L === 'CRITICAL' ? 'LPG GAS LEAK! Turn off the gas supply, avoid flames and electrical switches, ventilate and evacuate.' : 'Gas level rising in the kitchen. Check for leaks and ventilate.')
      : L === 'CRITICAL' ? 'FIRE RISK! Evacuate the classroom and alert emergency services.' : 'Elevated readings detected. Check the classroom.');
  $('#bCount').hidden = !active; $('#btnAck').hidden = !active;
  if (active) $('#bCount').textContent = '⏱ ' + Math.ceil((latch.until - now) / 1000) + 's';
  const open = alerts.filter(a => !a.ack).length;
  $('#alertBadge').hidden = !open; $('#alertBadge').textContent = open;
}
function renderEvents() {
  $('#evList').innerHTML = events.slice(0, 6).map(e => `<li><span>${fmtT(e.t)}</span><b style="color:${e.col}">●</b> ${e.msg}</li>`).join('') || '<li class="mut">No events yet.</li>';
}
function renderAlerts() {
  $('#aBody').innerHTML = alerts.map(a => `<tr><td>${fmtDT(a.t)}</td><td>${a.type}</td><td><span class="sev ${a.sev}">${a.sev}</span></td><td>${a.msg}</td>
    <td class="${a.ack ? 'st-ok' : 'st-no'}">${a.ack ? 'Acknowledged' : 'Unacknowledged'}</td><td>${a.ack ? '' : `<button class="btn small" data-ack="${a.id}">Acknowledge</button>`}</td></tr>`).join('')
    || '<tr><td colspan="6" class="mut">No alerts recorded.</td></tr>';
  renderBanner();
}

/* ---------- charts ---------- */
function chart(cv, d) {
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  cv.width = w * dpr; cv.height = h * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); x.clearRect(0, 0, w, h);
  const Lm = 42, Rm = 34, Tm = 8, Bm = 22, pw = w - Lm - Rm, ph = h - Tm - Bm;
  x.font = '11px sans-serif'; x.strokeStyle = '#1b2a4a'; x.fillStyle = '#8da0c4'; x.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = Tm + ph * i / 4; x.beginPath(); x.moveTo(Lm, y); x.lineTo(w - Rm, y); x.stroke();
    x.textAlign = 'right'; x.fillText(Math.round(1000 * (1 - i / 4)), Lm - 4, y + 4);
    x.textAlign = 'left'; x.fillText(Math.round(100 * (1 - i / 4)), w - Rm + 4, y + 4);
  }
  if (d.length < 2) { x.textAlign = 'center'; x.fillText('No data yet — connect the Arduino', w / 2, h / 2); return; }
  if (d.length > 700) { const k = Math.ceil(d.length / 700); d = d.filter((_, i) => i % k === 0); }
  const t0 = d[0].t, t1 = d[d.length - 1].t, X = t => Lm + pw * (t - t0) / Math.max(t1 - t0, 1);
  x.textAlign = 'center';
  for (let i = 0; i <= 4; i++) x.fillText(new Date(t0 + (t1 - t0) * i / 4).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), Lm + pw * i / 4, h - 6);
  x.fillStyle = 'rgba(255,59,78,.35)'; d.forEach(p => { if (p.f) x.fillRect(X(p.t) - 1, Tm, 3, ph) });
  const line = (key, col, max) => {
    x.strokeStyle = col; x.lineWidth = 2; x.beginPath();
    let on = false;
    d.forEach(p => { if (p[key] == null) { on = false; return; } const Y = Tm + ph * (1 - Math.min(p[key], max) / max); on ? x.lineTo(X(p.t), Y) : x.moveTo(X(p.t), Y); on = true; });
    x.stroke();
  };
  line('s', '#2d8cff', 1000);
line('c', '#ff9a1f', 100);
}
function drawLive() { chart($('#liveChart'), live.filter(p => p.t > Date.now() - liveMin * 60000)); }

/* ---------- history ---------- */
function histRange() { const h = +$('#hRange').value; return h ? hist.filter(p => p.t > Date.now() - h * 3600000) : hist; }
function renderHistory() {
  const d = histRange();
  chart($('#histChart'), d);

  const stat = (lbl, v) =>
    `<div class="panel card" style="--c:var(--blue)">
      <small>${lbl}</small><b>${v}</b>
    </div>`;

  if (d.length) {
    const S = d.map(p => p.s);
    const C = d.map(p => p.c);

    $('#hStats').innerHTML =
      stat('Samples', d.length) +
      stat('MQ-2 Max / Avg',
        Math.max(...S) + ' / ' +
        Math.round(S.reduce((a, b) => a + b) / S.length) + ' ADC') +
      stat('Temp Max / Avg',
        Math.max(...C).toFixed(1) + ' / ' +
        (C.reduce((a, b) => a + b) / C.length).toFixed(1) + ' °C') +
      stat('Flame Events', d.filter(p => p.f).length);
  } else {
    $('#hStats').innerHTML = stat('Samples', 0);
  }

  $('#hBody').innerHTML =
    d.slice(-100).reverse().map(p =>
      `<tr>
        <td>${fmtDT(p.t)}</td>
        <td>${p.s} ADC</td>
        <td>${p.c} °C</td>
        <td>${p.f ? '🔥 Yes' : 'No'}</td>
        <td>${p.r}%</td>
      </tr>`
    ).join('') ||
    '<tr><td colspan="5" class="mut">No saved readings in this range.</td></tr>';
}
$('#hRange').onchange = renderHistory;
$('#btnCsv').onclick = () => {
const rows = ['time,mq2_raw_adc,temp_c,flame,risk', ...histRange().map(p => [new Date(p.t).toISOString(), p.s, p.c, p.f, p.r].join(','))];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
  a.download = 'campuspulse_history.csv'; a.click();
};
$('#btnClearH').onclick = () => { if (confirm('Delete all saved history?')) { hist = []; sv('cp_hist', hist); renderHistory(); } };

/* ---------- alerts actions ---------- */
function ackAll() { alerts.forEach(a => a.ack = true); sv('cp_alerts', alerts); latch.silenced = true; if (st.s !== null && level(st.s, st.c, st.f, st.g) === 'SAFE') latch.until = 0; renderAlerts(); }
$('#btnAck').onclick = ackAll; $('#btnAckAll').onclick = ackAll;
$('#btnClearA').onclick = () => { if (confirm('Clear all alerts?')) { alerts = []; sv('cp_alerts', alerts); renderAlerts(); } };
$('#aBody').onclick = e => { const id = e.target.dataset.ack; if (id) { const a = alerts.find(x => x.id == id); if (a) a.ack = true; sv('cp_alerts', alerts); renderAlerts(); } };

/* ---------- controls ---------- */
$('#btnTest').onclick = () => { initAudio(); test = Date.now() + 5000; ev('Test alert triggered', 'var(--warn)'); if (st.s === null) process(20, 28, 0); else process(st.s, st.c, st.f, undefined, st.g); };
$('#btnMute').onclick = e => { muted = !muted; e.target.textContent = muted ? '🔔 Unmute Alarm' : '🔕 Mute Alarm'; ev(muted ? 'Alarm muted' : 'Alarm unmuted', 'var(--warn)'); };
$('#btnRefresh').onclick = () => { render(); renderEvents(); };
$('#liveTabs').onclick = e => { if (e.target.dataset.m) { liveMin = +e.target.dataset.m; $$('#liveTabs button').forEach(b => b.classList.toggle('on', b === e.target)); drawLive(); } };

/* ---------- settings ---------- */
const FIELDS = ['smokeWarn', 'smokeCrit', 'tempWarn', 'tempCrit', 'gasWarn', 'gasCrit', 'alertSecs', 'logEvery', 'baud'];
function loadForm() {
  FIELDS.forEach(k => $('#' + k).value = cfg[k]); $('#sound').checked = cfg.sound;
  $('#iSW').textContent = '≥ ' + cfg.smokeWarn; $('#iSC').textContent = '≥ ' + cfg.smokeCrit;
  $('#iTW').textContent = '≥ ' + cfg.tempWarn; $('#iTC').textContent = '≥ ' + cfg.tempCrit;
  $('#iGW').textContent = '≥ ' + cfg.gasWarn;
  $('#iGC').textContent = '≥ ' + cfg.gasCrit;
  const m = (id, v, max) => $(id).style.left = Math.min(v / max * 100, 100) + '%';
  m('#mkSmokeW', cfg.smokeWarn, 1000); m('#mkSmokeC', cfg.smokeCrit, 1000); m('#mkTempW', cfg.tempWarn, 100); m('#mkTempC', cfg.tempCrit, 100); m('#mkGasW', cfg.gasWarn, 1000); m('#mkGasC', cfg.gasCrit, 1000);
}
$('#btnSave').onclick = () => {
  const n = {}; for (const k of FIELDS) { n[k] = +$('#' + k).value; if (!(n[k] > 0)) { $('#saved').textContent = '❌ Invalid value in ' + k; return; } }
  if (n.smokeWarn >= n.smokeCrit || n.tempWarn >= n.tempCrit || n.gasWarn >= n.gasCrit) { $('#saved').textContent = '❌ Warning must be lower than critical'; return; }
  cfg = { ...cfg, ...n, sound: $('#sound').checked };
  sv('cp_cfg', cfg); loadForm(); updateChips(); $('#saved').textContent = '✔ Saved'; setTimeout(() => $('#saved').textContent = '', 2500);
};
$('#btnReset').onclick = () => { cfg = { ...DEF }; sv('cp_cfg', cfg); loadForm(); updateChips(); $('#saved').textContent = 'Defaults restored'; };

/* ---------- audio ---------- */
let ac;
function initAudio() { try { ac = ac || new AudioContext(); ac.resume(); } catch (e) {} }
function beep(freq) {
  try { initAudio(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq; g.gain.value = .08; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + .25); } catch (e) {}
}

/* ---------- Arduino (Web Serial) ---------- */
let port, reader, connected = false, closing = false;
function parseLine(l) {
  const p = l.split(',').map(Number);

  // Arduino: Temperature, Smoke, Flame, Emergency
  if (
    p.length === 4 &&
    p.every(Number.isFinite) &&
    (p[2] === 0 || p[2] === 1) &&
    (p[3] === 0 || p[3] === 1)
  ) {
    const tempF = p[0];
    const smokeRaw = p[1];
    const flameDetected = p[2];
    const emergency = p[3];

    // Dashboard workaround: assume first value is Fahrenheit
    const tempC = (tempF - 32) * 5 / 9;

    process(smokeRaw, tempC, flameDetected, l, null);

  } else if (l) {
    $('#raw').textContent =
      fmtT(Date.now()) + ' (ignored) ' + l + '\n' +
      $('#raw').textContent;
  }
}
async function connect(p) {
  if (!('serial' in navigator)) { alert('Web Serial is not supported. Use Chrome or Edge on a computer.'); return; }
  try {
    initAudio();
    port = p || await navigator.serial.requestPort();
    await port.open({ baudRate: +cfg.baud });
    closing = false; connected = true; resetLive(); updateChips(); ev('Arduino connected');
    readLoop();
  } catch (e) { ev('Connect failed: ' + e.message, 'var(--bad)'); alert('Could not open the port.\nClose the Arduino Serial Monitor and try again.\n\n' + e.message); }
}
function resetLive() {
  Object.assign(st, { s: null, c: null, f: 0, g: null, r: 0, last: 0, n: 0, ng: 0, min: { s: 1e9, c: 1e9, g: 1e9 }, max: { s: -1e9, c: -1e9, g: -1e9 }, sum: { s: 0, c: 0, g: 0 } });
  live.length = 0; latch.until = 0; latch.lvl = 'SAFE'; latch.rank = 0; latch.silenced = false; test = 0; lastLog = 0;
  ['rSmokeMin', 'rSmokeAvg', 'rSmokeMax', 'rTempMin', 'rTempAvg', 'rTempMax', 'rGasMin', 'rGasAvg', 'rGasMax', 'rLast'].forEach(id => $('#' + id).textContent = '--');
  $('#rN').textContent = '0';$('#raw').textContent = 'Waiting for data… (format: temperature,smoke,flame,emergency)';
  render();
}
async function readLoop() {
  const dec = new TextDecoder(); let buf = '';
  try {
    while (port.readable && !closing) {
      reader = port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read(); if (done) break;
          buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n')) >= 0) { parseLine(buf.slice(0, i).trim()); buf = buf.slice(i + 1); }
        }
      } finally { reader.releaseLock(); }
    }
  } catch (e) { ev('Serial error: ' + e.message, 'var(--bad)'); }
  try { await port.close(); } catch (e) {}
  connected = false; resetLive(); updateChips(); ev('Arduino disconnected — monitoring stopped', 'var(--warn)');
}
$('#btnConn').onclick = async () => { if (connected) { closing = true; try { await reader.cancel(); } catch (e) {} } else connect(); };
if ('serial' in navigator) {
  navigator.serial.addEventListener('disconnect', () => { closing = true; try { reader && reader.cancel(); } catch (e) {} });
  navigator.serial.getPorts().then(ps => { if (ps.length) connect(ps[0]); }).catch(() => {}); // auto-reconnect to a previously allowed port
}
function updateChips() {
  const fresh = connected && Date.now() - st.last < 5000, c = $('#chipLive');
  if (fresh) { c.className = 'chip'; c.textContent = '● Live Monitoring'; }
  else if (connected) { c.className = 'chip demo'; c.textContent = '● Waiting for data…'; }
  else { c.className = 'chip off'; c.textContent = '● Offline – connect Arduino'; }
  $('#chipUsb').className = 'chip' + (connected ? '' : ' off'); $('#chipUsb').textContent = connected ? '🔌 Arduino Connected (USB)' : '🔌 Arduino: Not connected';
  $('#btnConn').textContent = connected ? 'Disconnect' : 'Connect Arduino (USB)';
  ['#btnTest', '#btnMute', '#btnAck', '#btnAckAll'].forEach(id => $(id).disabled = !connected && id === '#btnTest');
}

/* ---------- navigation ---------- */
function show(v) {
  if (!$('#v-' + v)) v = 'dashboard';
  $$('.view').forEach(s => s.hidden = s.id !== 'v-' + v);
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  if (v === 'dashboard') drawLive(); if (v === 'history') renderHistory(); if (v === 'alerts') renderAlerts(); if (v === 'settings') loadForm();
}
$$('#nav a').forEach(a => a.onclick = () => show(a.dataset.v));
$$('[data-go]').forEach(a => a.onclick = () => show(a.dataset.go));
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
window.addEventListener('resize', () => { drawLive(); if (!$('#v-history').hidden) renderHistory(); });

/* ---------- timers ---------- */
setInterval(() => {   // twice per second
  tickN++;
  $('#clock').innerHTML = new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) + '<br>' + new Date().toLocaleTimeString();
  renderBanner(); updateChips();
  const now = Date.now(), active = latch.until > now;
  if (active && !latch.silenced && !muted && cfg.sound) {      // sound keeps repeating for the whole alert duration
    if (latch.lvl === 'CRITICAL' && tickN % 2 === 0) beep(880);
    if (latch.lvl === 'WARNING' && tickN % 6 === 0) beep(520);
  }
}, 500);
setInterval(() => { sv('cp_hist', hist); }, 30000);
window.addEventListener('beforeunload', () => sv('cp_hist', hist));

/* ---------- init ---------- */
loadForm(); renderEvents(); renderAlerts(); updateChips();
show(location.hash.slice(1) || 'dashboard');

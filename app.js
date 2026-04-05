// ── Daily Tracker — app.js ────────────────────────────────────────────────────

const STORAGE_KEY   = 'dt_blocks_v1';
const STREAK_KEY    = 'dt_streak';
const LAST_DATE_KEY = 'dt_lastDate';

const HOUR_H = 72; // must match CSS --hour-h (px per hour)

// ── State ─────────────────────────────────────────────────────────────────────
let blocks = []; // { id, title, category, startTime, endTime, done }

// ── Helpers ───────────────────────────────────────────────────────────────────
function uid() { return crypto.randomUUID(); }

function todayStr() { return new Date().toISOString().slice(0, 10); }

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// "HH:MM" → total minutes since midnight
function toMins(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// minutes → "HH:MM"
function toTime(mins) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

// minutes since midnight → px offset from top of timeline
function minsToY(mins) { return (mins / 60) * HOUR_H; }

// ── Persistence ───────────────────────────────────────────────────────────────
function load() {
  try { blocks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { blocks = []; }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(blocks));
}

// ── Daily reset ───────────────────────────────────────────────────────────────
function checkDailyReset() {
  const last  = localStorage.getItem(LAST_DATE_KEY);
  const today = todayStr();
  if (last && last !== today) {
    const allDone = blocks.length > 0 && blocks.every(b => b.done);
    updateStreak(allDone);
    blocks = blocks.map(b => ({ ...b, done: false }));
    save();
  }
  localStorage.setItem(LAST_DATE_KEY, today);
}

// ── Streak ────────────────────────────────────────────────────────────────────
function getStreak() {
  return parseInt(localStorage.getItem(STREAK_KEY) || '0', 10);
}
function updateStreak(allDone) {
  localStorage.setItem(STREAK_KEY, String(allDone ? getStreak() + 1 : 0));
}
function renderStreak() {
  document.getElementById('streakCount').textContent = getStreak();
}

// ── Date label ────────────────────────────────────────────────────────────────
function renderDate() {
  document.getElementById('dateLabel').textContent =
    new Date().toLocaleDateString(undefined, { weekday:'long', day:'numeric', month:'long', year:'numeric' });
}

// ── Progress ring ─────────────────────────────────────────────────────────────
function renderProgress() {
  const total = blocks.length;
  const done  = blocks.filter(b => b.done).length;
  const pct   = total === 0 ? 0 : Math.round((done / total) * 100);
  const circ  = 2 * Math.PI * 18; // 113.1
  const offset = circ - (pct / 100) * circ;

  document.getElementById('ringFill').style.strokeDashoffset = offset;
  document.getElementById('ringLabel').textContent = `${pct}%`;

  if (total > 0 && done === total) showAllDoneBanner();
}

// ── Build hour rows ───────────────────────────────────────────────────────────
function buildHourRows() {
  const container = document.getElementById('hourRows');
  container.innerHTML = '';
  for (let h = 0; h < 24; h++) {
    const row = document.createElement('div');
    row.className = 'hour-row';
    row.innerHTML = `
      <span class="hour-label">${String(h).padStart(2,'0')}:00</span>
      <div class="hour-cell"></div>
    `;
    container.appendChild(row);
  }
}

// ── Render all blocks ─────────────────────────────────────────────────────────
function renderBlocks() {
  const layer = document.getElementById('blocksLayer');
  layer.innerHTML = '';

  // Sort by start time
  const sorted = [...blocks].sort((a, b) => toMins(a.startTime) - toMins(b.startTime));

  // Overlap detection: group blocks that overlap in time
  // Each group gets subdivided into columns
  const placed = sorted.map(b => ({ block: b, col: 0, cols: 1 }));

  for (let i = 0; i < placed.length; i++) {
    const aStart = toMins(placed[i].block.startTime);
    const aEnd   = toMins(placed[i].block.endTime);
    const overlapping = [placed[i]];

    for (let j = i + 1; j < placed.length; j++) {
      const bStart = toMins(placed[j].block.startTime);
      const bEnd   = toMins(placed[j].block.endTime);
      if (bStart < aEnd && bEnd > aStart) overlapping.push(placed[j]);
    }

    if (overlapping.length > 1) {
      overlapping.forEach((p, idx) => {
        p.col  = idx;
        p.cols = overlapping.length;
      });
    }
  }

  placed.forEach(({ block: b, col, cols }) => {
    const startMins = toMins(b.startTime);
    const endMins   = toMins(b.endTime);
    const durMins   = endMins - startMins;
    if (durMins <= 0) return;

    const top    = minsToY(startMins);
    const height = Math.max(minsToY(durMins), 26);

    const el = document.createElement('div');
    el.className = `block cat-${b.category}${b.done ? ' done' : ''}${durMins < 30 ? ' compact' : ''}`;
    el.dataset.id = b.id;

    // Column positioning for overlapping blocks
    const gutter  = 4;
    const colW    = `calc(${100 / cols}% - ${gutter * 2}px)`;
    const colLeft = `calc(${(col / cols) * 100}% + ${gutter}px)`;

    el.style.top    = `${top}px`;
    el.style.height = `${height}px`;
    el.style.width  = colW;
    el.style.left   = colLeft;

    el.innerHTML = `
      <input type="checkbox" class="block-check" ${b.done ? 'checked' : ''} aria-label="Mark done" />
      <div class="block-body">
        <div class="block-title">${escHtml(b.title)}</div>
        <div class="block-time">${b.startTime} – ${b.endTime}</div>
      </div>
      <button class="block-delete" title="Remove" aria-label="Delete">✕</button>
    `;

    el.querySelector('.block-check').addEventListener('change', e => {
      e.stopPropagation();
      toggleBlock(b.id, e.target.checked);
    });

    el.querySelector('.block-delete').addEventListener('click', e => {
      e.stopPropagation();
      deleteBlock(b.id);
    });

    layer.appendChild(el);
  });

  renderProgress();
}

// ── Now-line ──────────────────────────────────────────────────────────────────
function updateNowLine() {
  const now   = new Date();
  const mins  = now.getHours() * 60 + now.getMinutes();
  const y     = minsToY(mins);
  document.getElementById('nowLine').style.top = `${y}px`;
}

function scrollToNow() {
  const now  = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const y    = minsToY(mins);
  const wrap = document.querySelector('.timeline-wrap');
  const offset = Math.max(0, y - wrap.clientHeight / 3);
  wrap.scrollTop = offset;
}

// ── Block operations ──────────────────────────────────────────────────────────
function addBlock(title, category, startTime, endTime) {
  if (toMins(endTime) <= toMins(startTime)) {
    alert('End time must be after start time.');
    return false;
  }
  blocks.push({ id: uid(), title: title.trim(), category, startTime, endTime, done: false });
  save();
  renderBlocks();
  return true;
}

function toggleBlock(id, done) {
  const b = blocks.find(b => b.id === id);
  if (b) { b.done = done; save(); renderBlocks(); }
}

function deleteBlock(id) {
  blocks = blocks.filter(b => b.id !== id);
  save();
  renderBlocks();
}

// ── All-done banner ───────────────────────────────────────────────────────────
function showAllDoneBanner() {
  if (document.getElementById('allDoneBanner')) return;
  const el = document.createElement('div');
  el.id = 'allDoneBanner';
  el.style.cssText = `
    position:fixed;bottom:28px;left:50%;transform:translateX(-50%);
    background:#818cf8;color:#fff;padding:11px 28px;border-radius:99px;
    font-weight:600;font-size:.95rem;box-shadow:0 4px 24px rgba(129,140,248,.5);
    z-index:999;animation:sbUp .3s ease;
  `;
  el.textContent = '🎉 Day complete!';
  const style = document.createElement('style');
  style.textContent = `@keyframes sbUp{from{opacity:0;transform:translateX(-50%) translateY(16px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}`;
  document.head.appendChild(style);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ── Add form ──────────────────────────────────────────────────────────────────
function initAddForm() {
  const toggle   = document.getElementById('addToggle');
  const form     = document.getElementById('addForm');
  const cancelBtn = document.getElementById('cancelAdd');

  toggle.addEventListener('click', () => {
    form.hidden = false;
    toggle.hidden = true;
    document.getElementById('blockTitle').focus();
    // Default start time = nearest next 30-min slot
    if (!document.getElementById('blockStart').value) {
      const now = new Date();
      const m   = now.getMinutes() < 30 ? 30 : 60;
      const start = toTime(now.getHours() * 60 + m);
      const end   = toTime(toMins(start) + 60);
      document.getElementById('blockStart').value = start;
      document.getElementById('blockEnd').value   = end;
    }
  });

  cancelBtn.addEventListener('click', () => {
    form.hidden  = true;
    toggle.hidden = false;
    form.reset();
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const title    = document.getElementById('blockTitle').value;
    const category = document.getElementById('blockCategory').value;
    const start    = document.getElementById('blockStart').value;
    const end      = document.getElementById('blockEnd').value;

    if (addBlock(title, category, start, end)) {
      form.reset();
      form.hidden   = true;
      toggle.hidden = false;
      scrollToBlock(start);
    }
  });
}

function scrollToBlock(startTime) {
  const mins = toMins(startTime);
  const y    = minsToY(mins);
  const wrap = document.querySelector('.timeline-wrap');
  wrap.scrollTop = Math.max(0, y - wrap.clientHeight / 3);
}

// ── Clear day ─────────────────────────────────────────────────────────────────
function initClearBtn() {
  document.getElementById('clearDayBtn').addEventListener('click', () => {
    if (!confirm('Remove all blocks for today?')) return;
    blocks = [];
    save();
    renderBlocks();
  });
}

// ── Seed demo day for first-time users ────────────────────────────────────────
function maybeSeedDemo() {
  if (blocks.length > 0) return;
  const demo = [
    { title: 'Wake up',            category: 'routine',  startTime: '06:00', endTime: '06:10' },
    { title: 'Make bed & freshen', category: 'routine',  startTime: '06:10', endTime: '06:25' },
    { title: 'Shower',             category: 'routine',  startTime: '06:25', endTime: '06:45' },
    { title: 'Breakfast',          category: 'routine',  startTime: '06:45', endTime: '07:15' },
    { title: 'Commute to work',    category: 'work',     startTime: '07:30', endTime: '08:15' },
    { title: 'Work',               category: 'work',     startTime: '08:15', endTime: '17:00' },
    { title: 'Drive home',         category: 'personal', startTime: '17:00', endTime: '17:45' },
    { title: 'Prep for gym',       category: 'fitness',  startTime: '18:00', endTime: '18:15' },
    { title: 'Gym',                category: 'fitness',  startTime: '18:15', endTime: '19:30' },
    { title: 'Dinner',             category: 'routine',  startTime: '19:45', endTime: '20:15' },
    { title: 'Uni work',           category: 'study',    startTime: '20:30', endTime: '22:00' },
    { title: 'Wind down',          category: 'personal', startTime: '22:00', endTime: '22:45' },
    { title: 'Sleep',              category: 'routine',  startTime: '23:00', endTime: '23:59' },
  ];
  demo.forEach(d => blocks.push({ id: uid(), ...d, done: false }));
  save();
}

// ── Boot ──────────────────────────────────────────────────────────────────────
function init() {
  load();
  checkDailyReset();
  maybeSeedDemo();

  renderDate();
  renderStreak();
  buildHourRows();
  renderBlocks();
  updateNowLine();
  scrollToNow();

  initAddForm();
  initClearBtn();

  // Update now-line every minute
  setInterval(() => updateNowLine(), 60_000);
}

init();

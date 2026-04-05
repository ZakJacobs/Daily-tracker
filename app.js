// ── Daily Tracker — app.js ────────────────────────────────────────────────────

const STORAGE_KEY  = 'dailyTracker_v1';
const STREAK_KEY   = 'dailyTracker_streak';
const LAST_DATE_KEY = 'dailyTracker_lastDate';

// ── State ─────────────────────────────────────────────────────────────────────
let state = {
  tasks:  [],   // { id, text, category, done, createdAt }
  filter: 'all',
};

// ── Persistence ───────────────────────────────────────────────────────────────
function todayStr() {
  return new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) state.tasks = JSON.parse(raw);
  } catch { state.tasks = []; }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
}

// ── Daily reset ───────────────────────────────────────────────────────────────
function checkDailyReset() {
  const last  = localStorage.getItem(LAST_DATE_KEY);
  const today = todayStr();

  if (last && last !== today) {
    // Update streak based on yesterday's completion
    const wasAllDone = state.tasks.length > 0 && state.tasks.every(t => t.done);
    updateStreak(wasAllDone);

    // Reset completion flags, keep task definitions
    state.tasks = state.tasks.map(t => ({ ...t, done: false }));
    save();
  }
  localStorage.setItem(LAST_DATE_KEY, today);
}

// ── Streak logic ──────────────────────────────────────────────────────────────
function getStreak() {
  return parseInt(localStorage.getItem(STREAK_KEY) || '0', 10);
}

function updateStreak(completedAll) {
  const current = getStreak();
  const next = completedAll ? current + 1 : 0;
  localStorage.setItem(STREAK_KEY, String(next));
}

function renderStreak() {
  document.getElementById('streakCount').textContent = getStreak();
}

// ── Date label ────────────────────────────────────────────────────────────────
function renderDate() {
  const opts = { weekday: 'long', month: 'long', day: 'numeric' };
  document.getElementById('dateLabel').textContent =
    new Date().toLocaleDateString(undefined, opts);
}

// ── Progress bar ──────────────────────────────────────────────────────────────
function renderProgress() {
  const total = state.tasks.length;
  const done  = state.tasks.filter(t => t.done).length;
  const pct   = total === 0 ? 0 : Math.round((done / total) * 100);

  document.getElementById('progressFill').style.width  = `${pct}%`;
  document.getElementById('progressLabel').textContent = `${done} / ${total}`;
}

// ── Task rendering ────────────────────────────────────────────────────────────
function createTaskEl(task) {
  const li = document.createElement('li');
  li.className = `task-item${task.done ? ' done' : ''}`;
  li.dataset.id = task.id;

  li.innerHTML = `
    <span class="cat-dot cat-${task.category}"></span>
    <input type="checkbox" class="task-check" ${task.done ? 'checked' : ''} aria-label="Complete task" />
    <span class="task-text">${escapeHtml(task.text)}</span>
    <span class="cat-chip chip-${task.category}">${task.category}</span>
    <button class="btn-delete" title="Remove task" aria-label="Delete task">✕</button>
  `;

  li.querySelector('.task-check').addEventListener('change', e => {
    toggleTask(task.id, e.target.checked);
  });

  li.querySelector('.btn-delete').addEventListener('click', () => {
    deleteTask(task.id);
  });

  return li;
}

function renderTasks() {
  const list      = document.getElementById('taskList');
  const compList  = document.getElementById('completedList');
  const emptyEl   = document.getElementById('emptyState');
  const compSec   = document.getElementById('completedSection');
  const compCount = document.getElementById('completedCount');

  list.innerHTML     = '';
  compList.innerHTML = '';

  const filtered = state.filter === 'all'
    ? state.tasks
    : state.tasks.filter(t => t.category === state.filter);

  const pending   = filtered.filter(t => !t.done);
  const completed = filtered.filter(t => t.done);

  pending.forEach(t => list.appendChild(createTaskEl(t)));
  completed.forEach(t => compList.appendChild(createTaskEl(t)));

  emptyEl.hidden  = pending.length > 0;
  compSec.hidden  = completed.length === 0;
  compCount.textContent = completed.length;

  renderProgress();
}

// ── Task operations ───────────────────────────────────────────────────────────
function addTask(text, category) {
  const task = {
    id:        crypto.randomUUID(),
    text:      text.trim(),
    category,
    done:      false,
    createdAt: Date.now(),
  };
  state.tasks.push(task);
  save();
  renderTasks();
}

function toggleTask(id, done) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  task.done = done;
  save();
  renderTasks();

  // Celebrate if all done
  if (state.tasks.length > 0 && state.tasks.every(t => t.done)) {
    showAllDoneBanner();
  }
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  save();
  renderTasks();
}

function resetToday() {
  if (!confirm('Reset all tasks for today? Your task list stays, but all completions are cleared.')) return;
  state.tasks = state.tasks.map(t => ({ ...t, done: false }));
  save();
  renderTasks();
}

// ── All-done celebration ──────────────────────────────────────────────────────
function showAllDoneBanner() {
  // Avoid duplicates
  if (document.getElementById('allDoneBanner')) return;

  const banner = document.createElement('div');
  banner.id = 'allDoneBanner';
  banner.style.cssText = `
    position:fixed; bottom:24px; left:50%; transform:translateX(-50%);
    background:#6c63ff; color:#fff; padding:12px 28px; border-radius:99px;
    font-weight:600; font-size:.95rem; box-shadow:0 4px 24px rgba(108,99,255,.5);
    animation:slideUp .3s ease; z-index:100;
  `;
  banner.textContent = '🎉 All done for today!';

  const style = document.createElement('style');
  style.textContent = `@keyframes slideUp {
    from { opacity:0; transform:translateX(-50%) translateY(20px); }
    to   { opacity:1; transform:translateX(-50%) translateY(0); }
  }`;
  document.head.appendChild(style);
  document.body.appendChild(banner);

  setTimeout(() => banner.remove(), 3500);
}

// ── Filter tabs ───────────────────────────────────────────────────────────────
function initFilterTabs() {
  document.getElementById('filterTabs').addEventListener('click', e => {
    const btn = e.target.closest('.tab');
    if (!btn) return;

    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    state.filter = btn.dataset.filter;
    renderTasks();
  });
}

// ── Completed section toggle ──────────────────────────────────────────────────
function initCompletedToggle() {
  const toggle = document.getElementById('completedToggle');
  const list   = document.getElementById('completedList');

  toggle.addEventListener('click', () => {
    const open = list.classList.toggle('open');
    toggle.classList.toggle('open', open);
  });
}

// ── Add form ──────────────────────────────────────────────────────────────────
function initAddForm() {
  document.getElementById('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const input    = document.getElementById('taskInput');
    const category = document.getElementById('categorySelect').value;
    const text     = input.value.trim();

    if (!text) return;
    addTask(text, category);
    input.value = '';
    input.focus();
  });
}

// ── Reset button ──────────────────────────────────────────────────────────────
function initResetButton() {
  document.getElementById('clearDayBtn').addEventListener('click', resetToday);
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Seed default tasks for first-time users ───────────────────────────────────
function maybeSeedDefaults() {
  if (state.tasks.length === 0) {
    const defaults = [
      { text: 'Drink 8 glasses of water',  category: 'health'   },
      { text: 'Take a 10-minute walk',      category: 'health'   },
      { text: 'Review today\'s priorities', category: 'work'     },
      { text: 'Read for 15 minutes',         category: 'learning' },
      { text: 'Tidy your workspace',         category: 'personal' },
    ];
    defaults.forEach(d => {
      state.tasks.push({
        id:        crypto.randomUUID(),
        text:      d.text,
        category:  d.category,
        done:      false,
        createdAt: Date.now(),
      });
    });
    save();
  }
}

// ── Boot ──────────────────────────────────────────────────────────────────────
function init() {
  load();
  checkDailyReset();
  maybeSeedDefaults();

  renderDate();
  renderStreak();
  renderTasks();

  initFilterTabs();
  initCompletedToggle();
  initAddForm();
  initResetButton();
}

init();

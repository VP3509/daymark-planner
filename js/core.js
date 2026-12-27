/* ============================================================
   Daymark — core: constants, helpers, state, seed data
   ============================================================ */
(function () {
  'use strict';

  const icon = window.DaymarkIcons.icon;
  const STORAGE_KEY = 'daymark.planner.v1';
  const DAY_MS = 86400000;

  const CATEGORIES = {
    work: { label: 'Work', color: '#c7e24b', soft: '#eef7c8' },
    personal: { label: 'Personal', color: '#ff7a59', soft: '#ffe0d7' },
    wellness: { label: 'Wellness', color: '#66cdb0', soft: '#d5f2e9' },
    social: { label: 'Social', color: '#b6a4ff', soft: '#e8e2ff' },
    errands: { label: 'Errands', color: '#efc04d', soft: '#fbefcb' }
  };
  const CATEGORY_KEYS = Object.keys(CATEGORIES);

  const PRIORITIES = {
    low: { label: 'Low' },
    medium: { label: 'Medium' },
    high: { label: 'High' }
  };

  const MOODS = [
    { id: 'bright', emoji: '☀️', label: 'Bright' },
    { id: 'calm', emoji: '🌿', label: 'Calm' },
    { id: 'steady', emoji: '🙂', label: 'Steady' },
    { id: 'tender', emoji: '🫶', label: 'Tender' },
    { id: 'heavy', emoji: '🌧️', label: 'Heavy' }
  ];

  const HABIT_COLORS = [
    { name: 'Lime', hex: '#d8f45f', soft: '#edf9bd' },
    { name: 'Apricot', hex: '#ffb38f', soft: '#ffe3d6' },
    { name: 'Lilac', hex: '#c9b9ff', soft: '#e9e2ff' },
    { name: 'Mint', hex: '#8fe0c6', soft: '#d7f4ea' },
    { name: 'Sky', hex: '#a9d8f5', soft: '#d9edfb' },
    { name: 'Butter', hex: '#ffe38a', soft: '#fbf0cb' },
    { name: 'Rose', hex: '#ffb7c5', soft: '#ffe0e6' }
  ];

  const HABIT_ICONS = [
    'footprints', 'book', 'droplet', 'moon', 'lotus', 'dumbbell', 'cup', 'leaf',
    'heart', 'music', 'palette', 'bed', 'sun', 'coffee', 'star', 'flower'
  ];

  const PROMPTS = [
    'What would make this week feel well-lived?',
    'What are you quietly proud of today?',
    'Where did you find a little ease today?',
    "What's taking up space in your mind?",
    'What made you feel most like yourself this week?',
    "What did you notice today that you'd usually walk past?",
    'What do you want to carry into next week?'
  ];

  const NUDGES = [
    'Small steps still move the view.',
    'You do not have to hold it all at once.',
    'A little order is a form of self-respect.',
    'Rest is part of the plan, not a reward for it.'
  ];

  const VIEW_META = {
    today: { label: 'Today', icon: 'sun' },
    schedule: { label: 'Schedule', icon: 'calendar' },
    tasks: { label: 'Tasks', icon: 'tasks' },
    habits: { label: 'Habits', icon: 'habit' },
    reflect: { label: 'Reflect', icon: 'reflect' }
  };
  const VIEW_ORDER = ['today', 'schedule', 'tasks', 'habits', 'reflect'];

  /* ---------- Date helpers ---------- */
  const pad2 = n => String(n).padStart(2, '0');

  function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  function addDays(date, n) { return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n); }
  function dateKey(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`; }
  function parseKey(key) {
    const parts = String(key || '').split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }
  function isValidKey(key) { return /^\d{4}-\d{2}-\d{2}$/.test(String(key || '')); }
  function dayDiff(aKey, bKey) {
    const a = parseKey(aKey), b = parseKey(bKey);
    return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / DAY_MS);
  }
  function weekStart(date) {
    const d = startOfDay(date);
    return addDays(d, -((d.getDay() + 6) % 7));
  }
  function weekDates(startKey) {
    const start = parseKey(startKey);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  function keyToUTC(key) {
    const d = parseKey(key);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function offsetKey(baseKey, offset) { return dateKey(addDays(parseKey(baseKey), offset)); }

  function monthGrid(monthKey) {
    const first = parseKey(monthKey);
    const start = new Date(first.getFullYear(), first.getMonth(), 1);
    const gridStart = weekStart(start);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(gridStart, i);
      cells.push({ date: d, key: dateKey(d), day: d.getDate(), outside: d.getMonth() !== first.getMonth() });
    }
    return cells;
  }
  function shiftMonth(monthKey, delta) {
    const d = parseKey(monthKey);
    return dateKey(new Date(d.getFullYear(), d.getMonth() + delta, 1));
  }

  /* ---------- Time helpers ---------- */
  function toMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '09:00'));
    if (!m) return 9 * 60;
    return Math.max(0, Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2])));
  }
  function minutesToHHMM(mins) {
    const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(mins / 30) * 30));
    return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
  }
  function fmtTime(hhmm) {
    const mins = toMinutes(hhmm);
    const h24 = Math.floor(mins / 60) % 24, m = mins % 60;
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${pad2(m)} ${suffix}`;
  }
  function fmtHour(hour) {
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const h = hour % 12 === 0 ? 12 : hour % 12;
    return `${h} ${suffix}`;
  }

  /* ---------- Formatting ---------- */
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function fmtFullDate(date) { return `${DAYS_LONG[date.getDay()]}, ${MONTHS_LONG[date.getMonth()]} ${date.getDate()}`; }
  function fmtWeekday(key) { return DAYS_LONG[parseKey(key).getDay()]; }
  function fmtDayShort(key) { return DAYS_SHORT[parseKey(key).getDay()]; }
  function fmtMonthDay(key) { const d = parseKey(key); return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`; }
  function fmtMonthYear(key) { const d = parseKey(key); return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`; }
  function relativeDay(key, todayKey) {
    const diff = dayDiff(key, todayKey);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return DAYS_LONG[parseKey(key).getDay()];
    if (diff < -1 && diff > -7) return `Last ${DAYS_LONG[parseKey(key).getDay()]}`;
    const d = parseKey(key);
    return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}${d.getFullYear() !== parseKey(todayKey).getFullYear() ? ', ' + d.getFullYear() : ''}`;
  }
  function weekRangeLabel(startKey) {
    const s = parseKey(startKey), e = addDays(s, 6);
    if (s.getMonth() === e.getMonth()) return `${MONTHS_SHORT[s.getMonth()]} ${s.getDate()} – ${e.getDate()}, ${e.getFullYear()}`;
    if (s.getFullYear() === e.getFullYear()) return `${MONTHS_SHORT[s.getMonth()]} ${s.getDate()} – ${MONTHS_SHORT[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
    return `${MONTHS_SHORT[s.getMonth()]} ${s.getDate()}, ${s.getFullYear()} – ${MONTHS_SHORT[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
  }
  function greetingFor(date) {
    const h = date.getHours();
    if (h < 5) return 'Still up';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }
  function uid(prefix) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; }
  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function plural(n, one, many) { return `${n} ${n === 1 ? one : (many || one + 's')}`; }
  function truncate(text, n) { const s = String(text || '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; }
  function catMeta(key) { return CATEGORIES[key] || CATEGORIES.personal; }
  function habitColorMeta(hex) { return HABIT_COLORS.find(c => c.hex.toLowerCase() === String(hex || '').toLowerCase()) || HABIT_COLORS[0]; }
  function moodMeta(id) { return MOODS.find(m => m.id === id) || null; }
  function promptForDate(date) { return PROMPTS[date.getDay() === 0 ? 6 : date.getDay() - 1]; }

  /* ---------- Storage ---------- */
  function defaultUI(now) {
    const today = startOfDay(now || new Date());
    const wk = weekStart(today);
    return {
      view: 'today',
      calWeekStart: dateKey(wk),
      selectedDate: dateKey(today),
      taskFilter: 'all',
      taskCat: 'all',
      taskSearch: '',
      reflectDate: dateKey(today),
      reflectMonth: dateKey(new Date(today.getFullYear(), today.getMonth(), 1)),
      miniMonth: dateKey(new Date(today.getFullYear(), today.getMonth(), 1))
    };
  }

  function seedState() {
    const now = new Date();
    const today = startOfDay(now);
    const todayKey = dateKey(today);
    const wk = weekStart(today);
    const k = offset => offsetKey(todayKey, offset);
    const wkKey = i => dateKey(addDays(wk, i));
    const nowIso = now.toISOString();
    const ago = days => new Date(now.getTime() - days * DAY_MS).toISOString();

    /* Tasks */
    const tasks = [
      { id: 't-seed-01', title: 'Morning pages', date: todayKey, time: '07:30', cat: 'personal', priority: 'low', notes: 'Three pages, no editing.', done: true, completedAt: ago(0.2), createdAt: ago(6) },
      { id: 't-seed-02', title: 'Clear the inbox', date: todayKey, time: '09:00', cat: 'work', priority: 'medium', notes: '', done: true, completedAt: ago(0.1), createdAt: ago(3) },
      { id: 't-seed-03', title: 'Take vitamins', date: todayKey, time: '08:15', cat: 'wellness', priority: 'low', notes: '', done: true, completedAt: ago(0.16), createdAt: ago(4) },
      { id: 't-seed-04', title: 'Ship the landing page hero', date: todayKey, time: '10:00', cat: 'work', priority: 'high', notes: 'Final copy and mobile polish before review.', done: false, completedAt: null, createdAt: ago(5) },
      { id: 't-seed-05', title: 'Book dentist appointment', date: todayKey, time: '13:00', cat: 'personal', priority: 'medium', notes: 'Ask for a morning slot next month.', done: false, completedAt: null, createdAt: ago(2) },
      { id: 't-seed-06', title: 'Pick up groceries', date: todayKey, time: '18:00', cat: 'errands', priority: 'low', notes: 'Oat milk, lemons, sourdough, flowers.', done: false, completedAt: null, createdAt: ago(1) },
      { id: 't-seed-07', title: 'Call Mom', date: k(1), time: '19:00', cat: 'personal', priority: 'medium', notes: 'Ask about the garden.', done: false, completedAt: null, createdAt: ago(1) },
      { id: 't-seed-08', title: 'Book a yoga class', date: k(1), time: '09:00', cat: 'wellness', priority: 'low', notes: '', done: false, completedAt: null, createdAt: ago(1) },
      { id: 't-seed-09', title: 'Plan the weekend hike', date: k(2), time: '11:00', cat: 'personal', priority: 'medium', notes: 'Check the trail and weather.', done: false, completedAt: null, createdAt: ago(1) },
      { id: 't-seed-10', title: 'Review monthly budget', date: k(3), time: '17:00', cat: 'errands', priority: 'high', notes: '', done: false, completedAt: null, createdAt: ago(2) },
      { id: 't-seed-11', title: 'Send rent receipt to landlord', date: k(4), time: '10:00', cat: 'errands', priority: 'low', notes: '', done: false, completedAt: null, createdAt: ago(1) },
      { id: 't-seed-12', title: 'Meal prep for the week', date: k(-1), time: '17:30', cat: 'wellness', priority: 'medium', notes: 'Grains, roasted veg, herby dressing.', done: true, completedAt: ago(1), createdAt: ago(3) },
      { id: 't-seed-13', title: 'Tidy the desk', date: k(-2), time: '16:00', cat: 'personal', priority: 'low', notes: '', done: true, completedAt: ago(2), createdAt: ago(3) }
    ];

    /* Events */
    const ev = (id, title, date, start, end, cat, location, notes) => ({
      id, title, date, start, end, cat, location: location || '', notes: notes || '', createdAt: nowIso
    });
    const weeklyEvents = [
      /* This week's rhythm */
      ev('e-seed-mon-1', 'Weekly planning', wkKey(0), '08:30', '09:30', 'work', 'Desk', 'Pick three priorities, not ten.'),
      ev('e-seed-mon-2', 'Strength training', wkKey(0), '17:30', '18:30', 'wellness', 'Neighbourhood gym', ''),
      ev('e-seed-tue-1', 'Design review', wkKey(1), '14:00', '15:30', 'work', 'Studio', 'Bring the two mobile directions.'),
      ev('e-seed-tue-2', 'Pick up dry cleaning', wkKey(1), '18:00', '18:30', 'errands', 'Maple Street', ''),
      ev('e-seed-wed-1', 'Deep work block', wkKey(2), '09:00', '11:00', 'work', 'Studio · phone away', ''),
      ev('e-seed-wed-2', 'Team sync', wkKey(2), '11:30', '12:00', 'work', 'Meet', ''),
      ev('e-seed-wed-3', 'Lunch with Maya', wkKey(2), '12:30', '13:30', 'social', 'Fern & Fig café', ''),
      ev('e-seed-wed-4', 'Evening walk', wkKey(2), '18:00', '18:45', 'wellness', 'Riverside loop', ''),
      ev('e-seed-thu-1', 'Coffee with Sam', wkKey(3), '09:30', '10:30', 'social', 'Little Bear Coffee', ''),
      ev('e-seed-thu-2', 'Roadmap workshop', wkKey(3), '14:00', '16:00', 'work', 'Studio', ''),
      ev('e-seed-fri-1', 'Weekly review', wkKey(4), '16:00', '17:00', 'work', 'Desk', 'Close the loops that are still open.'),
      ev('e-seed-fri-2', 'Movie night', wkKey(4), '20:00', '22:00', 'social', 'Living room', 'Pick the film before 8.'),
      ev('e-seed-sat-1', 'Farmers market', wkKey(5), '09:00', '10:30', 'errands', 'Old Town Square', ''),
      ev('e-seed-sat-2', 'Pottery class', wkKey(5), '14:00', '16:00', 'wellness', 'Clay Room', ''),
      ev('e-seed-sun-1', 'Slow brunch', wkKey(6), '11:00', '12:30', 'social', 'Home', ''),
      ev('e-seed-sun-2', 'Plan the week', wkKey(6), '17:00', '18:00', 'work', 'Desk', '')
    ];
    const todayExtras = [
      /* Today's own rhythm (replaces the weekly template for today) */
      ev('e-seed-today-1', 'Morning focus', todayKey, '07:30', '08:00', 'wellness', 'Quiet corner', 'Tea, notebook, no feed.'),
      ev('e-seed-today-2', 'Deep work block', todayKey, '09:00', '11:00', 'work', 'Studio · phone away', ''),
      ev('e-seed-today-3', 'Team sync', todayKey, '11:30', '12:00', 'work', 'Meet', ''),
      ev('e-seed-today-4', 'Lunch with Maya', todayKey, '12:30', '13:30', 'social', 'Fern & Fig café', ''),
      ev('e-seed-today-5', 'Evening walk', todayKey, '18:00', '18:45', 'wellness', 'Riverside loop', '')
    ];
    const events = weeklyEvents.filter(e => e.date !== todayKey).concat(todayExtras);

    /* Habits */
    const hist = offsets => {
      const out = {};
      offsets.forEach(off => { if (off <= 0) out[k(off)] = true; });
      return out;
    };
    const habits = [
      { id: 'h-seed-1', name: 'Morning walk', icon: 'footprints', color: '#d8f45f', note: 'Twenty minutes before the day starts.', history: hist([-6, -5, -4, -3, -2, -1, 0]), createdAt: ago(40) },
      { id: 'h-seed-2', name: 'Read 20 pages', icon: 'book', color: '#ffb38f', note: 'A few pages still counts.', history: hist([-6, -5, -3, -2, -1]), createdAt: ago(34) },
      { id: 'h-seed-3', name: 'Drink 2L water', icon: 'droplet', color: '#a9d8f5', note: 'Refill the bottle, not just a glass.', history: hist([-5, -4, -2, -1, 0]), createdAt: ago(28) },
      { id: 'h-seed-4', name: 'Wind down by 10:30', icon: 'moon', color: '#c9b9ff', note: 'Lights low, screens away.', history: hist([-4, -3, -2, -1]), createdAt: ago(21) }
    ];

    /* Journal */
    const journal = {};
    const addEntry = (off, mood, text) => {
      const key = k(off);
      journal[key] = { mood, text, prompt: promptForDate(parseKey(key)), updatedAt: new Date(now.getTime() + off * DAY_MS).toISOString() };
    };
    addEntry(-1, 'calm', "A slower evening than I expected. I closed the laptop early, made tea, and finally finished the chapter I've been carrying around all week. The quiet felt earned.");
    addEntry(-2, 'bright', 'The landing page finally clicked today. The trick was stepping away from the screen and sketching it on paper first. Note to self: start with paper more often.');
    addEntry(-4, 'tender', 'Called home and talked for an hour about nothing in particular. I want to make that a weekly ritual again.');
    addEntry(-6, 'steady', 'Nothing dramatic happened, and that was the good part. I cooked something new, watered the plants, and went to bed on time.');

    return {
      version: 1,
      user: { name: 'Charan' },
      tasks,
      events,
      habits,
      journal,
      focus: { [todayKey]: 'Make space for what matters.' },
      focusLog: { [k(-1)]: 50, [todayKey]: 25 },
      ui: defaultUI(now)
    };
  }

  function normalizeState(raw) {
    const base = defaultUI(new Date());
    const data = raw && typeof raw === 'object' ? raw : {};
    return {
      version: 1,
      user: { name: data.user && typeof data.user.name === 'string' && data.user.name.trim() ? data.user.name.trim() : 'Charan' },
      tasks: Array.isArray(data.tasks) ? data.tasks.filter(t => t && t.id && t.title && isValidKey(t.date)) : [],
      events: Array.isArray(data.events) ? data.events.filter(e => e && e.id && e.title && isValidKey(e.date)) : [],
      habits: Array.isArray(data.habits) ? data.habits.filter(h => h && h.id && h.name).map(h => ({ ...h, history: h.history && typeof h.history === 'object' ? h.history : {} })) : [],
      journal: data.journal && typeof data.journal === 'object' ? data.journal : {},
      focus: data.focus && typeof data.focus === 'object' ? data.focus : {},
      focusLog: data.focusLog && typeof data.focusLog === 'object' ? data.focusLog : {},
      ui: base
    };
  }

  let state = null;
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) { state = normalizeState(JSON.parse(raw)); return state; }
    } catch (err) { /* corrupted or blocked storage: fall back to a fresh sample */ }
    state = seedState();
    saveState();
    return state;
  }
  function saveState() {
    if (!state) return;
    try {
      const data = { ...state };
      delete data.ui;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) { /* storage may be unavailable (private mode); the session still works in memory */ }
  }
  function resetState() {
    const keepName = state && state.user ? state.user.name : 'Charan';
    state = seedState();
    state.user.name = keepName;
    state.ui = defaultUI(new Date());
    saveState();
    return state;
  }
  function getState() { return state; }
  function setState(next) { state = next; }

  /* ---------- Derived data ---------- */
  function tasksForDate(dayKey) {
    return state.tasks.filter(t => t.date === dayKey);
  }
  function eventsForDate(dayKey) {
    return state.events.filter(e => e.date === dayKey);
  }
  function sortedEvents(dayKey) {
    return eventsForDate(dayKey).slice().sort((a, b) => {
      const d = toMinutes(a.start) - toMinutes(b.start);
      return d !== 0 ? d : a.title.localeCompare(b.title);
    });
  }
  function sortedTasks(dayKey) {
    return tasksForDate(dayKey).slice().sort((a, b) => {
      if (a.done !== b.done) return 0; // keep a stable timeline within a day
      const at = a.time ? toMinutes(a.time) : 24 * 60;
      const bt = b.time ? toMinutes(b.time) : 24 * 60;
      if (at !== bt) return at - bt;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }
  function orderedDayTasks(dayKey) {
    return tasksForDate(dayKey).slice().sort((a, b) => {
      const at = a.time ? toMinutes(a.time) : 24 * 60;
      const bt = b.time ? toMinutes(b.time) : 24 * 60;
      if (at !== bt) return at - bt;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }
  function dailyProgress(now) {
    const key = dateKey(now || new Date());
    const dayTasks = tasksForDate(key);
    const tasksDone = dayTasks.filter(t => t.done).length;
    const habitsDone = state.habits.filter(h => h.history && h.history[key]).length;
    const taskRatio = dayTasks.length ? tasksDone / dayTasks.length : 0;
    const habitRatio = state.habits.length ? habitsDone / state.habits.length : 0;
    const parts = [];
    if (dayTasks.length) parts.push(taskRatio);
    if (state.habits.length) parts.push(habitRatio);
    const pct = Math.round((parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0) * 100);
    return {
      key, tasksTotal: dayTasks.length, tasksDone, habitsTotal: state.habits.length, habitsDone,
      focusMin: state.focusLog[key] || 0, pct
    };
  }
  function flowNote(pct) {
    if (pct <= 0) return 'A fresh page. Start small.';
    if (pct < 35) return 'A gentle start counts.';
    if (pct < 65) return "You're finding your rhythm.";
    if (pct < 90) return "You're in motion — keep going.";
    if (pct < 100) return 'Almost there. Nicely done.';
    return "Everything's in flow today.";
  }
  function habitStreak(habit, todayKey) {
    const hist = (habit && habit.history) || {};
    let cursor = parseKey(todayKey);
    if (!hist[dateKey(cursor)]) cursor = addDays(cursor, -1);
    let streak = 0;
    for (let i = 0; i < 3660; i++) {
      const key = dateKey(cursor);
      if (!hist[key]) break;
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }
  function habitBestStreak(habit, todayKey) {
    const keys = Object.keys((habit && habit.history) || {}).filter(k => habit.history[k] && k <= todayKey).sort();
    let best = 0, run = 0, prev = null;
    keys.forEach(key => {
      run = prev && dayDiff(key, prev) === 1 ? run + 1 : 1;
      if (run > best) best = run;
      prev = key;
    });
    return best;
  }
  function habitWeekCount(habit, weekStartKey, todayKey) {
    const dates = weekDates(weekStartKey).filter(d => dateKey(d) <= todayKey);
    return dates.filter(d => habit.history && habit.history[dateKey(d)]).length;
  }
  function weeklyHabitBars(todayKey) {
    const today = parseKey(todayKey);
    const start = weekStart(today);
    const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    return weekDates(dateKey(start)).map((d, i) => {
      const key = dateKey(d);
      const future = key > todayKey;
      const total = state.habits.length;
      const done = future ? 0 : state.habits.filter(h => h.history && h.history[key]).length;
      return { key, letter: letters[i], pct: future || !total ? 0 : Math.round((done / total) * 100), done, total, isToday: key === todayKey, isFuture: future };
    });
  }
  function habitConsistency() {
    const todayKey = dateKey(new Date());
    const start = weekStart(new Date());
    let done = 0, possible = 0, perfectDays = 0;
    weekDates(dateKey(start)).forEach(d => {
      const key = dateKey(d);
      if (key > todayKey) return;
      possible += state.habits.length;
      const n = state.habits.filter(h => h.history && h.history[key]).length;
      done += n;
      if (state.habits.length && n === state.habits.length) perfectDays++;
    });
    const best = state.habits.reduce((max, h) => Math.max(max, habitBestStreak(h, todayKey)), 0);
    return { done, possible, pct: possible ? Math.round((done / possible) * 100) : 0, perfectDays, best };
  }
  function nextUp(now) {
    const todayKey = dateKey(now);
    const todayEvents = sortedEvents(todayKey);
    for (const event of todayEvents) {
      const start = new Date(parseKey(todayKey)); start.setHours(Math.floor(toMinutes(event.start) / 60), toMinutes(event.start) % 60, 0, 0);
      const end = new Date(parseKey(todayKey)); end.setHours(Math.floor(toMinutes(event.end) / 60), toMinutes(event.end) % 60, 0, 0);
      if (start <= now && end > now) {
        return { event, key: todayKey, whenLabel: 'Happening now', dayOffset: 0, isNow: true };
      }
    }
    for (const event of todayEvents) {
      const startMin = toMinutes(event.start);
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (startMin > nowMin) {
        const diff = startMin - nowMin;
        const whenLabel = diff < 60 ? `In ${diff} min` : `Today · ${fmtTime(event.start)}`;
        return { event, key: todayKey, whenLabel, dayOffset: 0, isNow: false };
      }
    }
    for (let offset = 1; offset <= 14; offset++) {
      const key = offsetKey(todayKey, offset);
      const list = sortedEvents(key);
      if (list.length) {
        const d = parseKey(key);
        const prefix = offset === 1 ? 'Tomorrow' : `${DAYS_SHORT[d.getDay()]} ${d.getDate()}`;
        return { event: list[0], key, whenLabel: `${prefix} · ${fmtTime(list[0].start)}`, dayOffset: offset, isNow: false };
      }
    }
    return null;
  }

  /* ---------- Apple Calendar / iCalendar reminders ---------- */
  function icsEscape(value) {
    return String(value == null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }
  function icsFold(line) {
    const encoder = new TextEncoder();
    const text = String(line);
    const parts = [];
    let current = '';
    let bytes = 0;
    for (const ch of text) {
      const size = encoder.encode(ch).length;
      if (current && bytes + size > 75) {
        parts.push(current);
        current = ' ' + ch;
        bytes = 1 + size;
      } else {
        current += ch;
        bytes += size;
      }
    }
    parts.push(current);
    return parts.join('\r\n');
  }
  function icsStamp(date) {
    return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
  }
  function icsDateTime(key, hhmm) {
    const d = parseKey(key);
    const mins = toMinutes(hhmm);
    d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
    return d;
  }
  function isClockTime(value) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '')); }
  function icsUidPart(value) { return String(value || 'item').replace(/[^A-Za-z0-9._-]/g, '-'); }

  function buildCalendarReminders(opts) {
    const o = opts || {};
    const now = o.now instanceof Date ? o.now : new Date();
    const nowMs = now.getTime();
    const todayK = dateKey(now);
    const range = ['today', '7', '30', 'all'].includes(o.range) ? o.range : '7';
    const rangeLabels = { today: 'Today', '7': 'Next 7 days', '30': 'Next 30 days', all: 'All upcoming' };
    const summaryTime = isClockTime(o.summaryTime) ? o.summaryTime : '08:00';
    const leadMinutes = [0, 5, 10, 15, 30].includes(Number(o.leadMinutes)) ? Number(o.leadMinutes) : 10;
    const includeSummary = o.includeSummary !== false;
    const includeTimed = o.includeTimed !== false;
    const dayCount = range === 'today' ? 1 : range === '30' ? 30 : 7;
    const lastKey = range === 'all' ? null : offsetKey(todayK, dayCount - 1);
    const pending = state.tasks.filter(t => t && !t.done && isValidKey(t.date) && t.date >= todayK && (lastKey === null || t.date <= lastKey));
    const byDay = new Map();
    pending.forEach(t => {
      if (!byDay.has(t.date)) byDay.set(t.date, []);
      byDay.get(t.date).push(t);
    });
    const days = [...byDay.keys()].sort();
    const events = [];
    let summaryCount = 0, timedCount = 0, skippedPastTimed = 0, skippedTodaySummary = false;
    const dtstamp = icsStamp(now);
    const sequence = Math.max(1, Math.floor(nowMs / 1000) % 2147483000);

    if (includeSummary) {
      for (const key of days) {
        const start = icsDateTime(key, summaryTime);
        if (start.getTime() <= nowMs) { if (key === todayK) skippedTodaySummary = true; continue; }
        const list = byDay.get(key).slice().sort((a, b) => {
          const at = isClockTime(a.time) ? toMinutes(a.time) : 24 * 60;
          const bt = isClockTime(b.time) ? toMinutes(b.time) : 24 * 60;
          return at - bt || String(a.title).localeCompare(String(b.title));
        });
        const d = parseKey(key);
        const dayLabel = `${fmtFullDate(d)}, ${d.getFullYear()}`;
        const title = key === todayK
          ? `Today's tasks (${list.length}) · Daymark`
          : `Tasks for ${DAYS_SHORT[d.getDay()]}, ${fmtMonthDay(key)} (${list.length}) · Daymark`;
        const descLines = [key === todayK ? `Today's tasks — ${dayLabel}` : `Tasks for ${dayLabel}`, ''];
        list.forEach(t => {
          let line = `• ${String(t.title || '').trim()}`;
          if (isClockTime(t.time)) line += ` — ${fmtTime(t.time)}`;
          descLines.push(line);
        });
        descLines.push('', 'Open Daymark to see notes and mark tasks done.');
        const description = descLines.join('\n');
        events.push({
          type: 'summary', uid: `daymark-day-${key}@daymark.local`, title, description,
          alarmDescription: `${title}\n${description}`, start,
          end: new Date(start.getTime() + 10 * 60000), trigger: 'PT0S'
        });
        summaryCount++;
      }
    }

    if (includeTimed) {
      for (const key of days) {
        for (const t of byDay.get(key)) {
          if (!isClockTime(t.time)) continue;
          const start = icsDateTime(key, t.time);
          if (start.getTime() <= nowMs) { skippedPastTimed++; continue; }
          const end = new Date(start.getTime() + 15 * 60000);
          const leadMs = leadMinutes * 60000;
          const trigger = leadMinutes > 0 && start.getTime() - leadMs > nowMs + 30000 ? `-PT${leadMinutes}M` : 'PT0S';
          const cat = CATEGORIES[t.cat] ? CATEGORIES[t.cat].label : '';
          const prio = PRIORITIES[t.priority] ? `${PRIORITIES[t.priority].label} priority` : '';
          const meta = [cat, prio, 'Daymark task'].filter(Boolean).join(' · ');
          const lines = [];
          if (t.notes && String(t.notes).trim()) lines.push(String(t.notes).trim(), '');
          lines.push(meta, `Due ${fmtFullDate(parseKey(key))} at ${fmtTime(t.time)}`);
          const description = lines.join('\n');
          const title = String(t.title || 'Task').trim();
          events.push({
            type: 'task', uid: `daymark-task-${icsUidPart(t.id)}@daymark.local`, title, description,
            alarmDescription: `${title}\nDaymark reminder · ${fmtTime(t.time)}`, start, end, trigger
          });
          timedCount++;
        }
      }
    }

    events.sort((a, b) => a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title));
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Daymark//Everyday Planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:Daymark Reminders', 'X-WR-CALDESC:Task reminders exported from Daymark'
    ];
    events.forEach(ev => {
      lines.push(
        'BEGIN:VEVENT', `UID:${ev.uid}`, `DTSTAMP:${dtstamp}`, `LAST-MODIFIED:${dtstamp}`, `SEQUENCE:${sequence}`,
        `DTSTART:${icsStamp(ev.start)}`, `DTEND:${icsStamp(ev.end)}`,
        `SUMMARY:${icsEscape(ev.title)}`, `DESCRIPTION:${icsEscape(ev.description)}`, 'CATEGORIES:Daymark', 'TRANSP:TRANSPARENT', 'STATUS:CONFIRMED',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(ev.alarmDescription)}`, `TRIGGER:${ev.trigger}`, 'END:VALARM',
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    const ics = lines.map(icsFold).join('\r\n') + '\r\n';
    return {
      ics, fileName: `daymark-reminders-${todayK}.ics`, range, rangeLabel: rangeLabels[range],
      eventCount: events.length, summaryCount, timedCount, skippedPastTimed, skippedTodaySummary, summaryTime, leadMinutes
    };
  }

  window.Daymark = {
    icon, STORAGE_KEY, CATEGORIES, CATEGORY_KEYS, PRIORITIES, MOODS, HABIT_COLORS, HABIT_ICONS,
    PROMPTS, NUDGES, VIEW_META, VIEW_ORDER,
    startOfDay, addDays, dateKey, parseKey, isValidKey, dayDiff, weekStart, weekDates, keyToUTC, offsetKey,
    monthGrid, shiftMonth, toMinutes, minutesToHHMM, fmtTime, fmtHour,
    fmtFullDate, fmtWeekday, fmtDayShort, fmtMonthDay, fmtMonthYear, relativeDay, weekRangeLabel, greetingFor,
    uid, clamp, esc, plural, truncate, catMeta, habitColorMeta, moodMeta, promptForDate,
    defaultUI, seedState, normalizeState, loadState, saveState, resetState, getState, setState,
    tasksForDate, eventsForDate, sortedEvents, sortedTasks, orderedDayTasks,
    dailyProgress, flowNote, habitStreak, habitBestStreak, habitWeekCount, weeklyHabitBars, habitConsistency, nextUp,
    buildCalendarReminders
  };
})();

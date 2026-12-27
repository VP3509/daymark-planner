/* ============================================================
   Daymark — views part 1: shell chrome, Today, Schedule
   ============================================================ */
(function () {
  'use strict';
  const D = window.Daymark;
  const { icon, esc } = D;
  const V = D.views = D.views || {};

  /* Shared timer state (lives for the session; focus minutes are persisted on completion). */
  const timer = D.timer = D.timer || { preset: 25, total: 25 * 60, remaining: 25 * 60, running: false, endsAt: null, intervalId: null };
  D.presets = [25, 50, 15];

  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const HOUR_START = 7;
  const HOUR_END = 22;
  const HOUR_PX = 44;
  const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const RING_R = 72;

  function pad2(n) { return String(n).padStart(2, '0'); }
  function monthNameLong(date) { return MONTHS_LONG[date.getMonth()]; }
  function yearOf(key) { return D.parseKey(key).getFullYear(); }
  function timeParts(hhmm) { const full = D.fmtTime(hhmm).split(' '); return { time: full[0], suffix: full[1] }; }
  function shortTime(hhmm) { return D.fmtTime(hhmm).replace(/ (AM|PM)$/, ''); }
  function timeRange(start, end) {
    const s = D.fmtTime(start), e = D.fmtTime(end);
    const ss = s.split(' ')[1], es = e.split(' ')[1];
    return ss === es ? `${s.replace(' ' + ss, '')} – ${e}` : `${s} – ${e}`;
  }
  function durationLabel(mins) {
    if (mins < 60) return `${mins}m`;
    const hours = mins / 60;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
  }
  function formatDuration(mins) {
    if (mins < 60) return `${mins} min`;
    const hours = mins / 60;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hrs`;
  }
  function wordCount(text) {
    const trimmed = String(text || '').trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }
  function promptFor(key) { return D.promptForDate(D.parseKey(key)); }

  function searchButton() {
    return `<button type="button" class="search-trigger" data-action="open-palette" aria-label="Search and jump to anything">
      ${icon('search')}<span class="label">Search</span><span class="kbd">Ctrl K</span>
    </button>`;
  }

  function pageHead(eyebrow, titleHtml, sub, actionsHtml) {
    return `<header class="page-head">
      <div class="page-head-copy">
        <span class="eyebrow"><i class="eyebrow-dot"></i>${eyebrow}</span>
        <h1 class="page-title">${titleHtml}</h1>
        <p class="page-sub">${sub}</p>
      </div>
      <div class="head-actions">${actionsHtml || searchButton()}</div>
    </header>`;
  }

  /* ---------- Small shared pieces ---------- */
  function renderHabitWeek(habit, weekDateList, todayKey) {
    const color = D.habitColorMeta(habit.color);
    return `<div class="habit-week" style="--habit:${color.hex};--habit-soft:${color.soft}">` + weekDateList.map((d, i) => {
      const key = D.dateKey(d);
      const done = !!(habit.history && habit.history[key]);
      const isToday = key === todayKey;
      const future = key > todayKey;
      const label = `${done ? 'Uncheck' : 'Check'} ${habit.name} for ${D.fmtWeekday(key)}, ${D.fmtMonthDay(key)}`;
      return `<div class="habit-day${isToday ? ' is-today' : ''}">
        <span class="habit-day-letter">${WEEK_LETTERS[i]}</span>
        <button type="button" class="day-btn${done ? ' is-done' : ''}${isToday ? ' is-today' : ''}" data-action="toggle-habit-day" data-id="${esc(habit.id)}" data-key="${key}" ${future ? 'disabled' : ''} aria-pressed="${done}" aria-label="${esc(label)}">${done ? icon('check') : d.getDate()}</button>
      </div>`;
    }).join('') + '</div>';
  }

  function renderTaskRow(task, todayKey, opts) {
    const full = opts && opts.full;
    const overdue = !task.done && task.date < todayKey;
    const meta = [];
    if (full) {
      const chipClass = task.done ? 'is-done' : (overdue ? 'is-overdue' : (task.date === todayKey ? 'is-today' : ''));
      meta.push(`<span class="due-chip ${chipClass}">${icon('calendar')} ${esc(D.relativeDay(task.date, todayKey))}${task.time ? ' · ' + D.fmtTime(task.time) : ''}</span>`);
    }
    meta.push(`<span class="cat-tag cat-${esc(task.cat)}"><i class="cat-dot"></i>${esc(D.catMeta(task.cat).label)}</span>`);
    if (full && task.priority && task.priority !== 'low') {
      meta.push(`<span class="prio-tag prio-${esc(task.priority)}"><i></i>${esc(D.PRIORITIES[task.priority].label)} priority</span>`);
    } else if (!full && task.priority === 'high' && !task.done) {
      meta.push('<span class="priority-dot" title="High priority"></span>');
    }
    if (!full && task.time) {
      meta.push(`<span class="meta-time">${icon('clock')} ${D.fmtTime(task.time)}</span>`);
    }
    return `<div class="task-row${full ? ' task-row--full' : ''}${task.done ? ' is-done' : ''}" data-task-id="${esc(task.id)}">
      <button type="button" class="task-check${task.done ? ' is-done' : ''}" role="checkbox" aria-checked="${!!task.done}" aria-label="${task.done ? 'Mark as not done' : 'Mark as done'}: ${esc(task.title)}" data-action="toggle-task" data-id="${esc(task.id)}">${icon('check')}</button>
      <div class="task-main">
        <button type="button" class="task-title-btn" data-action="edit-task" data-id="${esc(task.id)}">${esc(task.title)}</button>
        ${full && task.notes ? `<div class="task-notes-preview">${esc(task.notes)}</div>` : ''}
        <div class="task-meta">${meta.join('')}</div>
      </div>
      ${full ? `<div class="task-actions">
        <button type="button" class="icon-btn icon-btn--sm edit" data-action="edit-task" data-id="${esc(task.id)}" aria-label="Edit task: ${esc(task.title)}">${icon('edit')}</button>
        <button type="button" class="icon-btn icon-btn--sm del" data-action="delete-task" data-id="${esc(task.id)}" aria-label="Delete task: ${esc(task.title)}">${icon('trash')}</button>
      </div>` : `<button type="button" class="icon-btn row-del" data-action="delete-task" data-id="${esc(task.id)}" aria-label="Delete task: ${esc(task.title)}">${icon('trash')}</button>`}
    </div>`;
  }

  function emptyState(iconName, title, text, actionHtml) {
    return `<div class="empty-state">
      <span class="empty-icon">${icon(iconName)}</span>
      <span class="empty-title">${esc(title)}</span>
      <span class="empty-text">${esc(text)}</span>
      ${actionHtml || ''}
    </div>`;
  }

  /* ============================================================
     Sidebar + mobile chrome
     ============================================================ */
  V.renderSidebar = function () {
    const s = D.getState();
    const now = new Date();
    const todayKey = D.dateKey(now);
    const weekStartKey = D.dateKey(D.weekStart(now));
    const pendingToday = D.tasksForDate(todayKey).filter(t => !t.done).length;
    const habitsLeft = s.habits.filter(h => !(h.history && h.history[todayKey])).length;
    const openTasks = s.tasks.filter(t => !t.done).length;
    const badges = {
      today: pendingToday ? String(pendingToday) : '',
      schedule: '',
      tasks: openTasks ? String(openTasks) : '',
      habits: habitsLeft ? String(habitsLeft) : '',
      reflect: ''
    };
    const nav = D.VIEW_ORDER.map(view => {
      const meta = D.VIEW_META[view];
      return `<button type="button" class="nav-item${s.ui.view === view ? ' is-active' : ''}" data-action="nav" data-view="${view}" ${s.ui.view === view ? 'aria-current="page"' : ''}>
        ${icon(meta.icon)}<span>${meta.label}</span>${badges[view] ? `<span class="nav-badge">${badges[view]}</span>` : ''}
      </button>`;
    }).join('');

    const monthKey = s.ui.miniMonth || D.dateKey(new Date(now.getFullYear(), now.getMonth(), 1));
    const monthDate = D.parseKey(monthKey);
    const markDays = new Set();
    s.events.forEach(e => markDays.add(e.date));
    s.tasks.forEach(t => { if (!t.done) markDays.add(t.date); });
    const cells = D.monthGrid(monthKey).map(cell => {
      const classes = ['cal-day'];
      if (cell.outside) classes.push('is-outside');
      if (cell.key === todayKey) classes.push('is-today');
      if (cell.key === s.ui.selectedDate) classes.push('is-selected');
      if (!cell.outside && markDays.has(cell.key)) classes.push('has-items');
      return `<button type="button" class="${classes.join(' ')}" data-action="mini-day" data-key="${cell.key}" aria-label="${D.fmtMonthDay(cell.key)}${cell.key === todayKey ? ', today' : ''}" ${cell.outside ? 'tabindex="-1"' : ''}>${cell.day}</button>`;
    }).join('');
    const dow = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-dow">${d}</span>`).join('');

    const name = s.user.name || 'there';
    const initial = (name.trim()[0] || 'D').toUpperCase();

    return `<div class="sidebar-inner">
      <a class="brand" href="#today" data-action="nav" data-view="today" aria-label="Daymark — go to Today">
        <span class="brand-mark">${icon('flower')}</span>
        <span class="brand-word">daymark<span class="brand-dot">.</span></span>
      </a>

      <div>
        <div class="nav-section-label">Your space</div>
        <nav class="nav" aria-label="Planner sections">${nav}</nav>
      </div>

      <section class="side-cal" aria-label="Mini calendar">
        <div class="side-cal-head">
          <span class="side-cal-title">${monthNameLong(monthDate)} ${monthDate.getFullYear()}</span>
          <span class="side-cal-nav">
            <button type="button" class="icon-btn" data-action="mini-prev" aria-label="Previous month">${icon('chevron-left')}</button>
            <button type="button" class="icon-btn" data-action="mini-next" aria-label="Next month">${icon('chevron-right')}</button>
          </span>
        </div>
        <div class="cal-grid">${dow}${cells}</div>
      </section>

      <div class="side-tip">${icon('sparkles', 'icon--xs')}<span>Press <kbd>Ctrl</kbd> <kbd>K</kbd> to jump anywhere</span></div>

      <div class="profile-row">
        <span class="avatar" aria-hidden="true">${esc(initial)}</span>
        <div class="profile-meta">
          <div class="profile-name">${esc(name)}</div>
          <div class="profile-sub">Personal space</div>
        </div>
        <button type="button" class="icon-btn" data-action="open-reminders" aria-label="Calendar reminders" title="Apple Calendar reminders">${icon('bell')}</button>
        <button type="button" class="icon-btn" data-action="open-settings" aria-label="Open settings">${icon('settings')}</button>
      </div>
    </div>`;
  };

  V.renderMobileBar = function () {
    const s = D.getState();
    const initial = ((s.user.name || 'D').trim()[0] || 'D').toUpperCase();
    return `<a class="brand" href="#today" data-action="nav" data-view="today" aria-label="Daymark — go to Today">
        <span class="brand-mark">${icon('flower')}</span>
        <span class="brand-word">daymark<span class="brand-dot">.</span></span>
      </a>
      <div class="mobile-bar-actions">
        <button type="button" class="icon-btn icon-btn--soft" data-action="open-palette" aria-label="Search">${icon('search')}</button>
        <button type="button" class="icon-btn icon-btn--soft" data-action="open-reminders" aria-label="Calendar reminders">${icon('bell')}</button>
        <button type="button" class="avatar" data-action="open-settings" aria-label="Open settings">${esc(initial)}</button>
      </div>`;
  };

  V.renderMobileNav = function () {
    const s = D.getState();
    return D.VIEW_ORDER.map(view => {
      const meta = D.VIEW_META[view];
      return `<button type="button" class="mobile-nav-item${s.ui.view === view ? ' is-active' : ''}" data-action="nav" data-view="${view}" ${s.ui.view === view ? 'aria-current="page"' : ''}>${icon(meta.icon)}<span>${meta.label}</span></button>`;
    }).join('');
  };

  /* ============================================================
     Today
     ============================================================ */
  function renderPulseCard(now, todayKey) {
    const s = D.getState();
    const p = D.dailyProgress(now);
    const focus = s.focus[todayKey] || '';
    const C = 2 * Math.PI * RING_R;
    const offset = C * (1 - p.pct / 100);
    return `<section class="card pulse-card" aria-label="Daily pulse">
      <div class="pulse-content">
        <div class="pulse-eyebrow eyebrow-sm"><span class="spark">${icon('sparkles')}</span>Your daily pulse</div>
        <label class="pulse-focus-label" for="focusInput">Today's focus — what deserves your attention?</label>
        <input class="pulse-input" id="focusInput" type="text" maxlength="80" value="${esc(focus)}" placeholder="Make space for what matters." autocomplete="off" spellcheck="false">
        <div class="pulse-hint">${icon('edit')} Tap the line to make it yours</div>
        <div class="pulse-stats">
          <div class="pulse-stat">
            <div class="pulse-stat-num">${p.tasksDone}<small>/ ${p.tasksTotal}</small></div>
            <div class="pulse-stat-lbl">Tasks done</div>
          </div>
          <div class="pulse-stat">
            <div class="pulse-stat-num">${p.habitsDone}<small>/ ${p.habitsTotal}</small></div>
            <div class="pulse-stat-lbl">Habits kept</div>
          </div>
          <div class="pulse-stat">
            <div class="pulse-stat-num">${p.focusMin}<small>min</small></div>
            <div class="pulse-stat-lbl">Focused</div>
          </div>
        </div>
      </div>
      <div class="pulse-ring-wrap">
        <svg class="pulse-ring" viewBox="0 0 172 172" aria-hidden="true">
          <circle class="ring-track" cx="86" cy="86" r="${RING_R}"></circle>
          <circle class="ring-value" cx="86" cy="86" r="${RING_R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"></circle>
        </svg>
        <div class="ring-center">
          <div class="ring-pct">${p.pct}<sup>%</sup></div>
          <div class="ring-lbl">Daily flow</div>
        </div>
        <div class="ring-note">${D.flowNote(p.pct)}</div>
      </div>
    </section>`;
  }

  function renderNextUpCard(now) {
    const next = D.nextUp(now);
    if (!next) {
      return `<button type="button" class="card nextup-card" data-action="nav" data-view="schedule" aria-label="Open schedule to add an event">
        <span class="nextup-head"><span class="nextup-when">A clear horizon</span><span class="nextup-arrow">${icon('arrow-up-right')}</span></span>
        <span class="nextup-title">Nothing else on the calendar.</span>
        <span class="nextup-meta"><span>${icon('leaf')} Leave it spacious, or add something lovely.</span></span>
        <span class="nextup-foot">Open schedule ${icon('arrow-right')}</span>
      </button>`;
    }
    const e = next.event;
    return `<button type="button" class="card nextup-card" data-action="nextup" data-date="${esc(next.key)}" aria-label="Next up: ${esc(e.title)}. Open schedule.">
      <span class="nextup-head">
        <span class="nextup-when"><i class="dot"></i>${esc(next.whenLabel)}</span>
        <span class="nextup-arrow">${icon('arrow-up-right')}</span>
      </span>
      <span class="nextup-title">${esc(e.title)}</span>
      <span class="nextup-meta">
        <span>${icon('clock')} ${D.fmtTime(e.start)} – ${D.fmtTime(e.end)}</span>
        ${e.location ? `<span class="place">${icon('pin')} ${esc(e.location)}</span>` : ''}
      </span>
      <span class="nextup-foot">Open schedule ${icon('arrow-right')}</span>
    </button>`;
  }

  V.renderTimerCard = function () {
    const t = D.timer;
    const mm = Math.floor(t.remaining / 60), ss = t.remaining % 60;
    const progress = t.total ? ((t.total - t.remaining) / t.total) * 100 : 0;
    return `<section class="card timer-card" aria-label="Focus timer">
      <div class="timer-head">
        <button type="button" class="timer-preset" data-action="timer-preset" ${t.running ? 'disabled' : ''} title="Switch session length">${t.preset} min</button>
        <span class="timer-status${t.running ? ' is-running' : ''}" id="timerStatus"><i class="dot"></i>${t.running ? 'In session' : (t.remaining < t.total ? 'Paused' : 'Ready when you are')}</span>
      </div>
      <div class="timer-mid">
        <div class="timer-display"><span id="timerDisplay">${pad2(mm)}:${pad2(ss)}</span></div>
        <div class="timer-controls">
          <button type="button" class="timer-toggle" data-action="timer-toggle" aria-label="${t.running ? 'Pause focus timer' : 'Start focus timer'}">${icon(t.running ? 'pause' : 'play')}</button>
          <button type="button" class="icon-btn timer-reset" data-action="timer-reset" aria-label="Reset focus timer">${icon('reset')}</button>
        </div>
      </div>
      <div class="timer-track"><span class="timer-fill" id="timerFill" style="width:${D.clamp(progress, 0, 100).toFixed(1)}%"></span></div>
    </section>`;
  };

  function renderNowDivider(now) {
    const t = timeParts(`${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
    return `<div class="now-divider" aria-hidden="true"><span><i></i>Now · ${t.time} ${t.suffix}</span></div>`;
  }

  function renderFlowCard(now, todayKey) {
    const events = D.sortedEvents(todayKey);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    let items = [];
    let dividerDone = false;
    events.forEach(e => {
      const endMin = D.toMinutes(e.end);
      const startMin = D.toMinutes(e.start);
      if (!dividerDone && endMin > nowMin) {
        items.push(renderNowDivider(now));
        dividerDone = true;
      }
      const past = endMin <= nowMin;
      const start = timeParts(e.start);
      const dur = Math.max(5, endMin - startMin);
      const cat = D.catMeta(e.cat);
      items.push(`<button type="button" class="flow-item${past ? ' is-past' : ''}" data-action="edit-event" data-id="${esc(e.id)}" aria-label="${esc(e.title)}, ${D.fmtTime(e.start)} to ${D.fmtTime(e.end)}. Edit event.">
        <span class="flow-time">${start.time}<small>${start.suffix}</small></span>
        <span class="flow-node"><span class="flow-dot cat-${esc(e.cat)}"></span></span>
        <span class="flow-body">
          <span class="flow-title">${esc(e.title)}</span>
          <span class="flow-meta">${e.location ? `${esc(e.location)}<i class="sep"></i>` : ''}${esc(cat.label)}</span>
        </span>
        <span class="flow-end">${durationLabel(dur)}</span>
      </button>`);
    });
    if (!dividerDone && events.length) items.push(renderNowDivider(now));
    const countSub = events.length ? `${D.fmtDayShort(todayKey)} · ${D.plural(events.length, 'moment')} planned` : `${D.fmtDayShort(todayKey)} · open canvas`;
    return `<section class="card flow-card" aria-label="Today's schedule">
      <div class="card-head">
        <div>
          <h2 class="card-title">Today's flow</h2>
          <p class="card-sub">${countSub}</p>
        </div>
        <div class="card-head-tools">
          <button type="button" class="link-btn" data-action="open-schedule-date" data-key="${todayKey}">Week ${icon('arrow-right')}</button>
          <button type="button" class="icon-btn icon-btn--soft icon-btn--sm" data-action="new-event" data-date="${todayKey}" aria-label="Add event">${icon('plus')}</button>
        </div>
      </div>
      ${events.length ? `<div class="flow-list">${items.join('')}</div>` : emptyState('calendar', 'A wide-open day', 'Nothing on the calendar yet. Make a plan or leave room for serendipity.', `<button type="button" class="btn btn-soft btn-sm" data-action="new-event" data-date="${todayKey}">${icon('plus')} Add an event</button>`)}
    </section>`;
  }

  function renderTodayTasksCard(todayKey) {
    const s = D.getState();
    const tasks = D.orderedDayTasks(todayKey);
    const done = tasks.filter(t => t.done).length;
    const open = tasks.length - done;
    return `<section class="card tasks-today-card" aria-label="Today's tasks">
      <div class="card-head">
        <div>
          <h2 class="card-title">Small wins</h2>
          <p class="card-sub">${tasks.length ? `${open ? plural(open, 'thing') + ' to go' : 'All done'} · ${done} wrapped up` : 'A fresh list, when you are ready'}</p>
        </div>
        <div class="card-head-tools">
          <button type="button" class="link-btn" data-action="open-tasks-filter" data-filter="today">View all ${icon('arrow-right')}</button>
          <button type="button" class="icon-btn icon-btn--soft icon-btn--sm" data-action="new-task" data-date="${todayKey}" aria-label="Add task">${icon('plus')}</button>
        </div>
      </div>
      ${tasks.length ? `<div class="task-list">${tasks.map(t => renderTaskRow(t, todayKey, { full: false })).join('')}</div>` : emptyState('tasks', 'Nothing due today', 'A little breathing room. Add a small win if something is tugging at your attention.')}
      <form class="quick-add" data-form="quick-task" data-date="${todayKey}" autocomplete="off">
        <label class="sr-only" for="quickTaskToday">Add a task for today</label>
        <input id="quickTaskToday" type="text" maxlength="120" placeholder="Add a small win for today…">
        <button type="submit" aria-label="Add task">${icon('plus')}</button>
      </form>
    </section>`;
  }

  function plural(n, one, many) { return `${n} ${n === 1 ? one : (many || one + 's')}`; }

  function renderHabitsCard(todayKey, weekDateList) {
    const s = D.getState();
    const doneToday = s.habits.filter(h => h.history && h.history[todayKey]).length;
    const best = s.habits.reduce((max, h) => Math.max(max, D.habitBestStreak(h, todayKey)), 0);
    return `<section class="card habits-card" aria-label="Habit garden">
      <div class="card-head">
        <div>
          <h2 class="card-title">Habit garden</h2>
          <p class="card-sub">${s.habits.length ? `${doneToday} of ${s.habits.length} tended today · tap any day this week` : 'Plant something small and repeatable'}</p>
        </div>
        <div class="card-head-tools">
          <button type="button" class="icon-btn icon-btn--soft icon-btn--sm" data-action="new-habit" aria-label="Add habit">${icon('plus')}</button>
        </div>
      </div>
      ${s.habits.length ? `<div class="habit-rows">${s.habits.map(h => {
        const color = D.habitColorMeta(h.color);
        const streak = D.habitStreak(h, todayKey);
        return `<div class="habit-row" style="--habit:${color.hex};--habit-soft:${color.soft}">
          <div class="habit-id">
            <span class="habit-ico">${icon(h.icon || 'leaf')}</span>
            <div class="habit-id-text">
              <span class="habit-name">${esc(h.name)}</span>
              <span class="habit-streak">${icon('flame')} ${streak ? `${streak} day streak` : 'Start a streak today'}</span>
            </div>
          </div>
          ${renderHabitWeek(h, weekDateList, todayKey)}
        </div>`;
      }).join('')}</div>` : emptyState('habit', 'No habits planted yet', 'Start with one tiny ritual you can keep on your busiest day.', `<button type="button" class="btn btn-soft btn-sm" data-action="new-habit">${icon('plus')} New habit</button>`)}
      <div class="habits-today-foot">
        <span>${best ? `${icon('flame', 'icon--xs')} ${best} day best streak — quietly compounding.` : 'Small, repeated, powerful.'}</span>
        <button type="button" class="link-btn" data-action="nav" data-view="habits">All habits ${icon('arrow-right')}</button>
      </div>
    </section>`;
  }

  V.renderReflectMiniCard = function (todayKey) {
    const s = D.getState();
    const entry = s.journal[todayKey] || {};
    const text = entry.text || '';
    const mood = entry.mood || '';
    const prompt = entry.prompt || promptFor(todayKey);
    const saved = !!(entry.updatedAt && (text.trim() || mood));
    return `<section class="card reflect-mini" aria-label="Daily reflection">
      <div class="reflect-mini-head">
        <span class="reflect-mini-badge">${icon('reflect')} A line for today</span>
        <button type="button" class="icon-btn icon-btn--sm" data-action="open-reflect" data-key="${todayKey}" aria-label="Open journal">${icon('arrow-up-right')}</button>
      </div>
      <p class="reflect-prompt">${esc(prompt)}</p>
      <div class="mood-row" role="group" aria-label="How are you feeling today?">
        ${D.MOODS.map(m => `<button type="button" class="mood-btn${mood === m.id ? ' is-active' : ''}" data-action="set-mood-mini" data-mood="${m.id}" aria-pressed="${mood === m.id}" title="${m.label}"><span class="mood-emoji">${m.emoji}</span>${m.label}</button>`).join('')}
      </div>
      <label class="sr-only" for="miniJournal">Today's reflection</label>
      <textarea class="reflect-textarea" id="miniJournal" maxlength="600" placeholder="A sentence is enough…">${esc(text)}</textarea>
      <div class="reflect-mini-foot">
        <span class="save-state${saved ? ' is-saved' : ''}" id="miniSaveState">${saved ? icon('check') + ' Saved' : 'Only visible to you'}</span>
        <button type="button" class="link-btn" data-action="open-reflect" data-key="${todayKey}">Open journal ${icon('arrow-right')}</button>
      </div>
    </section>`;
  };

  V.renderToday = function () {
    const s = D.getState();
    const now = new Date();
    const todayKey = D.dateKey(now);
    const weekStartKey = D.dateKey(D.weekStart(now));
    const weekDateList = D.weekDates(weekStartKey);
    const name = s.user.name || 'there';
    const first = name.trim().split(/\s+/)[0] || 'there';
    return `
      ${pageHead(
        esc(D.fmtFullDate(now)),
        `${esc(D.greetingFor(now))}, <em>${esc(first)}</em>.`,
        "Here's your day, gently organized. Take what matters and let the rest wait.",
        `${searchButton()}<button type="button" class="btn btn-primary" data-action="new-task" data-date="${todayKey}">${icon('plus')} Add task</button>`
      )}
      <div class="dash-grid">
        ${renderPulseCard(now, todayKey)}
        ${renderNextUpCard(now)}
        ${V.renderTimerCard()}
        ${renderFlowCard(now, todayKey)}
        ${renderTodayTasksCard(todayKey)}
        ${renderHabitsCard(todayKey, weekDateList)}
        ${V.renderReflectMiniCard(todayKey)}
      </div>`;
  };

  /* ============================================================
     Schedule (week view)
     ============================================================ */
  function layoutDayEvents(events) {
    const items = events.map(e => ({ ...e, s: D.toMinutes(e.start), e: D.toMinutes(e.end) })).sort((a, b) => a.s - b.s || b.e - a.e);
    const groups = [];
    let group = [], groupEnd = -1;
    items.forEach(it => {
      if (group.length && it.s >= groupEnd) { groups.push(group); group = []; groupEnd = -1; }
      group.push(it);
      groupEnd = Math.max(groupEnd, it.e);
    });
    if (group.length) groups.push(group);
    const layout = new Map();
    groups.forEach(g => {
      const colEnds = [];
      g.forEach(it => {
        let col = colEnds.findIndex(end => end <= it.s);
        if (col === -1) { col = colEnds.length; colEnds.push(it.e); } else { colEnds[col] = it.e; }
        it._col = col;
      });
      g.forEach(it => { it._cols = colEnds.length; layout.set(it.id, it); });
    });
    return layout;
  }

  function renderDayColumn(date, todayKey, now) {
    const key = D.dateKey(date);
    const isToday = key === todayKey;
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const events = layoutDayEvents(D.sortedEvents(key));
    const cards = [...events.values()].map(e => {
      const top = D.clamp(((e.s - HOUR_START * 60) / 60) * HOUR_PX, 0, (HOUR_END - HOUR_START) * HOUR_PX - 16);
      const height = D.clamp(((e.e - e.s) / 60) * HOUR_PX, 18, (HOUR_END - HOUR_START) * HOUR_PX - top);
      const dur = e.e - e.s;
      const compact = dur <= 45;
      const past = key < todayKey || (isToday && e.e <= nowMin);
      const left = (e._col / e._cols) * 100;
      const width = (1 / e._cols) * 100;
      return `<button type="button" class="week-event cat-${esc(e.cat)}${compact ? ' is-compact' : ''}${dur <= 30 ? ' is-tiny' : ''}${past ? ' is-past' : ''}" style="top:${top.toFixed(1)}px;height:${height.toFixed(1)}px;left:calc(${left.toFixed(3)}% + 3px);width:calc(${width.toFixed(3)}% - 6px)" data-action="edit-event" data-id="${esc(e.id)}" title="${esc(e.title)} · ${D.fmtTime(e.start)} – ${D.fmtTime(e.end)}">
        <span class="ev-title">${esc(e.title)}</span>
        <span class="ev-time">${shortTime(e.start)}–${shortTime(e.end)}</span>
      </button>`;
    }).join('');
    let nowLine = '';
    if (isToday && nowMin >= HOUR_START * 60 && nowMin <= HOUR_END * 60) {
      const top = ((nowMin - HOUR_START * 60) / 60) * HOUR_PX;
      nowLine = `<span class="now-line" style="top:${top.toFixed(1)}px" aria-hidden="true"></span>`;
    }
    return `<div class="week-day-col${isToday ? ' is-today' : ''}${isWeekend ? ' is-weekend' : ''}" data-day-col="${key}" aria-label="${D.fmtWeekday(key)}, ${D.fmtMonthDay(key)}">
      ${cards}${nowLine}
    </div>`;
  }

  function renderAgenda(selectedKey, todayKey) {
    const d = D.parseKey(selectedKey);
    const evs = D.sortedEvents(selectedKey);
    const tasks = D.orderedDayTasks(selectedKey);
    return `<section class="card agenda-card" aria-label="Day agenda">
      <div class="agenda-date">
        <div>
          <div class="agenda-day">${d.getDate()}</div>
          <div class="agenda-month">${D.fmtWeekday(selectedKey)} · ${monthNameLong(d)}</div>
        </div>
        ${selectedKey === todayKey ? '<span class="agenda-today-tag">Today</span>' : ''}
      </div>
      <div class="agenda-section-label">Events · ${evs.length}</div>
      ${evs.length ? `<div class="agenda-events">${evs.map(e => {
        const cat = D.catMeta(e.cat);
        return `<button type="button" class="agenda-event cat-${esc(e.cat)}" data-action="edit-event" data-id="${esc(e.id)}">
          <span class="agenda-event-bar"></span>
          <span class="agenda-event-body">
            <span class="agenda-event-title">${esc(e.title)}</span>
            <span class="agenda-event-meta">${timeRange(e.start, e.end)} · ${esc(e.location || cat.label)}</span>
          </span>
        </button>`;
      }).join('')}</div>` : `<div class="agenda-empty">Nothing scheduled. Keep it spacious, or add a plan below.</div>`}
      <div class="agenda-section-label" style="margin-top:18px">Tasks due · ${tasks.length}</div>
      ${tasks.length ? `<div class="agenda-tasks">${tasks.map(t => `<div class="agenda-task${t.done ? ' is-done' : ''}">
          <button type="button" class="task-check${t.done ? ' is-done' : ''}" role="checkbox" aria-checked="${!!t.done}" aria-label="${t.done ? 'Mark as not done' : 'Mark as done'}: ${esc(t.title)}" data-action="toggle-task" data-id="${esc(t.id)}">${icon('check')}</button>
          <button type="button" class="agenda-task-title" data-action="edit-task" data-id="${esc(t.id)}">${esc(t.title)}</button>
        </div>`).join('')}</div>` : `<div class="agenda-empty">No tasks due this day.</div>`}
      <button type="button" class="btn btn-primary btn-sm" data-action="new-event" data-date="${selectedKey}">${icon('plus')} Add event</button>
    </section>`;
  }

  function renderBalance(weekDateList) {
    const minutes = {}; D.CATEGORY_KEYS.forEach(k => { minutes[k] = 0; });
    let total = 0, count = 0;
    weekDateList.forEach(d => {
      D.eventsForDate(D.dateKey(d)).forEach(e => {
        const dur = Math.max(0, D.toMinutes(e.end) - D.toMinutes(e.start));
        minutes[e.cat] = (minutes[e.cat] || 0) + dur;
        total += dur; count++;
      });
    });
    const rows = D.CATEGORY_KEYS.filter(k => minutes[k] > 0).sort((a, b) => minutes[b] - minutes[a]);
    const max = rows.length ? minutes[rows[0]] : 1;
    return `<section class="card balance-card" aria-label="Week in balance">
      <div class="card-head">
        <div>
          <h2 class="card-title">Week in balance</h2>
          <p class="card-sub">Where your planned hours are going</p>
        </div>
      </div>
      <div class="balance-total"><strong>${total ? formatDuration(total).replace(' hrs', '').replace(' min', '') : '0'}</strong><span>${total && total < 60 ? 'minutes planned' : 'hours planned'}</span></div>
      <div class="balance-caption">${count ? `${D.plural(count, 'event')} across ${D.plural(weekDateList.length, 'day')}` : 'A blank canvas of a week.'}</div>
      ${rows.length ? `<div class="balance-rows">${rows.map(k => `<div class="balance-row">
        <div class="balance-row-top"><span><i class="cat-dot cat-${k}"></i>${esc(D.CATEGORIES[k].label)}</span><small>${formatDuration(minutes[k])}</small></div>
        <div class="balance-track"><span class="balance-fill cat-${k}" style="width:${Math.max(4, Math.round((minutes[k] / max) * 100))}%"></span></div>
      </div>`).join('')}</div>` : `<div class="agenda-empty">Add a few events and you'll see the shape of your week here.</div>`}
    </section>`;
  }

  V.renderSchedule = function () {
    const s = D.getState();
    const now = new Date();
    const todayKey = D.dateKey(now);
    const weekStartKey = s.ui.calWeekStart || D.dateKey(D.weekStart(now));
    const weekDateList = D.weekDates(weekStartKey);
    const weekKeys = weekDateList.map(d => D.dateKey(d));
    const currentWeek = weekStartKey === D.dateKey(D.weekStart(now));
    if (!weekKeys.includes(s.ui.selectedDate)) s.ui.selectedDate = currentWeek ? todayKey : weekKeys[0];
    const selectedKey = s.ui.selectedDate;
    const hours = [];
    for (let h = HOUR_START; h < HOUR_END; h++) hours.push(h);

    const dayHeads = weekDateList.map(d => {
      const key = D.dateKey(d);
      const count = D.eventsForDate(key).length;
      return `<button type="button" class="week-day-head${key === todayKey ? ' is-today' : ''}${key === selectedKey ? ' is-selected' : ''}" data-action="select-day" data-key="${key}" aria-label="${D.fmtWeekday(key)} ${D.fmtMonthDay(key)}, ${D.plural(count, 'event')}. Show this day's agenda." aria-pressed="${key === selectedKey}">
        <span class="dow">${D.fmtDayShort(key)}</span>
        <span class="dom">${d.getDate()}</span>
        <span class="dom-count">${count ? `<i></i>${count}` : '&nbsp;'}</span>
      </button>`;
    }).join('');

    return `
      ${pageHead(
        'Schedule <i class="eyebrow-dot"></i> Week view',
        'Your week, <em>beautifully</em> balanced.',
        'See the shape of your week at a glance. Click an open slot to add something, or an event to reshape it.',
        `${searchButton()}<button type="button" class="btn btn-primary" data-action="new-event" data-date="${selectedKey}">${icon('plus')} Add event</button>`
      )}
      <div class="schedule-layout">
        <section class="card cal-card" aria-label="Week calendar">
          <div class="cal-toolbar">
            <div class="cal-toolbar-left">
              <div class="cal-month">${D.weekRangeLabel(weekStartKey)}<small>${currentWeek ? 'This week' : 'Week view'}</small></div>
            </div>
            <div class="cal-toolbar-right" style="display:flex;align-items:center;gap:8px">
              <button type="button" class="btn btn-soft btn-sm" data-action="cal-today">Today</button>
              <div class="cal-nav" role="group" aria-label="Change week">
                <button type="button" class="icon-btn" data-action="cal-prev" aria-label="Previous week">${icon('chevron-left')}</button>
                <button type="button" class="icon-btn" data-action="cal-next" aria-label="Next week">${icon('chevron-right')}</button>
              </div>
            </div>
          </div>
          <div class="week-scroll">
            <div class="week-cal">
              <div class="week-head">
                <div class="week-head-corner">Time</div>
                ${dayHeads}
              </div>
              <div class="week-body" id="weekBody">
                <div class="week-time-col" aria-hidden="true">${hours.map(h => `<div class="week-time">${D.fmtHour(h)}</div>`).join('')}</div>
                ${weekDateList.map(d => renderDayColumn(d, todayKey, now)).join('')}
              </div>
            </div>
          </div>
          <div class="cal-legend">
            ${D.CATEGORY_KEYS.map(k => `<span><i class="cat-dot cat-${k}"></i>${esc(D.CATEGORIES[k].label)}</span>`).join('')}
            <span class="cal-hint">${icon('plus')} Click an empty slot to add</span>
            <span class="cal-hint cal-hint--touch">${icon('move-right')} Swipe the calendar sideways to see the full week</span>
          </div>
        </section>
        <aside class="side-stack">
          ${renderAgenda(selectedKey, todayKey)}
          ${renderBalance(weekDateList)}
        </aside>
      </div>`;
  };

  /* Export shared helpers for part 2 and the controller */
  V.helpers = { searchButton, pageHead, emptyState, renderTaskRow, renderHabitWeek, timeParts, monthNameLong, yearOf, wordCount, promptFor, formatDuration, WEEK_LETTERS, pad2, plural };
})();

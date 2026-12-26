/* ============================================================
   Daymark — views part 2: Tasks, Habits, Reflect, shell render
   ============================================================ */
(function () {
  'use strict';
  const D = window.Daymark;
  const { icon, esc } = D;
  const V = D.views;
  const H = V.helpers;
  const { searchButton, pageHead, emptyState, renderTaskRow, renderHabitWeek, timeParts, wordCount, promptFor } = H;

  function plural(n, one, many) { return `${n} ${n === 1 ? one : (many || one + 's')}`; }

  /* ============================================================
     Tasks
     ============================================================ */
  function taskCounts() {
    const s = D.getState();
    const todayKey = D.dateKey(new Date());
    return {
      all: s.tasks.length,
      today: s.tasks.filter(t => t.date === todayKey).length,
      upcoming: s.tasks.filter(t => !t.done && t.date > todayKey).length,
      done: s.tasks.filter(t => t.done).length
    };
  }

  function timeOrEnd(t) { return t.time ? D.toMinutes(t.time) : 24 * 60; }
  function byDateTime(a, b) {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const diff = timeOrEnd(a) - timeOrEnd(b);
    if (diff !== 0) return diff;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  }
  function byCompletedDesc(a, b) { return String(b.completedAt || '').localeCompare(String(a.completedAt || '')); }

  function getFilteredTasks() {
    const s = D.getState();
    const ui = s.ui;
    const todayKey = D.dateKey(new Date());
    const q = String(ui.taskSearch || '').trim().toLowerCase();
    let list = s.tasks.filter(t => {
      if (ui.taskCat !== 'all' && t.cat !== ui.taskCat) return false;
      if (q && !(`${t.title} ${t.notes || ''}`.toLowerCase().includes(q))) return false;
      if (ui.taskFilter === 'today') return t.date === todayKey;
      if (ui.taskFilter === 'upcoming') return !t.done && t.date > todayKey;
      if (ui.taskFilter === 'done') return t.done;
      return true;
    });
    return list;
  }

  function buildTaskGroups(list) {
    const s = D.getState();
    const ui = s.ui;
    const todayKey = D.dateKey(new Date());
    const tomorrowKey = D.offsetKey(todayKey, 1);
    const active = list.filter(t => !t.done).sort(byDateTime);
    const done = list.filter(t => t.done).sort(byCompletedDesc);
    const groups = [];
    if (ui.taskFilter === 'done') {
      if (done.length) groups.push({ label: 'Wrapped up', tone: 'done', items: done });
      return groups;
    }
    if (ui.taskFilter === 'all') {
      const buckets = [
        { id: 'overdue', label: 'Overdue', tone: 'overdue', items: [] },
        { id: 'today', label: 'Today', tone: 'today', items: [] },
        { id: 'tomorrow', label: 'Tomorrow', tone: '', items: [] },
        { id: 'upcoming', label: 'Upcoming', tone: '', items: [] }
      ];
      const map = Object.fromEntries(buckets.map(b => [b.id, b]));
      active.forEach(t => {
        const id = t.date < todayKey ? 'overdue' : (t.date === todayKey ? 'today' : (t.date === tomorrowKey ? 'tomorrow' : 'upcoming'));
        map[id].items.push(t);
      });
      buckets.forEach(b => { if (b.items.length) groups.push(b); });
    } else if (active.length) {
      groups.push({
        label: ui.taskFilter === 'today' ? 'Today' : 'Coming up',
        tone: ui.taskFilter === 'today' ? 'today' : '',
        items: active
      });
    }
    if (done.length) groups.push({ label: 'Wrapped up', tone: 'done', items: done });
    return groups;
  }

  function buildTaskBoardHtml() {
    const s = D.getState();
    const todayKey = D.dateKey(new Date());
    const list = getFilteredTasks();
    const groups = buildTaskGroups(list);
    const q = String(s.ui.taskSearch || '').trim();
    const filtered = q || s.ui.taskCat !== 'all' || s.ui.taskFilter !== 'all';
    const openAll = s.tasks.filter(t => !t.done).length;
    const doneAll = s.tasks.filter(t => t.done).length;
    const rows = groups.length
      ? groups.map(g => `<div class="task-group">
          <div class="task-group-label${g.tone === 'overdue' ? ' is-overdue' : ''}">${esc(g.label)} <em>${g.items.length}</em></div>
          ${g.items.map(t => renderTaskRow(t, todayKey, { full: true })).join('')}
        </div>`).join('')
      : emptyState(
          filtered ? 'search' : 'sparkles',
          filtered ? 'No tasks match those filters' : 'A clean slate',
          filtered ? 'Try a different search, area, or filter to see what else is waiting.' : 'Nothing on your plate yet. Add the first small thing — or leave it delightfully empty.',
          filtered
            ? `<button type="button" class="btn btn-soft btn-sm" data-action="clear-task-filters">Clear filters</button>`
            : `<button type="button" class="btn btn-primary btn-sm" data-action="new-task" data-date="${todayKey}">${icon('plus')} Add a task</button>`
        );
    const body = `<form class="quick-add board-quick-add" data-form="quick-task" data-date="${todayKey}" autocomplete="off">
        <label class="sr-only" for="quickTaskBoard">Add a task for today</label>
        <input id="quickTaskBoard" type="text" maxlength="120" placeholder="Add a task for today and press Enter…">
        <button type="submit" aria-label="Add task">${icon('plus')}</button>
      </form>
      ${rows}`;
    const foot = `<span>Showing ${list.length} of ${plural(s.tasks.length, 'task')}</span><span>${openAll} open · ${doneAll} completed</span>`;
    return { body, foot, list, groups };
  }

  V.updateTaskBoard = function () {
    const bodyEl = document.getElementById('taskBoardBody');
    const footEl = document.getElementById('taskBoardFoot');
    if (!bodyEl || !footEl) return;
    const html = buildTaskBoardHtml();
    bodyEl.innerHTML = html.body;
    footEl.innerHTML = html.foot;
  };

  V.renderTasks = function () {
    const s = D.getState();
    const counts = taskCounts();
    const total = s.tasks.length;
    const done = counts.done;
    const open = total - done;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const tabs = [
      { id: 'all', label: 'All', count: counts.all },
      { id: 'today', label: 'Today', count: counts.today },
      { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
      { id: 'done', label: 'Done', count: counts.done }
    ].map(tab => `<button type="button" class="filter-tab${s.ui.taskFilter === tab.id ? ' is-active' : ''}" data-action="task-filter" data-filter="${tab.id}" aria-pressed="${s.ui.taskFilter === tab.id}">${tab.label}<small>${tab.count}</small></button>`).join('');

    const catOptions = `<option value="all"${s.ui.taskCat === 'all' ? ' selected' : ''}>All areas</option>` + D.CATEGORY_KEYS.map(k => `<option value="${k}"${s.ui.taskCat === k ? ' selected' : ''}>${esc(D.CATEGORIES[k].label)}</option>`).join('');

    const board = buildTaskBoardHtml();
    const momentumCopy = total === 0
      ? 'A blank list is full of possibility. Start with one small thing.'
      : (pct >= 80 ? 'Beautifully on top of things. Keep the finish line in sight.'
        : (pct >= 50 ? "More than halfway there. Your future self says thanks."
          : (pct >= 20 ? 'Steady progress. Pick one small thing and let it count.'
            : (pct > 0 ? 'Every checked box is a tiny weight lifted.' : 'A fresh start. Choose the smallest first step.'))));

    const openByCat = {};
    D.CATEGORY_KEYS.forEach(k => { openByCat[k] = s.tasks.filter(t => !t.done && t.cat === k).length; });
    const areaRows = D.CATEGORY_KEYS.filter(k => openByCat[k] > 0).sort((a, b) => openByCat[b] - openByCat[a]);
    const areaMax = areaRows.length ? openByCat[areaRows[0]] : 1;
    const nudge = D.NUDGES[new Date().getDate() % D.NUDGES.length];

    return `
      ${pageHead(
        `Tasks <i class="eyebrow-dot"></i> ${open ? plural(open, 'open item') : 'All clear'}`,
        'Everything on your <em>plate</em>.',
        "A single place for all the little things. Check them off, reshuffle them, or let some wait until tomorrow.",
        `${searchButton()}<button type="button" class="btn btn-primary" data-action="new-task" data-date="${D.dateKey(new Date())}">${icon('plus')} Add task</button>`
      )}
      <div class="tasks-layout">
        <section class="card task-board" aria-label="Task list">
          <div class="board-toolbar">
            <div class="filter-tabs" role="group" aria-label="Filter tasks">${tabs}</div>
            <div class="board-tools">
              <label class="board-search">
                ${icon('search')}<span class="sr-only">Search tasks</span>
                <input id="taskSearch" type="search" placeholder="Search tasks…" value="${esc(s.ui.taskSearch || '')}" autocomplete="off">
              </label>
              <label>
                <span class="sr-only">Filter by area</span>
                <select class="select-pill" id="taskCatFilter">${catOptions}</select>
              </label>
            </div>
          </div>
          <div class="board-body" id="taskBoardBody">${board.body}</div>
          <div class="board-foot" id="taskBoardFoot">${board.foot}</div>
        </section>
        <aside class="side-stack">
          <section class="card momentum-card" aria-label="Task momentum">
            <div class="momentum-top"><span class="momentum-badge">${icon('sparkles')} Momentum</span><span class="pill" style="background:rgba(255,255,255,.55);border-color:transparent">${total ? plural(total, 'task') : 'No tasks yet'}</span></div>
            <div class="momentum-number">${pct}<sup>%</sup></div>
            <p class="momentum-copy">${momentumCopy}</p>
            <div class="momentum-bar"><span style="width:${pct}%"></span></div>
            <div class="momentum-foot"><span>${done} WRAPPED UP</span><span>${open} OPEN</span></div>
          </section>
          <section class="card areas-card" aria-label="Open tasks by area">
            <div class="card-head">
              <div>
                <h2 class="card-title">Open by area</h2>
                <p class="card-sub">Where your attention is headed</p>
              </div>
            </div>
            ${areaRows.length ? `<div class="areas-rows">${areaRows.map(k => `<div class="balance-row">
              <div class="areas-row-top"><span><i class="cat-dot cat-${k}"></i>${esc(D.CATEGORIES[k].label)}</span><small>${plural(openByCat[k], 'task')}</small></div>
              <div class="balance-track"><span class="balance-fill cat-${k}" style="width:${Math.max(6, Math.round((openByCat[k] / areaMax) * 100))}%"></span></div>
            </div>`).join('')}</div>` : `<div class="agenda-empty">Nothing open in any area. Enjoy the clear desk.</div>`}
          </section>
          <section class="card tip-card" aria-label="A gentle nudge">
            <span class="eyebrow-sm">${icon('quote')} A gentle nudge</span>
            <p class="tip-quote">${esc(nudge)}</p>
            <p class="tip-by">— for today</p>
          </section>
        </aside>
      </div>`;
  };

  /* ============================================================
     Habits
     ============================================================ */
  V.renderHabits = function () {
    const s = D.getState();
    const now = new Date();
    const todayKey = D.dateKey(now);
    const weekStartKey = D.dateKey(D.weekStart(now));
    const weekDateList = D.weekDates(weekStartKey);
    const elapsedDays = weekDateList.filter(d => D.dateKey(d) <= todayKey).length;
    const cons = D.habitConsistency();
    const bars = D.weeklyHabitBars(todayKey);
    const weekLabel = `${D.fmtMonthDay(D.dateKey(weekDateList[0]))} – ${D.fmtMonthDay(D.dateKey(weekDateList[6]))}`;

    const hero = `<section class="card habits-hero" aria-label="Weekly habit consistency">
      <div class="habits-hero-copy">
        <span class="eyebrow-sm">${icon('sparkles')} Weekly consistency</span>
        <h2 class="habits-hero-title">A little every day adds up to <em>a lot</em>.</h2>
        <p class="habits-hero-sub">${s.habits.length ? `You've kept ${cons.done} of ${cons.possible} intentions so far this week${cons.possible ? ` — that's ${cons.pct}%` : ''}. Tap any day below to check in.` : 'Plant your first habit and watch this space fill up with quiet progress.'}</p>
        <div class="habits-hero-stats">
          <div class="hero-stat"><strong>${cons.pct}%</strong><span>This week</span></div>
          <div class="hero-stat"><strong>${cons.best}</strong><span>Best streak</span></div>
          <div class="hero-stat"><strong>${cons.perfectDays}</strong><span>${cons.perfectDays === 1 ? 'Perfect day' : 'Perfect days'}</span></div>
        </div>
      </div>
      <div class="week-bars-wrap">
        <div class="week-bars-head"><span>This week's rhythm</span><b>${weekLabel}</b></div>
        <div class="week-bars" role="img" aria-label="Daily habit completion for this week">
          ${bars.map(b => `<div class="week-bar-col${b.isToday ? ' is-today' : ''}${b.isFuture ? ' is-future' : ''}" title="${D.fmtWeekday(b.key)} ${D.fmtMonthDay(b.key)}: ${b.isFuture ? 'upcoming' : b.pct + '%'}">
            <span class="week-bar-pct">${b.isFuture ? '' : b.pct + '%'}</span>
            <span class="week-bar-track"><span class="week-bar-fill" style="height:${Math.max(4, b.pct)}%"></span></span>
            <span class="week-bar-letter">${b.letter}</span>
          </div>`).join('')}
        </div>
      </div>
    </section>`;

    const cards = s.habits.length
      ? `<div class="habits-grid">${s.habits.map(h => {
          const color = D.habitColorMeta(h.color);
          const streak = D.habitStreak(h, todayKey);
          const best = D.habitBestStreak(h, todayKey);
          const count = D.habitWeekCount(h, weekStartKey, todayKey);
          const pct = elapsedDays ? Math.round((count / elapsedDays) * 100) : 0;
          return `<article class="card habit-card" style="--habit:${color.hex};--habit-soft:${color.soft}">
            <div class="habit-card-head">
              <div class="habit-card-id">
                <span class="habit-ico">${icon(h.icon || 'leaf')}</span>
                <div>
                  <h3 class="habit-card-name">${esc(h.name)}</h3>
                  ${h.note ? `<p class="habit-card-note">${esc(h.note)}</p>` : ''}
                </div>
              </div>
              <div class="habit-card-tools">
                <button type="button" class="icon-btn edit" data-action="edit-habit" data-id="${esc(h.id)}" aria-label="Edit habit: ${esc(h.name)}">${icon('edit')}</button>
                <button type="button" class="icon-btn del" data-action="delete-habit" data-id="${esc(h.id)}" aria-label="Delete habit: ${esc(h.name)}">${icon('trash')}</button>
              </div>
            </div>
            <div class="habit-card-week">${renderHabitWeek(h, weekDateList, todayKey)}</div>
            <div class="habit-card-foot">
              <span class="habit-card-streak">${icon('flame')} ${streak ? `${plural(streak, 'day')} streak` : 'Start a streak today'}</span>
              <span class="habit-card-weekcount"><b>${count}</b> / ${elapsedDays} this week</span>
            </div>
            <div class="habit-week-progress" aria-hidden="true"><span style="width:${pct}%"></span></div>
            <p class="habit-card-best">${best ? `Personal best · ${plural(best, 'day')}` : 'Your first check-in is a personal best.'}</p>
          </article>`;
        }).join('')}</div>`
      : `<div class="card empty-state habits-empty">
          <span class="empty-icon">${icon('habit')}</span>
          <span class="empty-title">Nothing planted yet</span>
          <span class="empty-text">Start with one tiny ritual you can keep even on your busiest day. You can always add more later.</span>
          <button type="button" class="btn btn-primary" data-action="new-habit">${icon('plus')} Create your first habit</button>
        </div>`;

    return `
      ${pageHead(
        `Habits <i class="eyebrow-dot"></i> ${s.habits.length ? plural(s.habits.length, 'ritual') : 'Fresh soil'}`,
        'Tiny habits, <em>big</em> momentum.',
        'Consistency over perfection. Check in on any day up to today — future days stay open.',
        `${searchButton()}<button type="button" class="btn btn-primary" data-action="new-habit">${icon('plus')} New habit</button>`
      )}
      ${hero}
      ${cards}`;
  };

  /* ============================================================
     Reflect
     ============================================================ */
  function moodButtons(selected, action) {
    return D.MOODS.map(m => `<button type="button" class="mood-btn${selected === m.id ? ' is-active' : ''}" data-action="${action}" data-mood="${m.id}" aria-pressed="${selected === m.id}"><span class="mood-emoji">${m.emoji}</span>${m.label}</button>`).join('');
  }

  V.renderReflect = function () {
    const s = D.getState();
    const now = new Date();
    const todayKey = D.dateKey(now);
    let reflectDate = s.ui.reflectDate || todayKey;
    if (!D.isValidKey(reflectDate) || reflectDate > todayKey) reflectDate = todayKey;
    s.ui.reflectDate = reflectDate;
    const date = D.parseKey(reflectDate);
    const entry = s.journal[reflectDate] || {};
    const text = entry.text || '';
    const mood = entry.mood || '';
    const prompt = entry.prompt || promptFor(reflectDate);
    const hasContent = !!(text.trim() || mood);
    const saved = !!(entry.updatedAt && hasContent);
    const words = wordCount(text);
    const diffYear = date.getFullYear() !== now.getFullYear();

    const weekStartKey = D.dateKey(D.weekStart(now));
    const weekDateList = D.weekDates(weekStartKey);
    const moodWeek = `<section class="card mood-week-card" aria-label="Mood this week">
      <div class="card-head">
        <div>
          <h2 class="card-title">Mood weather</h2>
          <p class="card-sub">A gentle look at your week</p>
        </div>
      </div>
      <div class="mood-week-grid">
        ${weekDateList.map((d, i) => {
          const key = D.dateKey(d);
          const e = s.journal[key] || {};
          const m = D.moodMeta(e.mood);
          const future = key > todayKey;
          const label = future ? `${D.fmtWeekday(key)} ${D.fmtMonthDay(key)}, upcoming` : `${D.fmtWeekday(key)} ${D.fmtMonthDay(key)}${m ? ', feeling ' + m.label : ', no entry yet'}. Open this day.`;
          return `<button type="button" class="mood-week-day${key === todayKey ? ' is-today' : ''}${key === reflectDate ? ' is-selected' : ''}" data-action="select-reflection" data-key="${key}" ${future ? 'disabled' : ''} aria-label="${esc(label)}" aria-pressed="${key === reflectDate}">
            <span class="d">${H.WEEK_LETTERS[i]}</span>
            <span class="mood-week-emoji${m ? '' : ' is-empty'}">${m ? m.emoji : '·'}</span>
            <span class="n">${d.getDate()}</span>
          </button>`;
        }).join('')}
      </div>
    </section>`;

    const entries = Object.keys(s.journal)
      .filter(k => D.isValidKey(k) && k <= todayKey && s.journal[k] && ((s.journal[k].text || '').trim() || s.journal[k].mood))
      .sort((a, b) => b.localeCompare(a));
    const pastCard = `<section class="card past-card" aria-label="Past reflections">
      <div class="card-head">
        <div>
          <h2 class="card-title">Little time capsules</h2>
          <p class="card-sub">${entries.length ? `${plural(entries.length, 'reflection')} saved` : 'Your reflections gather here'}</p>
        </div>
      </div>
      ${entries.length ? `<div class="entry-list">${entries.slice(0, 12).map(key => {
        const e = s.journal[key];
        const m = D.moodMeta(e.mood);
        const preview = (e.text || '').trim() || (m ? `Feeling ${m.label.toLowerCase()} today.` : 'A quiet note to self.');
        return `<button type="button" class="entry-item${key === reflectDate ? ' is-active' : ''}" data-action="select-reflection" data-key="${key}" aria-pressed="${key === reflectDate}">
          <span class="entry-emoji" aria-hidden="true">${m ? m.emoji : '✎'}</span>
          <span class="entry-body">
            <span class="entry-date">${esc(D.relativeDay(key, todayKey))} · ${esc(D.fmtMonthDay(key))}<small>${m ? esc(m.label) : 'Note'}</small></span>
            <span class="entry-excerpt">${esc(preview)}</span>
          </span>
        </button>`;
      }).join('')}</div>` : emptyState('reflect', 'No entries yet', 'Your reflections will gather here, one day at a time.')}
    </section>`;

    const nudge = D.NUDGES[now.getDate() % D.NUDGES.length];
    const nudgeCard = `<section class="card nudge-card" aria-label="A gentle nudge">
      <span class="eyebrow-sm">${icon('quote')} A gentle nudge</span>
      <p class="nudge-quote">${esc(nudge)}</p>
      <p class="nudge-by">— for today</p>
    </section>`;

    const actions = `${searchButton()}${reflectDate !== todayKey ? `<button type="button" class="btn btn-soft" data-action="reflect-today">${icon('arrow-left')} Back to today</button>` : ''}`;

    return `
      ${pageHead(
        `Reflect <i class="eyebrow-dot"></i> A daily pause`,
        'A moment to <em>look back</em>.',
        'A few honest lines about the day. No audience, no pressure — just a place to notice how life feels from the inside.',
        actions
      )}
      <div class="reflect-layout">
        <section class="card journal-card" data-journal-date="${reflectDate}" aria-label="Journal editor">
          <div class="journal-top">
            <span class="journal-date-badge">${icon('calendar')} ${reflectDate === todayKey ? 'Today' : D.fmtWeekday(reflectDate)} · ${D.fmtMonthDay(reflectDate)}${diffYear ? ', ' + date.getFullYear() : ''}</span>
            <span class="save-state${saved ? ' is-saved' : ''}" id="journalSaveState">${saved ? icon('check') + ' Saved' : icon('heart') + ' Only visible to you'}</span>
          </div>
          <div class="journal-prompt-label">${reflectDate === todayKey ? 'A prompt for today' : 'A prompt for this day'}</div>
          <h2 class="journal-prompt" id="journalPrompt">${esc(prompt)}</h2>
          <div class="journal-moods" role="group" aria-label="How did this day feel?">
            <span class="label">Mood</span>${moodButtons(mood, 'set-mood-journal')}
          </div>
          <label class="sr-only" for="journalEditor">Journal entry for ${D.fmtMonthDay(reflectDate)}</label>
          <textarea class="journal-textarea" id="journalEditor" maxlength="4000" placeholder="Start anywhere. A sentence is enough…">${esc(text)}</textarea>
          <div class="journal-foot">
            <div class="journal-foot-left">
              <span class="word-count" id="journalWordCount">${plural(words, 'word')}</span>
              <span class="journal-history-hint">${icon('sparkles')} Saved automatically</span>
            </div>
            <button type="button" class="link-btn" id="journalClearBtn" data-action="delete-reflection" data-key="${reflectDate}" ${hasContent ? '' : 'hidden'}>${icon('trash')} Clear entry</button>
          </div>
        </section>
        <aside class="side-stack">
          ${moodWeek}
          ${pastCard}
          ${nudgeCard}
        </aside>
      </div>`;
  };

  /* ============================================================
     View switch + full shell
     ============================================================ */
  V.renderView = function () {
    const s = D.getState();
    switch (s.ui.view) {
      case 'schedule': return V.renderSchedule();
      case 'tasks': return V.renderTasks();
      case 'habits': return V.renderHabits();
      case 'reflect': return V.renderReflect();
      case 'today':
      default: return V.renderToday();
    }
  };

  V.renderShell = function (opts) {
    const s = D.getState();
    const sidebar = document.getElementById('sidebar');
    const mobileBar = document.getElementById('mobileBar');
    const mobileNav = document.getElementById('mobileNav');
    const viewEl = document.getElementById('view');
    if (!sidebar || !viewEl) return;
    sidebar.innerHTML = V.renderSidebar();
    mobileBar.innerHTML = V.renderMobileBar();
    mobileNav.innerHTML = V.renderMobileNav();
    viewEl.className = `view${s.ui.view === 'schedule' ? ' view--wide' : ''}${opts && opts.quiet ? ' view--quiet' : ''}`;
    viewEl.innerHTML = V.renderView();
    document.title = `${D.VIEW_META[s.ui.view].label} · Daymark`;
    document.body.dataset.view = s.ui.view;
  };

  V.plural = plural;
})();

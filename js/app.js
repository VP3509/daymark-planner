/* ============================================================
   Daymark — controller: interactions, modals, palette, timer
   ============================================================ */
(function () {
  'use strict';
  const D = window.Daymark;
  const V = D.views;
  const { icon, esc } = D;

  const HOUR_START = 7, HOUR_END = 22, HOUR_PX = 44;
  const S = () => D.getState();
  const todayKey = () => D.dateKey(new Date());

  let hasRendered = false;
  let modalOpen = false;
  let lastFocus = null;
  let palette = null;
  let paletteLastFocus = null;
  let miniSaveTimer = null;
  let journalSaveTimer = null;
  let focusSaveTimer = null;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isOtherIOSBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
  const INSTALL_TIP_KEY = 'daymark.install-tip.v1';
  const APP_BUILD = '3';
  const REMINDER_PREFS_KEY = 'daymark.reminders.v1';
  const DEFAULT_REMINDER_PREFS = { range: '7', summaryTime: '08:00', leadMinutes: 10, includeSummary: true, includeTimed: true };
  let reminderFileUrl = null;

  function isStandalone() {
    return window.navigator.standalone === true || (!!window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }

  /* ============================================================
     Rendering & feedback
     ============================================================ */
  /* On narrow screens the week canvas scrolls sideways — start it on the selected day. */
  function alignWeekScroll() {
    const scroller = document.querySelector('.week-scroll');
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 8) return;
    const col = scroller.querySelector(`.week-day-col[data-day-col="${S().ui.selectedDate}"]`);
    if (!col) return;
    const timeCol = scroller.querySelector('.week-time-col');
    const timeW = timeCol ? timeCol.getBoundingClientRect().width : 56;
    scroller.scrollLeft = Math.max(0, Math.round(col.offsetLeft - timeW - 4));
  }
  function renderAll(quiet) {
    V.renderShell({ quiet: !!quiet });
    alignWeekScroll();
    hasRendered = true;
  }

  /* ============================================================
     Add-to-Home-Screen tip (iOS Safari) + offline service worker
     ============================================================ */
  function dismissInstallTip() {
    try { window.localStorage.setItem(INSTALL_TIP_KEY, 'dismissed'); } catch (err) { /* private mode */ }
    const root = document.getElementById('installTip');
    if (root) root.hidden = true;
  }
  function maybeShowInstallTip() {
    const root = document.getElementById('installTip');
    if (!root) return;
    if (!isIOS || isStandalone()) { root.hidden = true; return; }
    let dismissed = false;
    try { dismissed = window.localStorage.getItem(INSTALL_TIP_KEY) === 'dismissed'; } catch (err) { /* ignore */ }
    if (dismissed) { root.hidden = true; return; }
    const copy = isOtherIOSBrowser
      ? 'Open this page in <b>Safari</b>, tap Share, then <b>Add to Home Screen</b>.'
      : `Tap ${icon('share')} <b>Share</b>, then <b>Add to Home Screen</b>.`;
    root.innerHTML = `<span class="install-tip-ico">${icon('flower')}</span>
      <div class="install-tip-copy">
        <strong>Use Daymark like an app</strong>
        <span>${copy}</span>
      </div>
      <button type="button" class="icon-btn install-tip-close" data-action="dismiss-install-tip" aria-label="Dismiss install tip">${icon('x')}</button>`;
    root.hidden = false;
  }
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(window.location.protocol)) return;
    const hadController = !!navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      /* A newer service worker took over after an update: load the new app shell. */
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    const register = () => navigator.serviceWorker.register('./sw.js').then(reg => {
      const checkForUpdate = () => {
        if (document.visibilityState === 'hidden') return;
        try { reg.update().catch(() => { /* stay on the cached version offline */ }); } catch (err) { /* ignore */ }
      };
      document.addEventListener('visibilitychange', checkForUpdate);
      window.addEventListener('pageshow', checkForUpdate);
    }).catch(() => { /* offline support is optional */ });
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }
  function scrollTop() {
    window.scrollTo({ top: 0, behavior: hasRendered ? 'smooth' : 'auto' });
  }
  function afterMutation(message, opts) {
    D.saveState();
    renderAll(true);
    if (message) showToast(message, opts);
  }
  function showToast(message, opts) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast' + (opts && opts.warm ? ' toast--warm' : '');
    el.innerHTML = `<span class="toast-icon">${icon((opts && opts.icon) || 'check')}</span><span>${esc(message)}</span>`;
    while (root.children.length >= 3) root.firstElementChild.remove();
    root.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('is-leaving');
      window.setTimeout(() => el.remove(), 280);
    }, (opts && opts.duration) || 2600);
  }
  function setSaveIndicator(id, text, saved, iconName) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('is-saved', !!saved);
    el.innerHTML = saved ? `${icon(iconName || 'check')} ${esc(text)}` : esc(text);
  }
  function persistFocusNow() {
    window.clearTimeout(focusSaveTimer);
    D.saveState();
  }
  function setHash(view) {
    try { window.history.replaceState(null, '', `#${view}`); } catch (err) { /* file:// or restricted history: harmless */ }
  }
  function navTo(view) {
    const s = S();
    s.ui.view = view;
    setHash(view);
    D.saveState();
    renderAll(false);
    scrollTop();
  }

  /* ============================================================
     Focus timer
     ============================================================ */
  function refreshTimerCard(refocus) {
    const el = document.querySelector('.timer-card');
    if (!el) return;
    el.outerHTML = V.renderTimerCard();
    if (refocus) {
      const btn = document.querySelector('.timer-toggle');
      if (btn) btn.focus({ preventScroll: true });
    }
  }
  function updateTimerDom() {
    const t = D.timer;
    const display = document.getElementById('timerDisplay');
    if (display) display.textContent = `${String(Math.floor(t.remaining / 60)).padStart(2, '0')}:${String(t.remaining % 60).padStart(2, '0')}`;
    const fill = document.getElementById('timerFill');
    if (fill) fill.style.width = `${D.clamp(t.total ? ((t.total - t.remaining) / t.total) * 100 : 0, 0, 100).toFixed(1)}%`;
  }
  function clearTimerInterval() {
    const t = D.timer;
    if (t.intervalId) { window.clearInterval(t.intervalId); t.intervalId = null; }
  }
  function tickTimer() {
    const t = D.timer;
    if (!t.running) return;
    const next = Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
    if (next !== t.remaining) { t.remaining = next; updateTimerDom(); }
    if (next <= 0) completeTimer();
  }
  function startTimer() {
    const t = D.timer;
    if (t.running) return;
    if (t.remaining <= 0) t.remaining = t.total;
    t.running = true;
    t.endsAt = Date.now() + t.remaining * 1000;
    clearTimerInterval();
    t.intervalId = window.setInterval(tickTimer, 250);
    refreshTimerCard(true);
  }
  function pauseTimer() {
    const t = D.timer;
    if (!t.running) return;
    t.remaining = Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
    t.running = false;
    t.endsAt = null;
    clearTimerInterval();
    refreshTimerCard(true);
  }
  function resetTimer() {
    const t = D.timer;
    clearTimerInterval();
    t.running = false;
    t.endsAt = null;
    t.remaining = t.total;
    refreshTimerCard(true);
  }
  function cycleTimerPreset() {
    const t = D.timer;
    if (t.running) return;
    const presets = D.presets;
    const idx = presets.indexOf(t.preset);
    t.preset = presets[(idx + 1) % presets.length];
    t.total = t.preset * 60;
    t.remaining = t.total;
    t.endsAt = null;
    refreshTimerCard(true);
  }
  function completeTimer() {
    const t = D.timer;
    const s = S();
    const minutes = t.preset;
    clearTimerInterval();
    t.running = false;
    t.endsAt = null;
    t.remaining = t.total;
    const key = todayKey();
    s.focusLog[key] = (s.focusLog[key] || 0) + minutes;
    D.saveState();
    renderAll(true);
    showToast(`${minutes} focus minutes logged — lovely work.`, { icon: 'timer', duration: 3600 });
  }

  /* ============================================================
     Modal infrastructure
     ============================================================ */
  function openModal(html) {
    const root = document.getElementById('modalRoot');
    releaseReminderFileUrl();
    lastFocus = document.activeElement;
    root.innerHTML = html;
    modalOpen = true;
    document.body.classList.add('modal-open');
    window.requestAnimationFrame(() => {
      const modal = root.querySelector('.modal');
      if (!modal) return;
      const first = modal.querySelector('input:not([type="hidden"]):not([type="radio"]), textarea, select');
      if (first) first.focus({ preventScroll: true }); else modal.focus({ preventScroll: true });
    });
  }
  function closeModal(restoreFocus) {
    const root = document.getElementById('modalRoot');
    if (!root || !modalOpen) return;
    releaseReminderFileUrl();
    root.innerHTML = '';
    modalOpen = false;
    if (!palette) document.body.classList.remove('modal-open');
    if (restoreFocus !== false && lastFocus && document.contains(lastFocus)) {
      lastFocus.focus({ preventScroll: true });
    }
    lastFocus = null;
  }
  function trapFocus(e, container) {
    if (!container) return;
    const items = [...container.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), a[href]')].filter(el => el.offsetParent !== null);
    if (!items.length) { e.preventDefault(); container.focus(); return; }
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === container)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function formError(form, message) {
    const el = form.querySelector('.form-error');
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }
  function modalHead(iconName, eyebrow, title, sub) {
    return `<div class="modal-head">
      <div>
        <span class="modal-eyebrow">${icon(iconName)} ${esc(eyebrow)}</span>
        <h2 class="modal-title" id="modalTitle">${title}</h2>
        <p class="modal-sub">${esc(sub)}</p>
      </div>
      <button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Close dialog">${icon('x')}</button>
    </div>`;
  }
  function modalActions(id, saveLabel, saveIcon) {
    return `<div class="modal-actions">
      ${id ? `<button type="button" class="btn btn-ghost btn-danger" data-action="delete-${saveIcon === 'calendar' ? 'event' : saveIcon === 'habit' ? 'habit' : 'task'}" data-id="${esc(id)}">${icon('trash')} Delete</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
      <button type="submit" class="btn btn-primary">${icon('check')} ${esc(saveLabel)}</button>
    </div>`;
  }

  /* ---------- Task modal ---------- */
  function openTaskModal(id, defaults) {
    const s = S();
    const task = id ? s.tasks.find(t => t.id === id) : null;
    if (id && !task) return;
    const d = task || {
      title: '', date: (defaults && defaults.date) || todayKey(), time: (defaults && defaults.time) || '',
      cat: (defaults && defaults.cat) || (s.ui.taskCat !== 'all' ? s.ui.taskCat : 'personal'),
      priority: 'medium', notes: ''
    };
    if (!D.isValidKey(d.date)) d.date = todayKey();
    const cat = D.CATEGORIES[d.cat] ? d.cat : 'personal';
    const prio = D.PRIORITIES[d.priority] ? d.priority : 'medium';
    const html = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
        ${modalHead('tasks', task ? 'Refine task' : 'New task', task ? 'Edit this task' : 'Add a small win', task ? 'Reshape the details so it fits your day.' : 'Capture it now, decide the details later. Keep it small enough to start.')}
        <form data-form="task-form" data-id="${task ? esc(task.id) : ''}" novalidate>
          <div class="form-grid">
            <div class="field field--full">
              <label class="field-label" for="taskTitle">What needs doing?</label>
              <input class="input input--title" id="taskTitle" name="title" type="text" maxlength="120" placeholder="e.g. Book a dentist appointment" value="${esc(d.title)}" autocomplete="off">
            </div>
            <div class="field">
              <label class="field-label" for="taskDate">Date</label>
              <input class="input" id="taskDate" name="date" type="date" value="${esc(d.date)}">
            </div>
            <div class="field">
              <label class="field-label" for="taskTime">Time <small>optional</small></label>
              <input class="input" id="taskTime" name="time" type="time" value="${esc(d.time || '')}">
            </div>
            <div class="field field--full">
              <span class="field-label">Area</span>
              <div class="chip-options" role="radiogroup" aria-label="Area">
                ${D.CATEGORY_KEYS.map(k => `<label class="chip-radio chip-radio--cat cat-${k}"><input type="radio" name="cat" value="${k}" ${cat === k ? 'checked' : ''}><span><i class="cat-dot"></i>${esc(D.CATEGORIES[k].label)}</span></label>`).join('')}
              </div>
            </div>
            <div class="field field--full">
              <span class="field-label">Priority</span>
              <div class="chip-options" role="radiogroup" aria-label="Priority">
                ${['low', 'medium', 'high'].map(p => `<label class="chip-radio chip-radio--prio prio-${p}"><input type="radio" name="priority" value="${p}" ${prio === p ? 'checked' : ''}><span><i></i>${esc(D.PRIORITIES[p].label)}</span></label>`).join('')}
              </div>
            </div>
            <div class="field field--full">
              <label class="field-label" for="taskNotes">Notes <small>optional</small></label>
              <textarea class="textarea" id="taskNotes" name="notes" maxlength="500" placeholder="A detail, a link, a gentle reminder…">${esc(d.notes || '')}</textarea>
            </div>
          </div>
          <p class="form-error" role="alert" hidden></p>
          ${modalActions(task ? task.id : '', task ? 'Save changes' : 'Add task', 'task')}
        </form>
      </div>
    </div>`;
    openModal(html);
  }

  /* ---------- Event modal ---------- */
  function openEventModal(id, defaults) {
    const s = S();
    const event = id ? s.events.find(e => e.id === id) : null;
    if (id && !event) return;
    const start = event ? event.start : ((defaults && defaults.start) || '09:00');
    const end = event ? event.end : ((defaults && defaults.end) || D.minutesToHHMM(Math.min(D.toMinutes(start) + 60, HOUR_END * 60)));
    const d = event || { title: '', date: (defaults && defaults.date) || todayKey(), cat: 'personal', location: '', notes: '' };
    if (!D.isValidKey(d.date)) d.date = todayKey();
    const cat = D.CATEGORIES[d.cat] ? d.cat : 'personal';
    const html = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
        ${modalHead('calendar', event ? 'Reshape event' : 'New event', event ? 'Edit this event' : 'Make a little room for it', event ? 'Move the time, change the place, or add a note for later.' : 'Plans, dates and tiny rituals. Your calendar runs from 7 AM to 10 PM.')}
        <form data-form="event-form" data-id="${event ? esc(event.id) : ''}" novalidate>
          <div class="form-grid">
            <div class="field field--full">
              <label class="field-label" for="eventTitle">What's happening?</label>
              <input class="input input--title" id="eventTitle" name="title" type="text" maxlength="90" placeholder="e.g. Lunch with Maya" value="${esc(d.title)}" autocomplete="off">
            </div>
            <div class="field field--full">
              <label class="field-label" for="eventDate">Date</label>
              <input class="input" id="eventDate" name="date" type="date" value="${esc(d.date)}">
            </div>
            <div class="field">
              <label class="field-label" for="eventStart">Starts</label>
              <input class="input" id="eventStart" name="start" type="time" min="07:00" max="22:00" step="900" value="${esc(start)}">
            </div>
            <div class="field">
              <label class="field-label" for="eventEnd">Ends</label>
              <input class="input" id="eventEnd" name="end" type="time" min="07:00" max="22:00" step="900" value="${esc(end)}">
            </div>
            <div class="field field--full">
              <span class="field-label">Area</span>
              <div class="chip-options" role="radiogroup" aria-label="Area">
                ${D.CATEGORY_KEYS.map(k => `<label class="chip-radio chip-radio--cat cat-${k}"><input type="radio" name="cat" value="${k}" ${cat === k ? 'checked' : ''}><span><i class="cat-dot"></i>${esc(D.CATEGORIES[k].label)}</span></label>`).join('')}
              </div>
            </div>
            <div class="field field--full">
              <label class="field-label" for="eventLocation">Place <small>optional</small></label>
              <input class="input" id="eventLocation" name="location" type="text" maxlength="80" placeholder="Where will you be?" value="${esc(d.location || '')}" autocomplete="off">
            </div>
            <div class="field field--full">
              <label class="field-label" for="eventNotes">Notes <small>optional</small></label>
              <textarea class="textarea" id="eventNotes" name="notes" maxlength="500" placeholder="Anything worth remembering…">${esc(d.notes || '')}</textarea>
            </div>
          </div>
          <p class="form-error" role="alert" hidden></p>
          ${modalActions(event ? event.id : '', event ? 'Save changes' : 'Add event', 'calendar')}
        </form>
      </div>
    </div>`;
    openModal(html);
  }

  /* ---------- Habit modal ---------- */
  function openHabitModal(id) {
    const s = S();
    const habit = id ? s.habits.find(h => h.id === id) : null;
    if (id && !habit) return;
    const d = habit || { name: '', note: '', color: D.HABIT_COLORS[0].hex, icon: 'leaf' };
    const color = D.habitColorMeta(d.color).hex;
    const iconName = D.HABIT_ICONS.includes(d.icon) ? d.icon : 'leaf';
    const html = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
        ${modalHead('habit', habit ? 'Tend your habit' : 'New habit', habit ? 'Edit this ritual' : 'Plant a tiny ritual', habit ? 'Small adjustments keep a habit honest and doable.' : 'Make it small enough to keep on your busiest day. You can check in any day this week.')}
        <form data-form="habit-form" data-id="${habit ? esc(habit.id) : ''}" novalidate>
          <div class="form-grid">
            <div class="field field--full">
              <label class="field-label" for="habitName">Habit name</label>
              <input class="input input--title" id="habitName" name="name" type="text" maxlength="60" placeholder="e.g. Stretch for five minutes" value="${esc(d.name)}" autocomplete="off">
            </div>
            <div class="field field--full">
              <label class="field-label" for="habitNote">A little reminder <small>optional</small></label>
              <input class="input" id="habitNote" name="note" type="text" maxlength="90" placeholder="Why it matters, or how to make it easy" value="${esc(d.note || '')}" autocomplete="off">
            </div>
            <div class="field field--full">
              <span class="field-label">Colour</span>
              <div class="picker-grid" role="radiogroup" aria-label="Habit colour">
                ${D.HABIT_COLORS.map(c => `<label class="color-radio" title="${esc(c.name)}"><input type="radio" name="color" value="${c.hex}" aria-label="${esc(c.name)}" ${color === c.hex ? 'checked' : ''}><span style="--swatch:${c.hex}" aria-hidden="true">${icon('check')}</span></label>`).join('')}
              </div>
            </div>
            <div class="field field--full">
              <span class="field-label">Icon</span>
              <div class="picker-grid" role="radiogroup" aria-label="Habit icon">
                ${D.HABIT_ICONS.map(n => `<label class="icon-radio" title="${n}"><input type="radio" name="icon" value="${n}" aria-label="${n}" ${iconName === n ? 'checked' : ''}><span>${icon(n)}</span></label>`).join('')}
              </div>
            </div>
          </div>
          <p class="form-error" role="alert" hidden></p>
          ${modalActions(habit ? habit.id : '', habit ? 'Save changes' : 'Plant habit', 'habit')}
        </form>
      </div>
    </div>`;
    openModal(html);
  }

  /* ============================================================
     Apple Calendar reminders (.ics export)
     ============================================================ */
  function loadReminderPrefs() {
    const prefs = { ...DEFAULT_REMINDER_PREFS };
    try {
      const raw = JSON.parse(window.localStorage.getItem(REMINDER_PREFS_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (['today', '7', '30', 'all'].includes(raw.range)) prefs.range = raw.range;
        if (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw.summaryTime || ''))) prefs.summaryTime = raw.summaryTime;
        if ([0, 5, 10, 15, 30].includes(Number(raw.leadMinutes))) prefs.leadMinutes = Number(raw.leadMinutes);
        if (typeof raw.includeSummary === 'boolean') prefs.includeSummary = raw.includeSummary;
        if (typeof raw.includeTimed === 'boolean') prefs.includeTimed = raw.includeTimed;
      }
    } catch (err) { /* use defaults */ }
    return prefs;
  }
  function saveReminderPrefs(prefs) {
    try { window.localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(prefs)); } catch (err) { /* storage may be unavailable */ }
  }
  function reminderPrefsFromForm(form) {
    const fd = new FormData(form);
    const range = ['today', '7', '30', 'all'].includes(String(fd.get('range'))) ? String(fd.get('range')) : '7';
    const summaryTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(fd.get('summaryTime') || '')) ? String(fd.get('summaryTime')) : '08:00';
    const leadMinutes = [0, 5, 10, 15, 30].includes(Number(fd.get('leadMinutes'))) ? Number(fd.get('leadMinutes')) : 10;
    const includeSummary = !!(form.elements.includeSummary && form.elements.includeSummary.checked);
    const includeTimed = !!(form.elements.includeTimed && form.elements.includeTimed.checked);
    return { range, summaryTime, leadMinutes, includeSummary, includeTimed };
  }
  function releaseReminderFileUrl() {
    if (!reminderFileUrl) return;
    try { URL.revokeObjectURL(reminderFileUrl); } catch (err) { /* ignore */ }
    reminderFileUrl = null;
  }
  function updateRemindersPreview() {
    const form = document.querySelector('#modalRoot form[data-form="reminders-form"]');
    const el = document.getElementById('remindersPreview');
    if (!form || !el) return;
    const prefs = reminderPrefsFromForm(form);
    el.classList.remove('is-warn');
    if (!prefs.includeSummary && !prefs.includeTimed) {
      el.textContent = 'Choose the daily summary, timed task reminders, or both.';
      el.classList.add('is-warn');
      return;
    }
    const res = D.buildCalendarReminders(prefs);
    const parts = [];
    if (res.eventCount) {
      const bits = [];
      if (prefs.includeSummary && res.summaryCount) bits.push(D.plural(res.summaryCount, 'daily summary', 'daily summaries'));
      if (prefs.includeTimed && res.timedCount) bits.push(D.plural(res.timedCount, 'timed reminder'));
      parts.push(`Ready to add ${bits.join(' + ')} for ${res.rangeLabel.toLowerCase()}.`);
    } else {
      parts.push('No upcoming reminders in this range yet.');
    }
    if (prefs.includeSummary && res.skippedTodaySummary) parts.push(`Today’s ${D.fmtTime(prefs.summaryTime)} summary has already passed, so today’s summary is skipped.`);
    if (prefs.includeTimed && res.skippedPastTimed) parts.push(`${D.plural(res.skippedPastTimed, 'timed task')} that already passed will be skipped.`);
    if (!res.eventCount) parts.push('Try a wider range, add a task, or pick a later summary time for today.');
    el.textContent = parts.join(' ');
    if (!res.eventCount) el.classList.add('is-warn');
  }

  function openRemindersModal() {
    const prefs = loadReminderPrefs();
    const ranges = [['today', 'Today only'], ['7', 'Next 7 days'], ['30', 'Next 30 days'], ['all', 'All upcoming tasks']];
    const leads = [[0, 'At task time'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'], [30, '30 minutes before']];
    const html = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
        ${modalHead('bell', 'Apple Calendar', 'Reminders that ring', 'Daymark hands your tasks to Apple Calendar, and Calendar sends the alerts — even when Daymark is closed.')}
        <form data-form="reminders-form" novalidate>
          <div class="form-grid">
            <div class="field field--full">
              <label class="field-label" for="reminderRange">Which tasks?</label>
              <select class="select" id="reminderRange" name="range">${ranges.map(([v, l]) => `<option value="${v}" ${prefs.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            </div>
            <div class="field">
              <label class="field-label" for="reminderSummaryTime">Daily summary time</label>
              <input class="input" id="reminderSummaryTime" name="summaryTime" type="time" value="${esc(prefs.summaryTime)}">
            </div>
            <div class="field">
              <label class="field-label" for="reminderLead">Timed task reminder</label>
              <select class="select" id="reminderLead" name="leadMinutes">${leads.map(([v, l]) => `<option value="${v}" ${Number(prefs.leadMinutes) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            </div>
            <div class="field field--full">
              <span class="field-label">Include</span>
              <div class="chip-options" role="group" aria-label="Reminder types">
                <label class="chip-radio"><input type="checkbox" name="includeSummary" value="1" ${prefs.includeSummary ? 'checked' : ''}><span>${icon('calendar')} Daily summary</span></label>
                <label class="chip-radio"><input type="checkbox" name="includeTimed" value="1" ${prefs.includeTimed ? 'checked' : ''}><span>${icon('clock')} Timed tasks</span></label>
              </div>
            </div>
          </div>
          <p class="reminders-preview" id="remindersPreview" role="status"></p>
          <p class="form-error" role="alert" hidden></p>
          <div class="reminders-result" id="remindersResult" hidden></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-action="open-settings">Back</button>
            <span class="spacer"></span>
            <button type="submit" class="btn btn-primary">${icon('calendar')} Create calendar file</button>
          </div>
          <p class="reminders-footnote">Apple Calendar isn’t synced with Daymark. After tasks change, create and import a fresh file, and delete any old Daymark events you no longer need. Tip: import into a dedicated “Daymark” calendar so it’s easy to clear.</p>
        </form>
      </div>
    </div>`;
    openModal(html);
    const form = document.querySelector('#modalRoot form[data-form="reminders-form"]');
    if (form) {
      form.addEventListener('input', updateRemindersPreview);
      form.addEventListener('change', updateRemindersPreview);
      updateRemindersPreview();
    }
  }

  function submitRemindersForm(form) {
    const prefs = reminderPrefsFromForm(form);
    if (!prefs.includeSummary && !prefs.includeTimed) {
      formError(form, 'Choose the daily summary, timed task reminders, or both.');
      return;
    }
    const res = D.buildCalendarReminders(prefs);
    if (!res.eventCount) {
      let message = 'No upcoming reminders in this range yet.';
      if (prefs.includeSummary && res.skippedTodaySummary) message += ` Today’s ${D.fmtTime(prefs.summaryTime)} summary has already passed.`;
      if (prefs.includeTimed && res.skippedPastTimed) message += ` ${D.plural(res.skippedPastTimed, 'timed task')} already passed.`;
      message += ' Try a wider range, add a task, or pick a later summary time for today.';
      formError(form, message);
      return;
    }
    formError(form, '');
    saveReminderPrefs(prefs);
    releaseReminderFileUrl();
    const blob = new Blob([res.ics], { type: 'text/calendar;charset=utf-8' });
    reminderFileUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = reminderFileUrl;
    a.download = res.fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    const resultEl = form.querySelector('#remindersResult');
    if (resultEl) {
      const bits = [];
      if (prefs.includeSummary && res.summaryCount) bits.push(D.plural(res.summaryCount, 'daily summary', 'daily summaries'));
      if (prefs.includeTimed && res.timedCount) bits.push(D.plural(res.timedCount, 'timed task reminder'));
      const notes = [];
      if (prefs.includeSummary && res.skippedTodaySummary) notes.push(`Today’s ${D.fmtTime(prefs.summaryTime)} summary has already passed, so today’s summary is skipped.`);
      if (prefs.includeTimed && res.skippedPastTimed) notes.push(`${D.plural(res.skippedPastTimed, 'timed task')} that already passed ${res.skippedPastTimed === 1 ? 'was' : 'were'} skipped.`);
      resultEl.hidden = false;
      resultEl.innerHTML = `<div class="reminders-result-head">
          <span class="reminders-result-ico">${icon('check')}</span>
          <div class="reminders-result-copy">
            <strong>Calendar file ready</strong>
            <span>${esc(bits.join(' + '))} for ${esc(res.rangeLabel.toLowerCase())}.</span>
          </div>
          <a class="btn btn-soft btn-sm" href="${reminderFileUrl}" download="${esc(res.fileName)}">${icon('download')} Download</a>
        </div>
        ${notes.length ? `<p class="reminders-result-note">${esc(notes.join(' '))}</p>` : ''}
        <ol class="reminders-steps">
          <li><strong>Open the file.</strong> If Calendar didn’t open, open <strong>Files → Downloads</strong> and tap <code>${esc(res.fileName)}</code>.</li>
          <li><strong>Tap “Add All”.</strong> Apple Calendar adds the events and their alerts.</li>
          <li><strong>Allow Calendar alerts</strong> in iPhone Settings → Notifications → Calendar if you don’t see them.</li>
        </ol>
        <p class="reminders-result-note">Daymark reuses the same event IDs, so matching entries update when you re-import. Entries for tasks removed or completed earlier can remain in Calendar — delete them, or keep a dedicated “Daymark” calendar you clear before importing.</p>`;
      resultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    showToast('Calendar file ready — open it to add alerts.');
  }

  /* ---------- Settings modal ---------- */
  function openSettingsModal() {
    const s = S();
    const name = s.user.name || '';
    const initial = (name.trim()[0] || 'D').toUpperCase();
    const standalone = isStandalone();
    const installCopy = standalone
      ? 'You are running Daymark from your Home Screen. It opens full-screen and works offline.'
      : (isIOS
        ? (isOtherIOSBrowser
          ? 'Open this page in Safari, tap Share, then choose “Add to Home Screen”.'
          : 'Tap the Share button, then choose “Add to Home Screen”. It opens full-screen and works offline.')
        : 'On iPhone or iPad: open this page in Safari, tap Share, then “Add to Home Screen”. It runs full-screen and works offline.');
    const installBlock = `<div class="settings-section-label">Use it as an app</div>
          <div class="install-row${standalone ? ' is-done' : ''}">
            <span class="install-row-ico">${icon(standalone ? 'circle-check' : 'share')}</span>
            <div class="install-row-copy">
              <strong>${standalone ? 'Installed on this device' : 'Add Daymark to your Home Screen'}</strong>
              <span>${installCopy}</span>
            </div>
          </div>`;
    const html = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
        ${modalHead('settings', 'Settings', 'Make it yours', 'Your planner lives in this browser, saved automatically on this device.')}
        <form data-form="settings-form" novalidate>
          <div class="settings-profile">
            <span class="avatar" aria-hidden="true">${esc(initial)}</span>
            <div class="settings-profile-meta">
              <strong>${esc(name || 'Your space')}</strong>
              <span>Personal planner · saved locally · build ${APP_BUILD}</span>
            </div>
          </div>
          <div class="field">
            <label class="field-label" for="settingsName">What should we call you?</label>
            <input class="input" id="settingsName" name="name" type="text" maxlength="40" placeholder="Your first name" value="${esc(name)}" autocomplete="off">
          </div>
          ${installBlock}
          <div class="settings-section-label">Reminders</div>
          <div class="settings-row">
            <div class="settings-row-copy"><strong>Apple Calendar alerts</strong><span>Get a daily task summary and reminders for timed tasks — even when Daymark is closed.</span></div>
            <button type="button" class="btn btn-soft btn-sm" data-action="open-reminders">Set up</button>
          </div>
          <div class="settings-section-label">Your data</div>
          <div class="settings-row">
            <div class="settings-row-copy"><strong>Sample planner</strong><span>Reset tasks, events, habits and reflections to the original sample set. Your name stays.</span></div>
            <button type="button" class="btn btn-soft btn-sm" data-action="reset-data">Reset sample</button>
          </div>
          <div class="settings-row">
            <div class="settings-row-copy"><strong>Backup</strong><span>Download a JSON copy of everything in your planner.</span></div>
            <button type="button" class="btn btn-soft btn-sm" data-action="export-data">Export JSON</button>
          </div>
          <div class="settings-section-label">Little shortcuts</div>
          <div class="shortcut-list">
            <div class="shortcut-row"><span>Open search</span><span><kbd class="kbd">Ctrl</kbd><kbd class="kbd">K</kbd></span></div>
            <div class="shortcut-row"><span>New task</span><span><kbd class="kbd">N</kbd></span></div>
            <div class="shortcut-row"><span>Close a dialog</span><span><kbd class="kbd">Esc</kbd></span></div>
            <div class="shortcut-row"><span>Jump between results</span><span><kbd class="kbd">↑</kbd><kbd class="kbd">↓</kbd></span></div>
          </div>
          <p class="form-error" role="alert" hidden></p>
          <div class="modal-actions">
            <span class="spacer"></span>
            <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">${icon('check')} Save name</button>
          </div>
        </form>
      </div>
    </div>`;
    openModal(html);
  }

  /* ============================================================
     Command palette
     ============================================================ */
  function paletteItems(query) {
    const s = S();
    const key = todayKey();
    const q = query.trim().toLowerCase();
    const items = [];
    const matches = text => !q || String(text || '').toLowerCase().includes(q);
    const viewSubs = {
      today: 'Your day at a glance', schedule: 'Week calendar and agenda', tasks: 'Everything on your plate',
      habits: 'Tiny rituals, weekly rhythm', reflect: 'Prompts, moods and entries'
    };
    D.VIEW_ORDER.forEach(view => {
      const meta = D.VIEW_META[view];
      if (matches(meta.label + ' ' + viewSubs[view])) items.push({ group: 'Pages', icon: meta.icon, title: meta.label, sub: viewSubs[view], action: { type: 'nav', view } });
    });
    const quick = [
      { icon: 'plus', title: 'Add a task', sub: 'Capture something small', terms: 'add new task todo', action: { type: 'new-task' } },
      { icon: 'calendar', title: 'Add an event', sub: 'Make room on the calendar', terms: 'add new event calendar plan', action: { type: 'new-event' } },
      { icon: 'habit', title: 'New habit', sub: 'Plant a tiny ritual', terms: 'add new habit ritual', action: { type: 'new-habit' } },
      { icon: 'bell', title: 'Calendar reminders', sub: 'Send tasks to Apple Calendar', terms: 'notify notification alert reminder calendar ics', action: { type: 'open-reminders' } }
    ];
    quick.forEach(item => { if (matches(item.title + ' ' + item.sub + ' ' + item.terms)) items.push({ group: 'Quick actions', icon: item.icon, title: item.title, sub: item.sub, action: item.action }); });
    if (!q) return items;

    s.tasks.filter(t => matches(`${t.title} ${t.notes || ''}`)).slice(0, 6).forEach(t => {
      items.push({ group: 'Tasks', icon: 'tasks', title: t.title, sub: `${D.relativeDay(t.date, key)} · ${D.catMeta(t.cat).label}${t.done ? ' · done' : ''}`, action: { type: 'edit-task', id: t.id } });
    });
    s.events.filter(e => matches(`${e.title} ${e.location || ''} ${e.notes || ''}`)).slice(0, 6).forEach(e => {
      items.push({ group: 'Events', icon: 'calendar', title: e.title, sub: `${D.relativeDay(e.date, key)} · ${D.fmtTime(e.start)} – ${D.fmtTime(e.end)}`, action: { type: 'edit-event', id: e.id } });
    });
    s.habits.filter(h => matches(`${h.name} ${h.note || ''}`)).slice(0, 5).forEach(h => {
      items.push({ group: 'Habits', icon: h.icon || 'habit', title: h.name, sub: `${D.plural(D.habitStreak(h, key), 'day')} streak · ${D.habitColorMeta(h.color).name}`, action: { type: 'edit-habit', id: h.id } });
    });
    Object.keys(s.journal).filter(k => D.isValidKey(k) && k <= key && s.journal[k] && matches(s.journal[k].text || '')).sort((a, b) => b.localeCompare(a)).slice(0, 5).forEach(k => {
      const text = String(s.journal[k].text || '').replace(/\s+/g, ' ').trim();
      items.push({ group: 'Reflections', icon: 'reflect', title: D.truncate(text, 54), sub: `${D.relativeDay(k, key)} · ${D.fmtMonthDay(k)} · open reflection`, action: { type: 'open-reflection', key: k } });
    });
    return items;
  }

  function renderPalette() {
    const wrap = document.getElementById('paletteResults');
    if (!wrap || !palette) return;
    const items = palette.items;
    if (!items.length) {
      wrap.innerHTML = `<div class="palette-empty"><strong>Nothing found for “${esc(palette.query.trim())}”</strong><span>Try a task, event, habit or page name.</span></div>`;
      const input = document.getElementById('paletteInput');
      if (input) input.removeAttribute('aria-activedescendant');
      return;
    }
    let html = '', lastGroup = '';
    items.forEach((it, i) => {
      if (it.group !== lastGroup) { html += `<div class="palette-group">${esc(it.group)}</div>`; lastGroup = it.group; }
      html += `<button type="button" class="palette-item${i === palette.index ? ' is-active' : ''}" id="palette-opt-${i}" data-palette-index="${i}" role="option" aria-selected="${i === palette.index}">
        <span class="palette-item-icon">${icon(it.icon)}</span>
        <span class="palette-item-body"><span class="palette-item-title">${esc(it.title)}</span><span class="palette-item-sub">${esc(it.sub || '')}</span></span>
        <span class="palette-item-enter">Open ${icon('corner-down-left')}</span>
      </button>`;
    });
    wrap.innerHTML = html;
    const input = document.getElementById('paletteInput');
    if (input) input.setAttribute('aria-activedescendant', `palette-opt-${palette.index}`);
    const active = wrap.querySelector('.palette-item.is-active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function openPalette() {
    if (palette) return;
    paletteLastFocus = document.activeElement;
    const html = `<div class="palette-backdrop" data-palette-backdrop>
      <div class="palette" role="dialog" aria-modal="true" aria-label="Search and commands">
        <div class="palette-input-row">
          ${icon('search')}
          <input class="palette-input" id="paletteInput" type="text" role="combobox" aria-expanded="true" aria-controls="paletteResults" aria-autocomplete="list" placeholder="Search tasks, events, habits, reflections — or jump to a page…" autocomplete="off" spellcheck="false" maxlength="80">
          <button type="button" class="palette-esc" data-action="close-palette" aria-label="Close search">ESC</button>
        </div>
        <div class="palette-results" id="paletteResults" role="listbox" aria-label="Search results"></div>
        <div class="palette-foot">
          <span><span class="kbd">↑</span><span class="kbd">↓</span> to explore <span class="kbd">↵</span> to open</span>
          <span><span class="kbd">Esc</span> to close</span>
        </div>
      </div>
    </div>`;
    document.getElementById('paletteRoot').innerHTML = html;
    palette = { query: '', index: 0, items: paletteItems('') };
    document.body.classList.add('modal-open');
    renderPalette();
    const input = document.getElementById('paletteInput');
    if (input) input.focus({ preventScroll: true });
  }
  function closePalette(restoreFocus) {
    if (!palette) return;
    document.getElementById('paletteRoot').innerHTML = '';
    palette = null;
    if (!modalOpen) document.body.classList.remove('modal-open');
    if (restoreFocus && paletteLastFocus && document.contains(paletteLastFocus)) paletteLastFocus.focus({ preventScroll: true });
    paletteLastFocus = null;
  }
  function onPaletteInput(value) {
    if (!palette) return;
    palette.query = value;
    palette.items = paletteItems(value);
    palette.index = 0;
    renderPalette();
  }
  function movePalette(delta) {
    if (!palette || !palette.items.length) return;
    palette.index = (palette.index + delta + palette.items.length) % palette.items.length;
    renderPalette();
  }
  function executePaletteItem(item) {
    if (!item) return;
    const action = item.action;
    closePalette(false);
    const s = S();
    if (action.type === 'nav') { navTo(action.view); return; }
    if (action.type === 'new-task') { openTaskModal(null, { date: todayKey() }); return; }
    if (action.type === 'new-event') { openEventModal(null, { date: (s.ui.view === 'schedule' && s.ui.selectedDate) || todayKey() }); return; }
    if (action.type === 'new-habit') { openHabitModal(null); return; }
    if (action.type === 'open-reminders') { openRemindersModal(); return; }
    if (action.type === 'edit-task') { openTaskModal(action.id); return; }
    if (action.type === 'edit-event') { openEventModal(action.id); return; }
    if (action.type === 'edit-habit') { openHabitModal(action.id); return; }
    if (action.type === 'open-reflection') {
      s.ui.reflectDate = action.key;
      s.ui.view = 'reflect';
      D.saveState();
      renderAll(false);
      scrollTop();
    }
  }

  /* ============================================================
     Action handlers
     ============================================================ */
  function handleWeekSlotClick(col, e) {
    if (e.target.closest('button') || e.target.closest('a')) return;
    const key = col.dataset.dayCol;
    if (!key) return;
    const rect = col.getBoundingClientRect();
    const y = D.clamp(e.clientY - rect.top, 0, rect.height - 1);
    const raw = HOUR_START * 60 + (y / HOUR_PX) * 60;
    let start = Math.floor(raw / 30) * 30;
    start = D.clamp(start, HOUR_START * 60, HOUR_END * 60 - 30);
    const end = Math.min(start + 60, HOUR_END * 60);
    S().ui.selectedDate = key;
    openEventModal(null, { date: key, start: D.minutesToHHMM(start), end: D.minutesToHHMM(end) });
  }

  function setMood(mood, dateKey) {
    const s = S();
    const entry = Object.assign({ text: '', mood: '', prompt: V.helpers.promptFor(dateKey) }, s.journal[dateKey] || {});
    entry.mood = entry.mood === mood ? '' : mood;
    entry.prompt = entry.prompt || V.helpers.promptFor(dateKey);
    const hasContent = !!((entry.text || '').trim() || entry.mood);
    if (hasContent) { entry.updatedAt = new Date().toISOString(); s.journal[dateKey] = entry; }
    else delete s.journal[dateKey];
    D.saveState();
    renderAll(true);
  }

  function handleAction(action, el, e) {
    const s = S();
    const ds = el.dataset;
    switch (action) {
      case 'nav': navTo(ds.view); break;
      case 'open-palette': openPalette(); break;
      case 'close-palette': closePalette(true); break;
      case 'close-modal': closeModal(); break;
      case 'dismiss-install-tip': dismissInstallTip(); break;
      case 'open-settings': openSettingsModal(); break;
      case 'open-reminders': openRemindersModal(); break;
      case 'mini-prev': s.ui.miniMonth = D.shiftMonth(s.ui.miniMonth || D.dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), -1); renderAll(true); break;
      case 'mini-next': s.ui.miniMonth = D.shiftMonth(s.ui.miniMonth || D.dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), 1); renderAll(true); break;
      case 'mini-day': {
        if (!D.isValidKey(ds.key)) break;
        s.ui.selectedDate = ds.key;
        s.ui.calWeekStart = D.dateKey(D.weekStart(D.parseKey(ds.key)));
        navTo('schedule');
        break;
      }
      case 'new-task': openTaskModal(null, { date: ds.date || todayKey() }); break;
      case 'edit-task': openTaskModal(ds.id); break;
      case 'toggle-task': {
        const task = s.tasks.find(t => t.id === ds.id);
        if (!task) break;
        task.done = !task.done;
        task.completedAt = task.done ? new Date().toISOString() : null;
        afterMutation(task.done ? 'Task wrapped up — nicely done.' : 'Task moved back to open.', { icon: task.done ? 'check' : 'move-right' });
        break;
      }
      case 'delete-task': {
        const task = s.tasks.find(t => t.id === ds.id);
        if (!task) break;
        s.tasks = s.tasks.filter(t => t.id !== ds.id);
        closeModal(false);
        afterMutation('Task deleted.', { warm: true, icon: 'trash' });
        break;
      }
      case 'new-event': openEventModal(null, { date: ds.date || todayKey(), start: ds.start, end: ds.end }); break;
      case 'edit-event': openEventModal(ds.id); break;
      case 'delete-event': {
        const ev = s.events.find(x => x.id === ds.id);
        if (!ev) break;
        s.events = s.events.filter(x => x.id !== ds.id);
        closeModal(false);
        afterMutation('Event deleted.', { warm: true, icon: 'trash' });
        break;
      }
      case 'nextup': {
        if (!D.isValidKey(ds.date)) break;
        s.ui.selectedDate = ds.date;
        s.ui.calWeekStart = D.dateKey(D.weekStart(D.parseKey(ds.date)));
        navTo('schedule');
        break;
      }
      case 'open-schedule-date': {
        const key = D.isValidKey(ds.key) ? ds.key : todayKey();
        s.ui.selectedDate = key;
        s.ui.calWeekStart = D.dateKey(D.weekStart(D.parseKey(key)));
        navTo('schedule');
        break;
      }
      case 'cal-prev': {
        const start = D.addDays(D.parseKey(s.ui.calWeekStart), -7);
        s.ui.calWeekStart = D.dateKey(start);
        const thisWeek = D.dateKey(D.weekStart(new Date()));
        s.ui.selectedDate = s.ui.calWeekStart === thisWeek ? todayKey() : s.ui.calWeekStart;
        D.saveState(); renderAll(true);
        break;
      }
      case 'cal-next': {
        const start = D.addDays(D.parseKey(s.ui.calWeekStart), 7);
        s.ui.calWeekStart = D.dateKey(start);
        const thisWeek = D.dateKey(D.weekStart(new Date()));
        s.ui.selectedDate = s.ui.calWeekStart === thisWeek ? todayKey() : s.ui.calWeekStart;
        D.saveState(); renderAll(true);
        break;
      }
      case 'cal-today': {
        const now = new Date();
        s.ui.calWeekStart = D.dateKey(D.weekStart(now));
        s.ui.selectedDate = D.dateKey(now);
        D.saveState(); renderAll(true);
        break;
      }
      case 'select-day': {
        if (!D.isValidKey(ds.key)) break;
        s.ui.selectedDate = ds.key;
        D.saveState(); renderAll(true);
        break;
      }
      case 'toggle-habit-day': {
        const habit = s.habits.find(h => h.id === ds.id);
        if (!habit || !D.isValidKey(ds.key) || ds.key > todayKey()) break;
        habit.history = habit.history || {};
        if (habit.history[ds.key]) delete habit.history[ds.key]; else habit.history[ds.key] = true;
        D.saveState(); renderAll(true);
        break;
      }
      case 'new-habit': openHabitModal(null); break;
      case 'edit-habit': openHabitModal(ds.id); break;
      case 'delete-habit': {
        const habit = s.habits.find(h => h.id === ds.id);
        if (!habit) break;
        s.habits = s.habits.filter(h => h.id !== ds.id);
        closeModal(false);
        afterMutation('Habit removed.', { warm: true, icon: 'trash' });
        break;
      }
      case 'task-filter': s.ui.taskFilter = ds.filter || 'all'; D.saveState(); renderAll(true); break;
      case 'clear-task-filters': s.ui.taskFilter = 'all'; s.ui.taskCat = 'all'; s.ui.taskSearch = ''; D.saveState(); renderAll(true); break;
      case 'open-tasks-filter': s.ui.taskFilter = ds.filter || 'all'; s.ui.taskCat = 'all'; s.ui.taskSearch = ''; navTo('tasks'); break;
      case 'open-reflect': s.ui.reflectDate = D.isValidKey(ds.key) ? ds.key : todayKey(); navTo('reflect'); break;
      case 'select-reflection': {
        if (!D.isValidKey(ds.key) || ds.key > todayKey()) break;
        s.ui.reflectDate = ds.key;
        D.saveState(); renderAll(true);
        if (window.matchMedia('(max-width: 1024px)').matches) {
          const card = document.querySelector('.journal-card');
          if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        break;
      }
      case 'reflect-today': s.ui.reflectDate = todayKey(); D.saveState(); renderAll(true); break;
      case 'set-mood-mini': setMood(ds.mood, todayKey()); break;
      case 'set-mood-journal': setMood(ds.mood, s.ui.reflectDate || todayKey()); break;
      case 'delete-reflection': {
        const key = ds.key;
        if (!s.journal[key]) break;
        delete s.journal[key];
        afterMutation('Reflection cleared.', { warm: true, icon: 'trash' });
        break;
      }
      case 'timer-toggle': if (D.timer.running) pauseTimer(); else startTimer(); break;
      case 'timer-reset': resetTimer(); break;
      case 'timer-preset': cycleTimerPreset(); break;
      case 'reset-data': {
        if (!window.confirm('Reset Daymark to the sample planner? This replaces your current tasks, events, habits and reflections. Your name is kept.')) break;
        D.resetState();
        clearTimerInterval();
        Object.assign(D.timer, { preset: 25, total: 1500, remaining: 1500, running: false, endsAt: null, intervalId: null });
        modalOpen = false;
        document.getElementById('modalRoot').innerHTML = '';
        document.body.classList.remove('modal-open');
        setHash('today');
        renderAll(false);
        scrollTop();
        showToast('Fresh sample planner loaded.');
        break;
      }
      case 'export-data': exportData(); break;
      default: break;
    }
  }

  function exportData() {
    const s = S();
    const data = { ...s };
    delete data.ui;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daymark-backup-${todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('Backup downloaded.');
  }

  /* ============================================================
     Forms
     ============================================================ */
  function quickAddTask(form) {
    const s = S();
    const input = form.querySelector('input');
    const title = input.value.trim();
    if (!title) { input.focus(); return; }
    const date = D.isValidKey(form.dataset.date) ? form.dataset.date : todayKey();
    const cat = s.ui.taskCat !== 'all' && D.CATEGORIES[s.ui.taskCat] ? s.ui.taskCat : 'personal';
    s.tasks.push({ id: D.uid('t'), title, date, time: '', cat, priority: 'low', notes: '', done: false, completedAt: null, createdAt: new Date().toISOString() });
    afterMutation(`Added “${D.truncate(title, 36)}”.`);
    window.requestAnimationFrame(() => {
      const next = document.querySelector('.quick-add input');
      if (next) next.focus({ preventScroll: true });
    });
  }

  function submitTaskForm(form) {
    const s = S();
    const fd = new FormData(form);
    const id = form.dataset.id;
    const title = String(fd.get('title') || '').trim();
    let date = String(fd.get('date') || '');
    let time = String(fd.get('time') || '').slice(0, 5);
    const cat = D.CATEGORIES[String(fd.get('cat'))] ? String(fd.get('cat')) : 'personal';
    const priority = D.PRIORITIES[String(fd.get('priority'))] ? String(fd.get('priority')) : 'medium';
    const notes = String(fd.get('notes') || '').trim();
    if (!title) { formError(form, 'Give this task a short name so you know what to do.'); form.querySelector('[name="title"]').focus(); return; }
    if (!D.isValidKey(date)) { formError(form, 'Pick a date for this task.'); form.querySelector('[name="date"]').focus(); return; }
    if (time && !/^\d{2}:\d{2}$/.test(time)) { formError(form, 'That time looks a little off. Try picking it again.'); form.querySelector('[name="time"]').focus(); return; }
    formError(form, '');
    if (id) {
      const task = s.tasks.find(t => t.id === id);
      if (!task) return;
      Object.assign(task, { title, date, time, cat, priority, notes });
    } else {
      s.tasks.push({ id: D.uid('t'), title, date, time, cat, priority, notes, done: false, completedAt: null, createdAt: new Date().toISOString() });
    }
    closeModal(false);
    afterMutation(id ? 'Task updated.' : `Added “${D.truncate(title, 36)}”.`);
  }

  function submitEventForm(form) {
    const s = S();
    const fd = new FormData(form);
    const id = form.dataset.id;
    const title = String(fd.get('title') || '').trim();
    const date = String(fd.get('date') || '');
    const start = String(fd.get('start') || '').slice(0, 5);
    const end = String(fd.get('end') || '').slice(0, 5);
    const cat = D.CATEGORIES[String(fd.get('cat'))] ? String(fd.get('cat')) : 'personal';
    const location = String(fd.get('location') || '').trim();
    const notes = String(fd.get('notes') || '').trim();
    if (!title) { formError(form, 'Give this event a name so it is easy to spot on your calendar.'); form.querySelector('[name="title"]').focus(); return; }
    if (!D.isValidKey(date)) { formError(form, 'Pick a date for this event.'); form.querySelector('[name="date"]').focus(); return; }
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) { formError(form, 'Add a start and end time for this event.'); form.querySelector('[name="start"]').focus(); return; }
    const startMin = D.toMinutes(start), endMin = D.toMinutes(end);
    if (startMin < HOUR_START * 60 || endMin > HOUR_END * 60) { formError(form, 'Keep events between 7:00 AM and 10:00 PM so they fit the week canvas.'); return; }
    if (endMin <= startMin) { formError(form, 'The end time needs to be after the start time.'); form.querySelector('[name="end"]').focus(); return; }
    formError(form, '');
    if (id) {
      const event = s.events.find(e => e.id === id);
      if (!event) return;
      Object.assign(event, { title, date, start, end, cat, location, notes });
    } else {
      s.events.push({ id: D.uid('e'), title, date, start, end, cat, location, notes, createdAt: new Date().toISOString() });
      s.ui.selectedDate = date;
      s.ui.calWeekStart = D.dateKey(D.weekStart(D.parseKey(date)));
    }
    closeModal(false);
    afterMutation(id ? 'Event updated.' : `Added “${D.truncate(title, 36)}” to your calendar.`);
  }

  function submitHabitForm(form) {
    const s = S();
    const fd = new FormData(form);
    const id = form.dataset.id;
    const name = String(fd.get('name') || '').trim();
    const note = String(fd.get('note') || '').trim();
    const color = D.habitColorMeta(String(fd.get('color') || '')).hex;
    const ic = String(fd.get('icon') || 'leaf');
    const iconName = D.HABIT_ICONS.includes(ic) ? ic : 'leaf';
    if (!name) { formError(form, 'Give this habit a short, friendly name.'); form.querySelector('[name="name"]').focus(); return; }
    formError(form, '');
    if (id) {
      const habit = s.habits.find(h => h.id === id);
      if (!habit) return;
      Object.assign(habit, { name, note, color, icon: iconName });
    } else {
      s.habits.push({ id: D.uid('h'), name, icon: iconName, color, note, history: {}, createdAt: new Date().toISOString() });
    }
    closeModal(false);
    afterMutation(id ? 'Habit updated.' : `Planted “${D.truncate(name, 36)}”. One day at a time.`);
  }

  function submitSettingsForm(form) {
    const s = S();
    const name = String(new FormData(form).get('name') || '').trim().slice(0, 40);
    if (!name) { formError(form, 'Add a name so the greeting feels like yours.'); form.querySelector('[name="name"]').focus(); return; }
    formError(form, '');
    s.user.name = name;
    closeModal(false);
    afterMutation('Profile updated.');
  }

  function autoSaveMini(value) {
    const s = S();
    const key = todayKey();
    const existing = Object.assign({ text: '', mood: '', prompt: V.helpers.promptFor(key) }, s.journal[key] || {});
    existing.text = value;
    existing.prompt = existing.prompt || V.helpers.promptFor(key);
    const hasContent = !!(value.trim() || existing.mood);
    if (hasContent) { existing.updatedAt = new Date().toISOString(); s.journal[key] = existing; } else delete s.journal[key];
    setSaveIndicator('miniSaveState', 'Saving…', false);
    window.clearTimeout(miniSaveTimer);
    miniSaveTimer = window.setTimeout(() => {
      D.saveState();
      const el = document.getElementById('miniSaveState');
      if (!el) return;
      if (hasContent) setSaveIndicator('miniSaveState', 'Saved', true, 'check');
      else { el.classList.remove('is-saved'); el.innerHTML = 'Only visible to you'; }
    }, 420);
  }

  function autoSaveJournal(value) {
    const s = S();
    const key = s.ui.reflectDate || todayKey();
    const existing = Object.assign({ text: '', mood: '', prompt: V.helpers.promptFor(key) }, s.journal[key] || {});
    existing.text = value;
    existing.prompt = existing.prompt || V.helpers.promptFor(key);
    const hasContent = !!(value.trim() || existing.mood);
    if (hasContent) { existing.updatedAt = new Date().toISOString(); s.journal[key] = existing; } else delete s.journal[key];
    const wc = document.getElementById('journalWordCount');
    if (wc) wc.textContent = D.plural(V.helpers.wordCount(value), 'word');
    const clearBtn = document.getElementById('journalClearBtn');
    if (clearBtn) clearBtn.hidden = !hasContent;
    setSaveIndicator('journalSaveState', 'Saving…', false);
    window.clearTimeout(journalSaveTimer);
    journalSaveTimer = window.setTimeout(() => {
      D.saveState();
      if (hasContent) setSaveIndicator('journalSaveState', 'Saved', true, 'check');
      else setSaveIndicator('journalSaveState', 'Only visible to you', false, 'heart');
      const el = document.getElementById('journalSaveState');
      if (el && !hasContent) el.innerHTML = `${icon('heart')} Only visible to you`;
    }, 450);
  }

  /* ============================================================
     Event wiring
     ============================================================ */
  document.addEventListener('click', e => {
    const paletteBackdrop = e.target.closest && e.target.closest('[data-palette-backdrop]');
    if (paletteBackdrop) {
      if (e.target === paletteBackdrop) { closePalette(true); return; }
      const item = e.target.closest('[data-palette-index]');
      if (item && palette) executePaletteItem(palette.items[Number(item.dataset.paletteIndex)]);
      return;
    }
    const modalBackdrop = e.target.closest && e.target.closest('[data-modal-backdrop]');
    if (modalBackdrop && e.target === modalBackdrop) { closeModal(); return; }
    const actionEl = e.target.closest && e.target.closest('[data-action]');
    if (actionEl) {
      if (actionEl.disabled) return;
      if (actionEl.tagName === 'A') e.preventDefault();
      handleAction(actionEl.dataset.action, actionEl, e);
      return;
    }
    if (modalBackdrop) return;
    const col = e.target.closest && e.target.closest('.week-day-col');
    if (col) handleWeekSlotClick(col, e);
  });

  document.addEventListener('submit', e => {
    const form = e.target.closest && e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    switch (form.dataset.form) {
      case 'quick-task': quickAddTask(form); break;
      case 'task-form': submitTaskForm(form); break;
      case 'event-form': submitEventForm(form); break;
      case 'habit-form': submitHabitForm(form); break;
      case 'settings-form': submitSettingsForm(form); break;
      case 'reminders-form': submitRemindersForm(form); break;
      default: break;
    }
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'focusInput') {
      S().focus[todayKey()] = t.value.slice(0, 80);
      window.clearTimeout(focusSaveTimer);
      focusSaveTimer = window.setTimeout(() => D.saveState(), 280);
    } else if (t.id === 'miniJournal') {
      autoSaveMini(t.value.slice(0, 600));
    } else if (t.id === 'journalEditor') {
      autoSaveJournal(t.value.slice(0, 4000));
    } else if (t.id === 'taskSearch') {
      S().ui.taskSearch = t.value;
      V.updateTaskBoard();
    } else if (t.id === 'paletteInput') {
      onPaletteInput(t.value.slice(0, 80));
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t && t.id === 'taskCatFilter') {
      S().ui.taskCat = t.value;
      V.updateTaskBoard();
    }
  });

  document.addEventListener('focusout', e => {
    const t = e.target;
    if (t && t.id === 'focusInput') persistFocusNow();
  });

  document.addEventListener('keydown', e => {
    if (palette) {
      if (e.key === 'Escape') { e.preventDefault(); closePalette(true); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); movePalette(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); movePalette(-1); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!e.isComposing && palette.items.length) executePaletteItem(palette.items[palette.index]);
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); const input = document.getElementById('paletteInput'); if (input) input.focus(); return; }
      return;
    }
    if (modalOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      if (e.key === 'Tab') { trapFocus(e, document.querySelector('#modalRoot .modal')); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPalette();
      return;
    }
    const t = e.target;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openTaskModal(null, { date: todayKey() });
    }
  });

  window.addEventListener('beforeunload', () => {
    if (S()) D.saveState();
  });

  /* ============================================================
     Boot
     ============================================================ */
  function viewFromHash() {
    const hash = String(window.location.hash || '').replace(/^#\/?/, '').toLowerCase();
    return D.VIEW_META[hash] ? hash : null;
  }
  function init() {
    D.loadState();
    const initialView = viewFromHash();
    if (initialView) {
      const s = S();
      s.ui.view = initialView;
      if (initialView === 'reflect') s.ui.reflectDate = todayKey();
    }
    renderAll(false);
    maybeShowInstallTip();
    registerServiceWorker();
  }
  window.addEventListener('hashchange', () => {
    const view = viewFromHash();
    const s = S();
    if (!view || !s || s.ui.view === view || modalOpen || palette) return;
    s.ui.view = view;
    renderAll(false);
    scrollTop();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

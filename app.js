/* All habit data stays in this browser. */
(() => {
  'use strict';
  const M = HabitModel;
  const KEY = 'ritm.habits.v1';
  const $ = id => document.getElementById(id);
  const colors = {violet:'#8064df', blue:'#528bcf', green:'#42a385', orange:'#d49a51'};
  let habits = [], weekOffset = 0, pendingDelete = null, loadFailed = false;
  const today = () => M.dateKey(new Date());
  const format = (date, options) => date.toLocaleDateString('ru-RU', options);
  function warn(message) { $('storage-warning').textContent = message; $('storage-warning').hidden = false; }
  try { habits = M.validateData(JSON.parse(localStorage.getItem(KEY) || '[]')); }
  catch (_) { loadFailed = true; warn('Не удалось прочитать сохранённые привычки. Исходные данные не изменены. Проверьте доступ к хранилищу или восстановите данные перед продолжением.'); }
  function save(next) {
    if (loadFailed) { warn('Сохранение заблокировано: сначала восстановите доступ к исходным данным и обновите страницу.'); return false; }
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch (_) { warn('Не удалось сохранить изменения. Разрешите хранение данных в браузере или освободите место и попробуйте снова.'); return false; }
    habits = next;
    $('storage-warning').hidden = true;
    render();
    return true;
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function render() {
    const now = new Date();
    const todayKey = M.dateKey(now);
    $('today-date').textContent = format(now, {day:'numeric',month:'long',year:'numeric'});
    $('total').textContent = habits.length;
    $('nav-count').textContent = habits.length;
    const stats = M.progress(habits,todayKey);
    $('completed').textContent = stats.completed;
    $('percent').replaceChildren(document.createTextNode(stats.percent),el('span','','%'));
    $('progress-ring').style.setProperty('--progress',`${stats.percent}%`);
    $('motivation').textContent = stats.total && stats.completed === stats.total ? 'Всё получилось. Так держать!' : stats.completed ? 'Хорошее начало. Продолжай!' : 'Самое время начать';
    $('denominator').textContent = ` / ${habits.length}`;
    const dates = M.weekDates(now, weekOffset);
    const weekly = M.weeklyProgress(habits, now, weekOffset);
    $('week-label').textContent = `${format(dates[0], {day:'numeric',month:'long'})} — ${format(dates[6], {day:'numeric',month:'long',year:'numeric'})}`;
    $('week-summary').textContent = `${weekly.completed} из ${weekly.total} · ${weekly.percent}%`;
    $('next-week').disabled = weekOffset === 0;
    const header = $('days-header');
    const summary = $('days-summary');
    const daySummaries = [];
    while (header.children.length > 1) header.lastChild.remove();
    for (const date of dates) {
      const key = M.dateKey(date);
      const th = el('th', key === todayKey ? 'is-today' : '');
      th.scope = 'col';
      th.append(el('span','day-name',format(date,{weekday:'short'})),el('span','day-date',date.getDate()));
      header.append(th);
      const count = weekly.byDay[key];
      const daySummary = count === undefined
        ? el('td','day-summary day-summary-future','Ещё впереди')
        : el('td','day-summary',`${count} из ${habits.length}`);
      daySummaries.push(daySummary);
    }
    const actions = el('th'); actions.scope = 'col'; actions.append(el('span','sr-only','Действия')); header.append(actions);
    summary.replaceChildren(summary.firstElementChild,...daySummaries,el('td'));
    const list = $('habit-list'); list.replaceChildren();
    for (const habit of habits) {
      const row = el('tr'); row.style.setProperty('--habit-color',colors[habit.color]);
      const title = el('td','habit-cell'), info = el('div','habit-info'), text = el('span','habit-title',habit.name);
      text.append(el('span','habit-subtitle','Каждый день'));
      text.append(el('span','habit-week-summary',`За неделю ${weekly.byHabit[habit.id]} из ${weekly.dayCount}`));
      info.append(el('span','habit-symbol','✦'),text); title.append(info); row.append(title);
      for (const date of dates) {
        const key = M.dateKey(date), checked = habit.days.includes(key);
        const cell = el('td'), button = el('button',`check-day${checked ? ' checked' : ''}`,checked ? '✓' : '');
        button.disabled = key > todayKey;
        button.setAttribute('aria-label',`${habit.name}, ${format(date,{day:'numeric',month:'long',year:'numeric'})}`);
        button.setAttribute('aria-pressed',String(checked));
        button.addEventListener('click',() => {
          if (save(M.toggleDay(habits,habit.id,key,today()))) {
            $('announcement').textContent = checked ? 'Отметка снята.' : 'Выполнение отмечено.';
            const newRow = Array.from(list.children).find(r => r.dataset.id === habit.id);
            newRow?.querySelectorAll('.check-day')[dates.indexOf(date)]?.focus();
          }
        });
        cell.append(button); row.append(cell);
      }
      row.dataset.id = habit.id;
      const deleteCell = el('td'), remove = el('button','delete-button','×');
      remove.setAttribute('aria-label',`Удалить привычку «${habit.name}»`);
      remove.addEventListener('click',() => {
        pendingDelete = habit.id;
        $('delete-description').textContent = `«${habit.name}»`;
        $('delete-dialog').showModal();
        $('cancel-delete').focus();
      });
      deleteCell.append(remove); row.append(deleteCell); list.append(row);
    }
    $('empty').hidden = habits.length > 0;
  }
  function openAdd() { $('add-form').reset(); $('form-error').textContent = ''; $('habit-name').removeAttribute('aria-invalid'); $('add-dialog').showModal(); $('habit-name').focus(); }
  $('open-add').addEventListener('click',openAdd);
  $('empty-add').addEventListener('click',openAdd);
  for (const id of ['close-add','cancel-add']) $(id).addEventListener('click',() => $('add-dialog').close());
  $('add-form').addEventListener('submit',event => {
    event.preventDefault();
    try {
      const next = M.addHabit(habits,$('habit-name').value,new FormData($('add-form')).get('color'),crypto.randomUUID());
      if (save(next)) { $('add-dialog').close(); $('announcement').textContent = 'Привычка добавлена.'; }
      else $('form-error').textContent = 'Не удалось сохранить привычку. Проверьте хранилище браузера.';
    } catch (error) { $('form-error').textContent = error.message; $('habit-name').setAttribute('aria-invalid','true'); $('habit-name').focus(); }
  });
  $('previous-week').addEventListener('click',() => { weekOffset--; render(); });
  $('next-week').addEventListener('click',() => { weekOffset = Math.min(0,weekOffset + 1); render(); });
  $('current-week').addEventListener('click',() => { weekOffset = 0; render(); });
  $('cancel-delete').addEventListener('click',() => $('delete-dialog').close());
  $('delete-dialog').addEventListener('close',() => { pendingDelete = null; });
  $('confirm-delete').addEventListener('click',() => {
    if (pendingDelete && save(M.deleteHabit(habits,pendingDelete))) {
      $('delete-dialog').close();
      $('announcement').textContent = 'Привычка удалена.';
      $('open-add').focus();
    } else if (pendingDelete) {
      $('delete-dialog').close();
      $('storage-warning').scrollIntoView({block:'center'});
    }
  });
  document.addEventListener('visibilitychange',() => { if (!document.hidden) render(); });
  let renderedDate = today();
  setInterval(() => {
    if (renderedDate !== today()) { renderedDate = today(); render(); }
  },60000);
  render();
})();

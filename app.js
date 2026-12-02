/* All habit data stays in this browser. */
(() => {
  'use strict';
  const M = HabitModel;
  const KEY = 'ritm.habits.v1';
  const $ = id => document.getElementById(id);
  const colors = {violet:'#8064df', blue:'#528bcf', green:'#42a385', orange:'#d49a51'};
  let habits = [], weekOffset = 0, pendingDelete = null, storedData;
  const today = () => M.dateKey(new Date());
  const format = (date, options) => date.toLocaleDateString('ru-RU', options);
  function warn(message) { $('storage-warning').textContent = message; $('storage-warning').hidden = false; }
  function readStorage() {
    try {
      const data = localStorage.getItem(KEY);
      return {data, list: M.validateData(JSON.parse(data ?? '[]'))};
    } catch (_) {
      warn('Не удалось прочитать сохранённые привычки. Исходные данные не изменены. Проверьте доступ к хранилищу или восстановите данные перед продолжением.');
      return null;
    }
  }
  function displaySaved(data, list) {
    storedData = data;
    habits = list;
    $('storage-warning').hidden = true;
    render();
  }
  async function save(change) {
    if (!navigator.locks) {
      warn('Сохранение между вкладками недоступно. Откройте приложение на localhost в актуальном браузере.');
      return false;
    }
    let changeError;
    try {
      return await navigator.locks.request(KEY, () => {
        // Чтение, изменение и запись одного списка выполняются под общей блокировкой.
        const current = readStorage();
        if (!current) return false;
        let next;
        try { next = change(current.list); }
        catch (error) { changeError = error; throw error; }
        const data = next === current.list ? current.data : JSON.stringify(next);
        if (data !== current.data) localStorage.setItem(KEY, data);
        displaySaved(data, next);
        return true;
      });
    } catch (error) {
      if (changeError) throw changeError;
      warn('Не удалось сохранить изменения. Разрешите хранение данных в браузере или освободите место и попробуйте снова.');
      return false;
    }
  }
  function syncStorage() {
    const current = readStorage();
    if (current && current.data !== storedData) displaySaved(current.data, current.list);
  }
  window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === KEY || event.key === null)) syncStorage();
  });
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
        button.addEventListener('click',async () => {
          if (await save(current => {
            const savedHabit = current.find(item => item.id === habit.id);
            if (!savedHabit || savedHabit.days.includes(key) !== checked) return current;
            return M.toggleDay(current,habit.id,key,today());
          })) {
            const newRow = Array.from(list.children).find(r => r.dataset.id === habit.id);
            const newButton = newRow?.querySelectorAll('.check-day')[dates.indexOf(date)];
            if (newButton) {
              $('announcement').textContent = newButton.getAttribute('aria-pressed') === 'true' ? 'Выполнение отмечено.' : 'Отметка снята.';
              newButton.focus();
            }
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
  $('add-form').addEventListener('submit',async event => {
    event.preventDefault();
    const {value: name} = $('habit-name');
    const color = new FormData($('add-form')).get('color');
    try {
      if (await save(current => M.addHabit(current,name,color,crypto.randomUUID()))) { $('add-dialog').close(); $('announcement').textContent = 'Привычка добавлена.'; }
      else $('form-error').textContent = 'Не удалось сохранить привычку. Проверьте хранилище браузера.';
    } catch (error) { $('form-error').textContent = error.message; $('habit-name').setAttribute('aria-invalid','true'); $('habit-name').focus(); }
  });
  $('previous-week').addEventListener('click',() => { weekOffset--; render(); });
  $('next-week').addEventListener('click',() => { weekOffset = Math.min(0,weekOffset + 1); render(); });
  $('current-week').addEventListener('click',() => { weekOffset = 0; render(); });
  $('cancel-delete').addEventListener('click',() => $('delete-dialog').close());
  $('delete-dialog').addEventListener('close',() => { pendingDelete = null; });
  $('confirm-delete').addEventListener('click',async () => {
    const id = pendingDelete;
    if (id && await save(current => M.deleteHabit(current,id))) {
      $('delete-dialog').close();
      $('announcement').textContent = 'Привычка удалена.';
      $('open-add').focus();
    } else if (id) {
      $('delete-dialog').close();
      $('storage-warning').scrollIntoView({block:'center'});
    }
  });
  document.addEventListener('visibilitychange',() => { if (!document.hidden) render(); });
  let renderedDate = today();
  setInterval(() => {
    if (renderedDate !== today()) { renderedDate = today(); render(); }
  },60000);
  syncStorage();
  if (storedData === undefined) render();
})();

/* All habit data stays in this browser. */
(() => {
  'use strict';
  const M = HabitModel;
  const KEY = 'ritm.habits.v1';
  const $ = id => document.getElementById(id);
  const colors = {violet:'#8064df', blue:'#528bcf', green:'#42a385', orange:'#d49a51'};
  let habits = [], weekOffset = 0, pendingDelete = null, storedData;
  let addTrigger;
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
    const list = $('habit-list');
    const active = document.activeElement;
    const focusedRow = list.contains(active) ? active.closest('tr') : null;
    let nextFocus;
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
      const isToday = key === todayKey;
      const th = el('th','px-1 py-2 text-xs font-semibold');
      th.scope = 'col';
      if (isToday) th.setAttribute('aria-current','date');
      const day = el('div','flex flex-col items-center gap-1');
      const dayName = el('span',isToday ? 'text-ritm-on-primary-container' : '',format(date,{weekday:'short'}));
      const dayDate = el('span','grid size-7 place-items-center rounded-full tabular-nums',date.getDate());
      if (isToday) dayDate.classList.add('bg-ritm-primary','text-ritm-on-primary');
      day.append(dayName,dayDate);
      th.append(day);
      header.append(th);
      const count = weekly.byDay[key];
      const daySummary = count === undefined
        ? el('td','px-1 py-2 font-normal text-ritm-on-surface-variant','Ещё впереди')
        : el('td','px-1 py-2 font-semibold tabular-nums',`${count} из ${habits.length}`);
      daySummaries.push(daySummary);
    }
    const actions = el('th','w-16');
    actions.scope = 'col';
    actions.append(el('span','sr-only','Действия'));
    header.append(actions);
    summary.replaceChildren(summary.firstElementChild,...daySummaries,el('td'));
    list.replaceChildren();
    for (const habit of habits) {
      const row = el('tr','border-0 border-b border-solid border-ritm-outline last:border-b-0');
      row.style.setProperty('--habit-color',colors[habit.color]);
      const title = el('th','py-3 pr-2 pl-4 text-left font-normal lg:pl-6');
      title.scope = 'row';
      const info = el('div','flex items-start gap-2 md:gap-3');
      const details = el('div','grid min-w-0 gap-1.5');
      details.append(
        el('span','text-sm leading-snug font-medium wrap-anywhere text-ritm-on-surface',habit.name),
        el('span','text-xs leading-snug text-ritm-on-surface-variant','Каждый день'),
        el('span','text-xs leading-snug font-semibold tabular-nums text-ritm-on-primary-container',`За неделю ${weekly.byHabit[habit.id]} из ${weekly.dayCount}`)
      );
      const symbol = el('span','grid size-8 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--habit-color)_16%,white)] text-[color:color-mix(in_srgb,var(--habit-color)_65%,black)]','✦');
      symbol.setAttribute('aria-hidden','true');
      info.append(symbol,details);
      title.append(info);
      row.append(title);
      for (const date of dates) {
        const key = M.dateKey(date);
        const {disabled, checked} = M.habitDayState(habit, key, todayKey);
        const cell = el('td','px-1 py-2.5');
        const button = el('button','check-day ritm-focus inline-grid size-11 place-items-center rounded-xl border border-solid border-ritm-control-outline bg-ritm-surface-container text-lg! leading-none! font-semibold! enabled:hover:brightness-95 disabled:cursor-default disabled:border-dashed disabled:border-ritm-on-surface-variant disabled:opacity-60 aria-pressed:border-transparent aria-pressed:bg-[color-mix(in_srgb,var(--habit-color)_65%,black)] aria-pressed:text-ritm-on-primary',checked ? '✓' : '');
        button.type = 'button';
        button.disabled = disabled;
        button.dataset.day = key;
        if (!button.disabled && focusedRow?.dataset.id === habit.id && active.dataset.day === key) nextFocus = button;
        button.setAttribute('aria-label',`${habit.name}, ${format(date,{day:'numeric',month:'long',year:'numeric'})}`);
        button.setAttribute('aria-pressed',String(checked));
        button.addEventListener('click',async () => {
          if (await save(current => {
            const savedHabit = current.find(item => item.id === habit.id);
            if (!savedHabit || savedHabit.days.includes(key) !== checked) return current;
            return M.toggleDay(current,habit.id,key,today());
          })) {
            const savedHabit = habits.find(item => item.id === habit.id);
            if (savedHabit) {
              $('announcement').textContent = savedHabit.days.includes(key) ? 'Выполнение отмечено.' : 'Отметка снята.';
            }
          }
        });
        cell.append(button); row.append(cell);
      }
      row.dataset.id = habit.id;
      const deleteCell = el('td','py-2.5');
      const remove = el('button','delete-habit ritm-focus inline-grid size-11 place-items-center rounded-full border-0 bg-transparent text-ritm-on-surface-variant hover:bg-red-50 hover:text-red-700');
      remove.type = 'button';
      if (focusedRow?.dataset.id === habit.id && !active.dataset.day) nextFocus = remove;
      remove.append(el('span','text-2xl leading-none','×'));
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
    if (nextFocus) nextFocus.focus({preventScroll:true});
    else if (focusedRow) $('week-table-scroll').focus();
  }
  // Открывает форму со значениями по умолчанию.
  function openAdd(event) {
    addTrigger = event.currentTarget;
    $('add-form').reset();
    $('form-storage-error').textContent = '';
    setHabitFieldError('habit-name', 'habit-name-error', '');
    setHabitFieldError('habit-color', 'habit-color-error', '');
    $('add-dialog').showModal();
    $('habit-name').focus();
  }
  $('open-add').addEventListener('click',openAdd);
  $('empty-add').addEventListener('click',openAdd);
  function closeAdd() {
    if (!$('add-dialog').open) return;
    $('add-dialog').close();
    (addTrigger === $('empty-add') && $('empty').hidden ? $('open-add') : addTrigger).focus();
  }
  $('add-dialog').addEventListener('cancel',event => {
    event.preventDefault();
    closeAdd();
  });
  for (const id of ['close-add','cancel-add']) $(id).addEventListener('click',closeAdd);
  // Обновляет сообщение и состояние ошибки у поля.
  function setHabitFieldError(fieldId, errorId, message) {
    $(errorId).textContent = message;
    if (message) {
      $(fieldId).setAttribute('aria-invalid', 'true');
    } else {
      $(fieldId).removeAttribute('aria-invalid');
    }
  }
  // Перепроверяет название, если у поля уже показана ошибка.
  function recheckHabitName(event) {
    const input = event.currentTarget;
    if (input.hasAttribute('aria-invalid')) {
      const message = M.getHabitNameError(habits, input.value);
      setHabitFieldError('habit-name', 'habit-name-error', message);
    }
  }
  // Перепроверяет цвет, если у группы уже показана ошибка.
  function recheckHabitColor(event) {
    const group = event.currentTarget;
    if (group.hasAttribute('aria-invalid')) {
      const color = new FormData(group.form).get('color');
      setHabitFieldError('habit-color', 'habit-color-error', M.getHabitColorError(color));
    }
  }
  // Ставит фокус на выбранный или первый доступный переключатель цвета.
  function focusHabitColor() {
    const group = $('habit-color');
    const selected = group.querySelector('input[name="color"]:checked:enabled');
    const firstAvailable = group.querySelector('input[type="radio"]:enabled');
    (selected ?? firstAvailable)?.focus();
  }
  // Проверяет оба поля перед сохранением новой привычки.
  async function submitHabit(event) {
    event.preventDefault();
    const storageError = $('form-storage-error');
    storageError.textContent = '';
    const {value: name} = $('habit-name');
    const color = new FormData(event.currentTarget).get('color');
    const nameError = M.getHabitNameError(habits, name);
    const colorError = M.getHabitColorError(color);
    setHabitFieldError('habit-name', 'habit-name-error', nameError);
    setHabitFieldError('habit-color', 'habit-color-error', colorError);
    if (nameError) {
      $('habit-name').focus();
    } else if (colorError) {
      focusHabitColor();
    } else {
      try {
        // Добавление повторно проверяет название по списку, прочитанному под блокировкой.
        if (await save(current => M.addHabit(current,name,color,crypto.randomUUID()))) {
          closeAdd();
          $('announcement').textContent = 'Привычка добавлена.';
        } else {
          storageError.textContent = 'Не удалось сохранить привычку. Проверьте хранилище браузера.';
        }
      } catch (error) {
        setHabitFieldError('habit-name', 'habit-name-error', error.message);
        $('habit-name').focus();
      }
    }
  }
  $('add-form').addEventListener('submit',submitHabit);
  $('habit-name').addEventListener('input',recheckHabitName);
  $('habit-color').addEventListener('change',recheckHabitColor);
  $('previous-week').addEventListener('click',() => { weekOffset--; render(); });
  $('next-week').addEventListener('click',() => {
    const moveFocus = document.activeElement === $('next-week');
    weekOffset = Math.min(0,weekOffset + 1);
    render();
    if (weekOffset === 0 && moveFocus) $('current-week').focus();
  });
  $('current-week').addEventListener('click',() => { weekOffset = 0; render(); });
  function closeDelete(focusTarget) {
    const row = Array.from($('habit-list').rows).find(item => item.dataset.id === pendingDelete);
    pendingDelete = null;
    $('delete-dialog').close();
    (focusTarget ?? row?.querySelector('.delete-habit') ?? $('week-table-scroll')).focus();
  }
  $('cancel-delete').addEventListener('click',() => closeDelete());
  $('delete-dialog').addEventListener('cancel',event => {
    event.preventDefault();
    closeDelete();
  });
  $('confirm-delete').addEventListener('click',async () => {
    const id = pendingDelete;
    if (id && await save(current => M.deleteHabit(current,id))) {
      if (pendingDelete === id) closeDelete($('open-add'));
      $('announcement').textContent = 'Привычка удалена.';
    } else if (id) {
      if (pendingDelete === id) closeDelete();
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

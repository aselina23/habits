/* Pure domain functions shared by the interface and browser checks. */
(function (root) {
  'use strict';
  const COLORS = ['violet', 'blue', 'green', 'orange'];
  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function weekDates(today, offset = 0) {
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7 + offset * 7);
    return Array.from({length: 7}, (_, i) => {
      const date = new Date(monday);
      date.setDate(date.getDate() + i);
      return date;
    });
  }
  // Приводит название к единому виду для сохранения и сравнения.
  function normalizeName(value) { return value.normalize('NFC').trim().replace(/\s+/gu, ' '); }
  // Сопоставляет регистры одной кодовой точки без контекста соседних букв.
  function foldNameCharacter(character) {
    if (character === '\u0131') return character; // Безточечная ı отличается от i.
    const uppercase = character.toLowerCase().toUpperCase();
    return /\p{Script=Cherokee}/u.test(character) ? uppercase : uppercase.toLowerCase();
  }
  // Готовит название к регистронезависимому сравнению с учётом Unicode и пробелов.
  function foldHabitName(name) {
    const characters = Array.from(normalizeName(name).normalize('NFD'));
    return characters.map(foldNameCharacter).join('').normalize('NFC');
  }
  // Ищет совпадение названия с учётом нормализации и без учёта регистра.
  function hasHabitName(habits, name) {
    const foldedName = foldHabitName(name);
    return habits.some(habit => foldHabitName(habit.name) === foldedName);
  }
  // Ищет начало веб-адреса отдельно от соседнего слова или домена.
  function containsWebLink(name) {
    const httpLink = /(?<![\p{L}\p{M}\p{N}_])https?:\/\/(?:[\p{L}\p{N}]|\[[\da-f:.]+\])/iu;
    const wwwLink = /(?<![\p{L}\p{M}\p{N}_./-])www\.[\p{L}\p{N}]/iu;
    if (httpLink.test(name) || wwwLink.test(name)) return true;

    const linkPrefix = /((?<![\p{L}\p{M}\p{N}_])https?:\/\/|(?<![\p{L}\p{M}\p{N}_./-])www\.)(?=([^\s/\\:?#<>"()[\]{}]+))/giu;
    for (const [, prefix, host] of name.matchAll(linkPrefix)) {
      if (isEncodedWebHost(prefix, host)) return true;
    }
    return false;
  }
  // Проверяет процентное кодирование и допустимость декодированного имени хоста.
  function isEncodedWebHost(prefix, host) {
    if (!/%[\da-f]{2}/i.test(host)) return false;
    let decodedHost;
    try {
      decodedHost = decodeURIComponent(host);
    } catch {
      return false;
    }
    if (/[\u0000-\u0020\u007f#%/:<>?@[\]\\^|]/u.test(decodedHost)) return false;
    const domain = prefix.toLowerCase() === 'www.' ? prefix + decodedHost : decodedHost;
    return URL.canParse(`https://${domain}`);
  }
  // Возвращает сообщение о первом нарушенном правиле названия.
  function getHabitNameError(habits, name) {
    const trimmedName = name.trim();
    const htmlTag = /<\/?[a-z][^\s/<>"']*(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/i;
    if (trimmedName === '') {
      return 'Введите название привычки.';
    } else if (Array.from(trimmedName).length > 60) {
      return 'Введите название от 1 до 60 символов.';
    } else if (htmlTag.test(trimmedName)) {
      return 'Уберите HTML-теги из названия привычки.';
    } else if (containsWebLink(trimmedName)) {
      return 'Не добавляйте ссылки в название привычки.';
    } else if (/^[\p{Decimal_Number}\p{Punctuation}\p{White_Space}\s]+$/u.test(trimmedName)) {
      return 'Добавьте в название букву, эмодзи или другой символ кроме цифр и знаков пунктуации.';
    } else if (hasHabitName(habits, trimmedName)) {
      return 'Такая привычка уже есть. Выберите другое название.';
    }
    return '';
  }
  // Возвращает ошибку, если цвет отсутствует или не входит в палитру.
  function getHabitColorError(color) {
    return COLORS.includes(color) ? '' : 'Выберите цвет привычки.';
  }
  // Возвращает список с новой привычкой после проверки названия и цвета.
  function addHabit(habits, name, color, id) {
    const nameError = getHabitNameError(habits, name);
    if (nameError) throw new Error(nameError);
    const colorError = getHabitColorError(color);
    if (colorError) throw new Error(colorError);
    return [...habits, {id, name: normalizeName(name), color, days: []}];
  }
  function validDate(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const d = new Date(`${key}T12:00:00`);
    return !Number.isNaN(d.getTime()) && dateKey(d) === key;
  }
  function validateData(value) {
    if (!Array.isArray(value)) throw new Error('Неверный формат сохранённых данных.');
    const ids = new Set(), names = new Set();
    for (const h of value) {
      // NFC может удлинить название, поэтому исходную длину проверяем только при добавлении.
      if (!h || typeof h.id !== 'string' || !h.id || ids.has(h.id) || typeof h.name !== 'string' || !h.name.trim() || !COLORS.includes(h.color) || !Array.isArray(h.days) || !h.days.every(d => typeof d === 'string' && validDate(d)) || new Set(h.days).size !== h.days.length) throw new Error('Сохранённые данные повреждены.');
      // Сохранённые записи проверяем по старому правилу, чтобы допустимые раньше названия продолжали загружаться.
      const name = normalizeName(h.name).toLocaleLowerCase('ru');
      if (names.has(name)) throw new Error('В сохранённых данных есть повторяющиеся привычки.');
      ids.add(h.id); names.add(name);
    }
    return value;
  }
  function toggleDay(habits, id, day, today) {
    if (!validDate(day) || day > today) throw new Error('Будущие даты отмечать нельзя.');
    return habits.map(h => h.id === id ? {...h, days:h.days.includes(day) ? h.days.filter(d => d !== day) : [...h.days,day]} : h);
  }
  // Определяет доступность кнопки дня и видимость сохранённой отметки.
  function habitDayState(habit, day, today) {
    const disabled = day > today;
    return {disabled, checked: !disabled && habit.days.includes(day)};
  }
  function progress(habits, day) {
    const completed = habits.filter(h => h.days.includes(day)).length;
    return {completed, total:habits.length, percent:habits.length ? Math.round(completed / habits.length * 100) : 0};
  }
  function weeklyProgress(habits, today, offset = 0) {
    const todayKey = dateKey(today);
    const days = weekDates(today, offset).map(dateKey).filter(day => day <= todayKey);
    const total = habits.length * days.length;
    const byHabit = Object.create(null);
    const byDay = Object.fromEntries(days.map(day => [day, 0]));
    let completed = 0;
    for (const habit of habits) {
      let count = 0;
      for (const day of days) {
        if (habit.days.includes(day)) {
          count++;
          byDay[day]++;
        }
      }
      byHabit[habit.id] = count;
      completed += count;
    }
    return {completed, total, percent:total ? Math.round(completed / total * 100) : 0, dayCount:days.length, byHabit, byDay};
  }
  function deleteHabit(habits, id) { return habits.filter(h => h.id !== id); }
  root.HabitModel = {COLORS, dateKey, weekDates, addHabit, getHabitNameError, getHabitColorError, validateData, toggleDay, habitDayState, progress, weeklyProgress, deleteHabit};
})(globalThis);

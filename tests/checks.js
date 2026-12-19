(() => {
  const M = HabitModel, results = [];
  let failures = 0;
  function check(name, fn) {
    try { fn(); results.push(`✓ ${name}`); } catch (error) { failures++; results.push(`✗ ${name}: ${error.message}`); }
  }
  function equal(actual, expected) { if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${JSON.stringify(actual)} ≠ ${JSON.stringify(expected)}`); }
  // Проверяет отказ и при необходимости точный текст ошибки.
  function rejects(fn, expectedMessage) {
    try {
      fn();
    } catch (error) {
      if (expectedMessage !== undefined) equal(error.message, expectedMessage);
      return;
    }
    throw new Error('Ожидался отказ');
  }
  const emptyError = 'Введите название привычки.';
  const lengthError = 'Введите название от 1 до 60 символов.';
  const duplicateError = 'Такая привычка уже есть. Выберите другое название.';
  const htmlError = 'Уберите HTML-теги из названия привычки.';
  const linkError = 'Не добавляйте ссылки в название привычки.';
  const compositionError = 'Добавьте в название букву, эмодзи или другой символ кроме цифр и знаков пунктуации.';
  const colorError = 'Выберите цвет привычки.';
  const one = M.addHabit([],'  Читать   20 минут  ','blue','one');
  const two = M.addHabit(one,'Гулять','green','two');
  check('Название нормализуется, цвет сохраняется',() => { equal(one[0].name,'Читать 20 минут'); equal(one[0].color,'blue'); });
  check('Пустое название отклонено', () => {
    rejects(() => M.addHabit([], '', 'blue', 'x'), emptyError);
    rejects(() => M.addHabit([], '   ', 'blue', 'x'), emptyError);
  });
  check('Название длиннее 60 символов отклонено', () => {
    rejects(() => M.addHabit([], 'я'.repeat(61), 'blue', 'x'), lengthError);
    rejects(() => M.addHabit([], 'а'.repeat(300), 'blue', 'x'), lengthError);
  });
  check('60 эмодзи с пробелами по краям сохраняются целиком',() => {
    const name = '😀'.repeat(60);
    equal(M.addHabit([],`  ${name}  `,'blue','x')[0].name,name);
  });
  check('61 эмодзи отклоняется', () =>
    rejects(() => M.addHabit([], '😀'.repeat(61), 'blue', 'x'), lengthError));
  check('Внутренние пробелы учитываются до нормализации', () =>
    rejects(() => M.addHabit([], `а${' '.repeat(59)}б`, 'blue', 'x'), lengthError));
  check('Комбинируемый знак учитывается до нормализации Unicode', () =>
    rejects(() => M.addHabit([], `${'а'.repeat(59)}е\u0308`, 'blue', 'x'), lengthError));
  check('Дубликат с другим регистром и пробелами отклонён', () => {
    rejects(() => M.addHabit(one, ' ЧИТАТЬ  20 минут ', 'green', 'x'), duplicateError);
    rejects(() => M.addHabit(two, 'гулять', 'green', 'x'), duplicateError);
    rejects(() => M.addHabit(two, 'ГУЛЯТЬ', 'green', 'x'), duplicateError);
  });
  for (const [first, second] of [['ΟΣ', 'οσ'], ['ΟΣ', 'ος'], ['οσ', 'ος']]) {
    check(`Формы сигмы «${first}» и «${second}» совпадают в обоих порядках`, () => {
      for (const [savedName, newName] of [[first, second], [second, first]]) {
        const habits = M.addHabit([], savedName, 'blue', 'first');
        equal(M.getHabitNameError(habits, newName), duplicateError);
        rejects(() => M.addHabit(habits, newName, 'green', 'second'), duplicateError);
        equal(habits.map(habit => habit.name), [savedName]);
      }
    });
  }
  check('Положение сигмы в слове не влияет на поиск дубликатов', () => {
    const habits = M.addHabit([], 'ΟΣΑ', 'blue', 'first');
    rejects(() => M.addHabit(habits, 'οςα', 'green', 'second'), duplicateError);
  });
  check('Сопоставление Unicode учитывает NFC и нормализацию пробелов', () => {
    const habits = M.addHabit([], '  Йога   ΟΣ  ', 'blue', 'first');
    rejects(() => M.addHabit(habits, 'и\u0306ОГА \u00A0οσ', 'green', 'second'), duplicateError);
    equal(habits[0].name, 'Йога ΟΣ');
  });
  check('Сопоставление Unicode учитывает несколько букв и регистр вне основной плоскости', () => {
    const habits = M.addHabit(M.addHabit([], 'Straße', 'blue', 'first'), '𐐀', 'green', 'second');
    rejects(() => M.addHabit(habits, 'STRASSE', 'orange', 'third'), duplicateError);
    rejects(() => M.addHabit(habits, '𐐨', 'orange', 'third'), duplicateError);
  });
  check('Разные буквы и диакритические знаки сохраняют различия', () => {
    const habits = M.addHabit([], 'Αθήνα', 'blue', 'first');
    const otherNames = ['Αθηνα', 'Αθήμα', 'i', 'ı', 'İ'];
    const saved = otherNames.reduce((list, name, index) => M.addHabit(list, name, 'green', String(index)), habits);
    equal(saved.slice(1).map(habit => habit.name), otherNames);
  });
  check('Названия с HTML-тегами отклоняются', () => {
    const taggedNames = [
      '<b>Читать</b>', '<script>alert(1)</script>', 'Читать <br />',
      'Читать </b>', 'Читать <span title="5 > 3">'
    ];
    for (const name of taggedNames) {
      rejects(() => M.addHabit([], name, 'blue', 'x'), htmlError);
    }
  });
  const namesWithLinks = [
    'http://example.com', 'https://example.com', 'www.example.com',
    'Читать http://example.com утром', 'Читать (HTTPS://example.com/a?x=1)',
    'Читать WWW.example.com утром'
  ];
  for (const name of namesWithLinks) {
    check(`Название со ссылкой «${name}» отклонено`, () => {
      equal(M.getHabitNameError([], name), linkError);
      rejects(() => M.addHabit([], name, 'blue', 'x'), linkError);
    });
  }
  check('Для слишком длинного названия со ссылкой показывается ошибка длины', () =>
    rejects(() => M.addHabit([], `${'а'.repeat(60)} https://example.com`, 'blue', 'x'), lengthError));
  check('Для ссылки внутри HTML-тега показывается ошибка HTML', () =>
    rejects(() => M.addHabit([], '<b>https://example.com</b>', 'blue', 'x'), htmlError));
  for (const name of [
    'https://%65xample.com', 'Читать HTTP://%65xample.com утром',
    'Читать (WWW.%65xample.com)', 'https://%D1%80%D0%B8%D1%82%D0%BC.example',
    'https://-%65xample.com'
  ]) {
    check(`Название с закодированным хостом «${name}» отклонено`, () => {
      equal(M.getHabitNameError([], name), linkError);
      rejects(() => M.addHabit([], name, 'blue', 'x'), linkError);
    });
  }
  check('Длина проверяется раньше ссылки с закодированным хостом', () =>
    rejects(() => M.addHabit([], `${'а'.repeat(60)} https://%65xample.com`, 'blue', 'x'), lengthError));
  check('HTML проверяется раньше ссылки с закодированным хостом', () =>
    rejects(() => M.addHabit([], '<b>https://%65xample.com</b>', 'blue', 'x'), htmlError));
  check('Префикс без адреса или с неверным кодированием допустим', () => {
    for (const name of ['Читать http://', 'Читать www.', 'https://%GG', 'https://%20', 'www.%2F']) {
      equal(M.addHabit([], name, 'blue', 'x')[0].name, name);
    }
  });
  check('Закодированный хост не меняет границы распознавания префиксов', () => {
    for (const name of ['Читать xhttps://%65xample.com', 'Читать my-www.%65xample.com']) {
      equal(M.addHabit([], name, 'blue', 'x')[0].name, name);
    }
  });
  for (const name of ['Обсудить www', 'Изучать example.com', 'Изучать my-www.example.com']) {
    check(`Название без ссылки «${name}» сохраняется`, () =>
      equal(M.addHabit([], name, 'blue', 'x')[0].name, name));
  }
  for (const name of ['123456', '!!!???', '123 !?', '１２３']) {
    check(`Название «${name}» отклонено`, () =>
      rejects(() => M.addHabit([], name, 'blue', 'x'), compositionError));
  }
  for (const name of ['Run 5 km', 'Йога 🧘', 'Читать < 20 минут']) {
    check(`Название «${name}» сохраняется`, () =>
      equal(M.addHabit([], name, 'blue', 'x')[0].name, name));
  }
  check('Недопустимый цвет отклонён', () =>
    rejects(() => M.addHabit([], 'Гулять', 'pink', 'x'), colorError));
  check('Отсутствующий цвет отклонён', () => {
    rejects(() => M.addHabit([], 'Гулять', null, 'x'), colorError);
    rejects(() => M.addHabit([], 'Гулять', undefined, 'x'), colorError);
  });
  for (const color of ['violet', 'blue', 'green', 'orange']) {
    check(`Допустимый цвет ${color} сохраняется`, () =>
      equal(M.addHabit([], 'Гулять', color, 'x')[0].color, color));
  }
  check('Пустой прогресс — 0%',() => equal(M.progress([],'2026-11-27').percent,0));
  const marked = M.toggleDay(two,'one','2026-11-27','2026-11-27');
  check('Одна отметка из двух — 50%',() => equal(M.progress(marked,'2026-11-27'),{completed:1,total:2,percent:50}));
  check('Две отметки из двух — 100%',() => equal(M.progress(M.toggleDay(marked,'two','2026-11-27','2026-11-27'),'2026-11-27').percent,100));
  check('Повторное нажатие снимает только нужную отметку',() => equal(M.toggleDay(marked,'one','2026-11-27','2026-11-27'),two));
  check('Исходные данные не изменяются',() => equal(two[0].days,[]));
  check('Будущая дата отклонена',() => rejects(() => M.toggleDay(two,'one','2026-11-28','2026-11-27')));
  check('Невозможная дата отклонена',() => rejects(() => M.toggleDay(two,'one','2026-02-30','2026-11-27')));
  check('Неделя начинается с понедельника и проходит границу года',() => equal(M.weekDates(new Date(2027,0,3)).map(M.dateKey),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']));
  check('Прошлая неделя',() => equal(M.dateKey(M.weekDates(new Date(2026,10,27),-1)[0]),'2026-11-16'));
  const weeklyToday = new Date(2026,11,2);
  const habitWithFutureMark = {id: 'future-mark', name: 'Читать', color: 'blue', days: ['2026-12-01','2026-12-02','2026-12-03']};
  check('Сохранённая отметка за будущий день скрыта, кнопка недоступна', () => {
    equal(M.habitDayState(habitWithFutureMark, '2026-12-03', '2026-12-02'), {disabled:true, checked:false});
  });
  check('Сегодняшняя и прошедшая отметки видны, кнопки доступны', () => {
    for (const day of ['2026-12-01','2026-12-02']) {
      equal(M.habitDayState(habitWithFutureMark, day, '2026-12-02'), {disabled:false, checked:true});
    }
    equal(M.habitDayState(habitWithFutureMark, '2026-11-30', '2026-12-02'), {disabled:false, checked:false});
  });
  check('При наступлении даты сохранённая отметка появляется и входит в итоги', () => {
    const day = '2026-12-03';
    const before = M.weeklyProgress([habitWithFutureMark], weeklyToday);
    const after = M.weeklyProgress([habitWithFutureMark], new Date(2026,11,3));
    equal(M.habitDayState(habitWithFutureMark, day, day), {disabled:false, checked:true});
    equal([before.completed, Object.hasOwn(before.byDay, day)], [2,false]);
    equal([after.completed, after.byHabit[habitWithFutureMark.id], after.byDay[day]], [3,3,1]);
    equal(M.progress([habitWithFutureMark], day).completed, 1);
  });
  check('Отрисовка будущего дня не удаляет отметку из сохранённых данных', () => {
    const stored = JSON.stringify([habitWithFutureMark]);
    const [habit] = M.validateData(JSON.parse(stored));
    M.habitDayState(habit, '2026-12-03', '2026-12-02');
    equal(JSON.stringify([habit]), stored);
  });
  const weeklyHabits = [
    {...two[0],days:['2026-11-24','2026-11-30','2026-12-02']},
    {...two[1],days:['2026-11-29','2026-12-01']}
  ];
  function weeklyTotals(habits, today, offset) {
    const {completed,total,percent,dayCount,byHabit} = M.weeklyProgress(habits,today,offset);
    return {completed,total,percent,dayCount,byHabit};
  }
  check('Текущая неделя до среды включительно — 3 из 6, 50%',() =>
    equal(weeklyTotals(weeklyHabits,weeklyToday),{completed:3,total:6,percent:50,dayCount:3,byHabit:{one:2,two:1}}));
  check('Прошлая неделя целиком — 2 из 14, 14%',() =>
    equal(weeklyTotals(weeklyHabits,weeklyToday,-1),{completed:2,total:14,percent:14,dayCount:7,byHabit:{one:1,two:1}}));
  check('Отметки вне выбранной недели и в будущем исключаются',() =>
    equal(weeklyTotals([{...one[0],days:['2026-11-29','2026-12-02','2026-12-03','2026-12-07']}],weeklyToday),
      {completed:1,total:3,percent:33,dayCount:3,byHabit:{one:1}}));
  check('После снятия отметки — 2 из 6, 33%',() =>
    equal(weeklyTotals(M.toggleDay(weeklyHabits,'two','2026-12-01','2026-12-02'),weeklyToday),
      {completed:2,total:6,percent:33,dayCount:3,byHabit:{one:2,two:0}}));
  check('Пустой список за неделю — 0 из 0, 0%',() =>
    equal(weeklyTotals([],weeklyToday),{completed:0,total:0,percent:0,dayCount:3,byHabit:{}}));
  check('Неделя на границе года учитывает отметки декабря и января',() =>
    equal(weeklyTotals([{...one[0],days:['2026-12-28','2027-01-01','2027-01-02']}],new Date(2027,0,1)),
      {completed:2,total:5,percent:40,dayCount:5,byHabit:{one:2}}));
  check('Итоги прошедшей недели используют текущий список привычек',() => {
    const added = M.addHabit(weeklyHabits,'Пить воду','violet','three');
    equal(weeklyTotals(added,weeklyToday,-1),{completed:2,total:21,percent:10,dayCount:7,byHabit:{one:1,two:1,three:0}});
    equal(weeklyTotals(M.deleteHabit(added,'one'),weeklyToday,-1),{completed:1,total:14,percent:7,dayCount:7,byHabit:{two:1,three:0}});
  });
  check('Итоги привязаны к идентификаторам привычек независимо от порядка строк',() => {
    const reordered = [{...weeklyHabits[1],id:'__proto__'},weeklyHabits[0]];
    const {dayCount, byHabit} = M.weeklyProgress(M.validateData(reordered),weeklyToday);
    equal([dayCount,byHabit.one,byHabit['__proto__']],[3,2,1]);
  });
  check('Итоги текущей недели по дням исключают будущие даты',() => {
    const habits = [weeklyHabits[0],{...weeklyHabits[1],days:[...weeklyHabits[1].days,'2026-12-03']}];
    equal(M.weeklyProgress(habits,weeklyToday).byDay,{'2026-11-30':1,'2026-12-01':1,'2026-12-02':1});
  });
  check('В прошедшей неделе есть итоги за все семь дней, в том числе без отметок',() =>
    equal(M.weeklyProgress(weeklyHabits,weeklyToday,-1).byDay,
      {'2026-11-23':0,'2026-11-24':1,'2026-11-25':0,'2026-11-26':0,'2026-11-27':0,'2026-11-28':0,'2026-11-29':1}));
  check('После снятия отметки меняется итог только её дня',() => {
    const habits = M.toggleDay(weeklyHabits,'two','2026-12-01','2026-12-02');
    equal(M.weeklyProgress(habits,weeklyToday).byDay,{'2026-11-30':1,'2026-12-01':0,'2026-12-02':1});
  });
  check('Удаление сохраняет другую привычку и её отметки',() => equal(M.deleteHabit(marked,'two'),[marked[0]]));
  check('После удаления последней привычки — пустой список',() => equal(M.deleteHabit(one,'one'),[]));
  check('Данные переживают сериализацию',() => equal(M.validateData(JSON.parse(JSON.stringify(marked))),marked));
  check('Ранее сохранённые названия загружаются с цветами и отметками', () => {
    const legacyHabits = [
      {id: 'digits', name: '123456', color: 'blue', days: ['2026-11-24']},
      {id: 'punctuation', name: '!!!???', color: 'green', days: ['2026-11-25']},
      {id: 'html', name: '<b>Читать</b>', color: 'orange', days: ['2026-11-26']}
    ];
    equal(M.validateData(JSON.parse(JSON.stringify(legacyHabits))), legacyHabits);
  });
  check('Ранее сохранённое название со ссылкой загружается с цветом и отметкой', () => {
    const legacyHabits = [
      {id: 'link', name: 'Читать https://example.com', color: 'green', days: ['2026-11-24']}
    ];
    equal(M.validateData(JSON.parse(JSON.stringify(legacyHabits))), legacyHabits);
  });
  check('Ранее сохранённая привычка с закодированным хостом загружается с цветом и отметкой', () => {
    const legacyHabits = [
      {id: 'encoded-link', name: 'Читать https://%65xample.com', color: 'orange', days: ['2026-11-25']}
    ];
    equal(M.validateData(JSON.parse(JSON.stringify(legacyHabits))), legacyHabits);
  });
  const legacySigmaHabits = [
    {id: 'sigma-upper', name: 'ΟΣ', color: 'blue', days: ['2026-11-24']},
    {id: 'sigma-lower', name: 'οσ', color: 'green', days: ['2026-11-25']}
  ];
  check('Старые совпадающие по новому правилу названия загружаются без изменений', () =>
    equal(M.validateData(JSON.parse(JSON.stringify(legacySigmaHabits))), legacySigmaHabits));
  check('При старых совпадающих записях дубликат отклонён, а уникальная привычка сохраняется', () => {
    const habits = M.validateData(JSON.parse(JSON.stringify(legacySigmaHabits)));
    rejects(() => M.addHabit(habits, 'ος', 'orange', 'third'), duplicateError);
    const updated = M.addHabit(habits, 'Читать', 'orange', 'third');
    equal(M.validateData(JSON.parse(JSON.stringify(updated))), [
      ...legacySigmaHabits, {id: 'third', name: 'Читать', color: 'orange', days: []}
    ]);
  });
  check('Отметки и удаление старых совпадающих привычек работают по их идентификаторам', () => {
    const updated = M.toggleDay(legacySigmaHabits, 'sigma-upper', '2026-11-24', '2026-11-25');
    equal(updated[0], {...legacySigmaHabits[0], days: []});
    equal(updated[1], legacySigmaHabits[1]);
    equal(M.deleteHabit(updated, 'sigma-upper'), [legacySigmaHabits[1]]);
  });
  check('Unicode-название, которое удлиняется после нормализации, загружается вместе с остальным списком',() => {
    const name = `А${'\u0344'.repeat(59)}`;
    equal(Array.from(name).length,60);
    const saved = M.addHabit(marked,name,'orange','unicode');
    equal(saved[2].name,name.normalize('NFC'));
    equal(Array.from(saved[2].name).length,118);
    equal(M.validateData(JSON.parse(JSON.stringify(saved))),saved);
  });
  check('Повреждённое хранилище отклонено',() => rejects(() => M.validateData({habits:[]})));
  check('Повторяющиеся ID отклонены',() => rejects(() => M.validateData([one[0],one[0]])));
  check('Невозможные сохранённые даты отклонены',() => rejects(() => M.validateData([{...one[0],days:['2026-02-30']}])));
  const summary = `${results.length - failures}/${results.length} проверок пройдено`;
  globalThis.HabitTestResult = {passed:results.length-failures,failed:failures,results};
  if (typeof document !== 'undefined') document.getElementById('result').textContent = `${summary}\n\n${results.join('\n')}`;
})();

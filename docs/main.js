import { makeQR, makeCard, readQR, cardSite } from './card.js?v=club2';
import { server, apiKey } from './config.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const arrow = '<svg class="diagonal"><use href="#arrow"/></svg>';
const phone =
  '<a class="btn lime" href="tel:+79151962676">Позвонить Арсению <svg><use href="#phone"/></svg></a>';
const activities = [
  [
    'strength',
    'Силовые комплексы',
    'Тренируемся на свежем воздухе. Чередуем упражнения с собственным весом и работу с инвентарём. Арсений подберёт темп и число повторений.',
  ],
  [
    'trail',
    'Бег по лесу',
    'Бежим по лесным тропам в окрестностях Василёво. Длину маршрута и темп выбираем перед стартом.',
  ],
  [
    'exercise',
    'Растяжка',
    'Спокойная тренировка на подвижность. Разминаемся, мягко растягиваем мышцы и учимся сочетать движение с дыханием.',
  ],
  [
    'race',
    'Соревнования',
    'Встречаемся на стартах клуба и пробуем свои силы в команде. Дату ближайшего старта и условия участия уточните у Арсения.',
  ],
  [
    'massage',
    'Массаж',
    'Отдельный сеанс для отдыха после нагрузок. Позвоните Арсению, чтобы выбрать время и узнать стоимость. Массаж в абонемент не входит.',
  ],
  [
    'sauna',
    'Баня',
    'Семейной баней в Василёво занимается папа Арсения. Баню можно забронировать отдельно от тренировок. Время и стоимость уточните по телефону.',
  ],
];
const packs = [1, 4, 8];
const lessons = (n) => n + ' ' + (n === 1 ? 'занятие' : n === 4 ? 'занятия' : 'занятий');
const plural = (n) =>
  n +
  ' ' +
  (n % 100 >= 11 && n % 100 <= 14
    ? 'визитов'
    : n % 10 === 1
      ? 'визит'
      : n % 10 >= 2 && n % 10 <= 4
        ? 'визита'
        : 'визитов');
const photoVersions = { strength: 8, massage: 8, exercise: 4, trail: 8, race: 8 };
const activityImage = (src) => `assets/${src}.webp?v=family${photoVersions[src] ?? 3}`;
$('#cards').innerHTML = activities
  .map(
    ([src, title], i) => `
  <button class="activity" data-type="${i >= 4 ? 'rest' : 'sport'}" data-detail="${i}">
    <img src="${activityImage(src)}" alt="" loading="lazy">
    <span class="circle outline">${arrow}</span><strong>${title}</strong>
  </button>`,
  )
  .join('');
let slide = 0;
function move(delta) {
  const images = $$('.backdrop img');
  slide = (slide + delta + images.length) % images.length;
  images.forEach((img, i) => img.classList.toggle('active', i === slide));
  $('.counter span').textContent = '0' + (slide + 1);
  $('.counter').dataset.slide = slide;
}
$('.next').onclick = () => move(1);
$('.prev').onclick = () => move(-1);
let start;
$('.hero').addEventListener('touchstart', (e) => (start = e.touches[0]), { passive: true });
$('.hero').addEventListener(
  'touchend',
  (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    if (Math.abs(dx) > 65 && Math.abs(e.changedTouches[0].clientY - start.clientY) < 40)
      move(dx > 0 ? -1 : 1);
  },
  { passive: true },
);
function menu(open) {
  $('#links').classList.toggle('open', open);
  $('#burger').setAttribute('aria-expanded', open);
  $('#burger use').setAttribute('href', open ? '#close' : '#menu');
}
$('#burger').onclick = () => menu(!$('#links').classList.contains('open'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') menu(false);
});
for (const el of $$('[data-filter]'))
  el.onclick = () => {
    for (const button of $$('[data-filter]')) button.setAttribute('aria-pressed', el === button);
    for (const card of $$('.activity'))
      card.hidden = el.dataset.filter !== 'all' && el.dataset.filter !== card.dataset.type;
  };

const dialog = $('#modal');
const content = $('#content');
const heading = $('#modal-title');
const scroller = $('.sheet-scroll');
const viewport = window.visualViewport;
let resizeFrame;

// Safari can pan the visual viewport as well as shrink it when the keyboard opens.
function fitDialog() {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    if (!dialog.open) return;
    const height = viewport?.height ?? window.innerHeight;
    dialog.style.setProperty('--visible-height', height + 'px');
    dialog.style.setProperty('--visible-top', (viewport?.offsetTop ?? 0) + 'px');
    dialog.classList.toggle('compact', height < 400);
    const input = document.activeElement;
    if (!input?.matches('#content input, #content select')) return;
    const area = scroller.getBoundingClientRect();
    const field = input.getBoundingClientRect();
    const submit = input.form?.querySelector('button[type="submit"]');
    const end = submit?.getBoundingClientRect().bottom ?? field.bottom;
    // Keep both the field and the action visible, prioritising the field on tiny screens.
    const gap = Math.min(20, Math.max(0, (area.height - field.height) / 2));
    const bottom = end - field.top + gap * 2 <= area.height ? end : field.bottom;
    if (bottom > area.bottom - gap) scroller.scrollTop += bottom - area.bottom + gap;
    else if (field.top < area.top + gap) scroller.scrollTop += field.top - area.top - gap;
  });
}
window.addEventListener('resize', fitDialog);
viewport?.addEventListener('resize', fitDialog);
viewport?.addEventListener('scroll', fitDialog);
dialog.addEventListener('focusin', fitDialog);
dialog.addEventListener('input', () => {
  $('.error').textContent = '';
  fitDialog();
});
const button = (action, label, kind = 'dark') =>
  `<button class="btn ${kind}" data-action="${action}">${label}</button>`;
const back = (action = 'trainer', label = 'К списку карт') =>
  `<button type="button" class="circle back" data-action="${action}" aria-label="${label}"><svg><use href="#arrow" /></svg></button>`;
let version = 0,
  stream,
  timer,
  staff = '',
  current = null;
function stopCamera() {
  clearTimeout(timer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
function close() {
  $('.print-sheet')?.remove();
  stopCamera();
  version++;
  current = null;
  dialog.close();
  $('.sheet-head .back')?.remove();
  content.replaceChildren();
}
function show(title, html) {
  $('.print-sheet')?.remove();
  stopCamera();
  version++;
  $('.error').textContent = '';
  heading.textContent = title;
  $('.sheet-head .back')?.remove();
  content.innerHTML = html;
  const previous = content.querySelector('.back');
  if (previous) heading.before(previous);
  if (!dialog.open) dialog.showModal();
  heading.focus({ preventScroll: true });
  scroller.scrollTop = 0;
  fitDialog();
  return version;
}
$('.close').onclick = close;
dialog.oncancel = (e) => {
  e.preventDefault();
  close();
};
dialog.onclick = (e) => {
  if (e.target === dialog) close();
};
function showError(message) {
  $('.error').textContent = message;
  scroller.scrollTop = scroller.scrollHeight;
}
const errors = {
  INVALID_KEY: 'Неверный код тренера.',
  NOT_FOUND: 'Карта не найдена. Проверьте номер или обратитесь к Арсению.',
  BAD_CODE: 'Проверьте код абонемента ВСОЖ.',
  STALE: 'Баланс уже изменился. Обновите карту перед следующей операцией.',
  EMPTY: 'На карте нет визитов.',
  BAD_AMOUNT: 'Можно добавить от 1 до 100 визитов.',
  NOT_ACTIVE: 'Сначала активируйте карту.',
};
async function rpc(args, issue = false) {
  const write = issue || args.change_by !== undefined;
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        response = await fetch(issue ? server + '_issue' : server, {
          method: 'POST',
          headers: { apikey: apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      if (response.status < 500) break;
    } catch {
      if (issue) throw Error('Связь прервалась. Проверьте последние карты перед повторным выпуском.');
      if (attempt === 2 || write)
        throw Error('Связь с клубом прервалась. Проверьте подключение и обновите карту.');
    }
    if (write) break;
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  const result = await response.json();
  if (!response.ok) {
    const error = Error(errors[result.message] || 'Сервис временно недоступен. Обновите страницу.');
    error.code = result.message;
    throw error;
  }
  return result;
}
async function run(fn) {
  const v = version;
  const controls = $$('#content button:not(:disabled)');
  controls.forEach((b) => (b.disabled = true));
  $('.error').textContent = '';
  try {
    await fn(v);
  } catch (e) {
    if (v === version)
      showError(
        e.name === 'Error'
          ? e.message
          : 'Не удалось получить данные. Проверьте подключение и обновите карту.',
      );
  } finally {
    controls.forEach((b) => (b.disabled = false));
  }
}
const storageKey = 'vsoj.cards.v1';
const valid = (code) => /^VS[148]-[0-9A-F]{32}$/.test(code);
function saved() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '[]').filter(
      (x) => valid(x.code) && /^[A-F0-9]{10}$/.test(x.num),
    );
  } catch {
    return [];
  }
}
// Never display an old browser draft as an issued card, including when offline.
const verified = new Map();
function updateWallet() {
  $('header [data-action="wallet"]').hidden = !verified.size;
  $('#header-call').hidden = !!verified.size;
}
function remember(code, item) {
  verified.set(code, { code, num: item.num, plan: item.plan });
  updateWallet();
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify([{ code, num: item.num }, ...saved().filter((x) => x.code !== code)]),
    );
  } catch {
    /* The printed QR still works without storage. */
  }
}
function forget(code) {
  verified.delete(code);
  updateWallet();
  try {
    const kept = saved().filter((x) => x.code !== code);
    if (kept.length) localStorage.setItem(storageKey, JSON.stringify(kept));
    else localStorage.removeItem(storageKey);
  } catch {
    /* Storage may be disabled. */
  }
}
async function checkSavedCards() {
  if (!window.isSecureContext) return;
  for (const { code } of saved()) {
    if (verified.has(code)) continue;
    try {
      const item = await rpc({ code });
      verified.set(code, { code, num: item.num, plan: item.plan });
      updateWallet();
    } catch (e) {
      if (e.code === 'NOT_FOUND') forget(code);
    }
  }
}
const date = (s) =>
  new Date(s).toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const number = (num) => '№ ' + num.slice(0, 5) + ' ' + num.slice(5);
function secureConnection() {
  if (window.isSecureContext) return true;
  show(
    'Защищённое соединение',
    '<p>Для работы с абонементами откройте сайт через HTTPS.</p><a class="btn lime" href="https://alekkan.github.io/vsoj-club/">Перейти на HTTPS</a>',
  );
  return false;
}
function wallet(list = false) {
  if (!secureConnection()) return;
  const cards = [...verified.values()];
  if (!cards.length) return show('Абонементы', phone);
  if (!list && cards.length === 1) return readCard(cards[0].code);
  show(
    'Мои абонементы',
    cards
      .map(
        ({ num }) =>
          '<button class="row" data-card="' +
          num +
          '"><span>' +
          number(num) +
          '</span>' +
          arrow +
          '</button>',
      )
      .join('') + phone,
  );
}
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.onload = resolve;
    el.onerror = () => reject(Error('Не удалось загрузить модуль QR. Обновите страницу.'));
    el.src = src;
    document.head.append(el);
  });
}
function ticket(num) {
  return `<section class="ticket" aria-label="Клубная карта">
    <button class="pass-face" aria-label="Увеличить QR-код" aria-expanded="false"></button>
    <div class="card-tools"><button class="zoom-code">Увеличить QR</button>
    <a class="download-card" download="VSOJ-${num}.png" hidden>Скачать карту</a></div>
  </section>`;
}
async function draw(code, num) {
  if (!window.qrcode) await loadScript('vendor/qrcode.js');
  const box = $('.ticket');
  if (!box || current?.code !== code) return;
  const tile = makeQR(code);
  const face = box.querySelector('.pass-face');
  const zoom = box.querySelector('.zoom-code');
  const download = box.querySelector('.download-card');
  face.replaceChildren(tile);
  zoom.hidden = true;
  face.disabled = true;
  try {
    const card = await makeCard(tile, num);
    if (!box.isConnected) return;
    face.replaceChildren(card);
    face.disabled = false;
    zoom.hidden = false;
    let expanded = false;
    face.onclick = zoom.onclick = () => {
      expanded = !expanded;
      face.replaceChildren(expanded ? tile : card);
      face.setAttribute('aria-expanded', expanded);
      zoom.textContent = expanded ? 'Показать карту' : 'Увеличить QR';
      face.setAttribute('aria-label', expanded ? 'Показать карту' : 'Увеличить QR-код');
    };
    download.href = card.toDataURL('image/png');
    download.hidden = false;
  } catch {
    if (box.isConnected) $('.error').textContent = 'Оформление не загрузилось. Покажите QR-код тренеру.';
  }
}
function history(item) {
  return item.history.length
    ? '<h3>История операций</h3>' +
        item.history
          .map(
            (e) => `
    <div class="row"><span>${e.revision === 1 ? 'Активация' : e.amount > 0 ? 'Пополнение' : 'Посещение'}<small>${date(e.date)} мск</small></span><b>${e.amount > 0 ? '+' : ''}${e.amount}</b></div>`,
          )
          .join('')
    : '';
}
async function readCard(code, trainer = false) {
  const v = show(
    'Абонемент',
    '<p>Проверяем баланс…</p>' + button(trainer ? 'retryStaff' : 'retry', 'Обновить', 'secondary'),
  );
  current = { code };
  await run(async () => {
    let item;
    try {
      item = await rpc(trainer ? { code, staff_key: staff } : { code });
    } catch (e) {
      if (v !== version) return;
      if (e.code === 'NOT_FOUND') {
        forget(code);
        show(
          'Карта не найдена',
          trainer
            ? '<p>Эта карта не выдавалась клубом. Проверьте номер или выпустите новую карту.</p>' +
                button('printOptions', 'Выпустить карту', 'lime') +
                back()
            : '<p>Проверьте QR-код на карте, которую выдал тренер.</p>' + phone,
        );
        return;
      }
      show(
        'Баланс недоступен',
        button(trainer ? 'retryStaff' : 'retry', 'Повторить', 'lime') + (trainer ? back() : phone),
      );
      showError(e.message);
      return;
    }
    if (v !== version) return;
    if (trainer) return manage(code, item);
    remember(code, item);
    if (code === visitCode) displayBalance(item);
    current = { code, item };
    show(
      'Мой абонемент',
      `
      ${ticket(item.num)}
      <div class="pass-summary"><span><small>Номер карты</small><b>${number(item.num)}</b></span>
      <span class="balance">${item.revision ? plural(item.balance) : 'Ждёт активации'}</span></div>
      <p>${!item.revision ? 'Абонемент на ' + lessons(item.plan) + '. Покажите код Арсению после оплаты на месте.' : item.balance ? 'Покажите QR-код тренеру перед занятием.' : 'Для пополнения обратитесь к Арсению.'}</p>
      ${button('retry', 'Обновить баланс', 'lime')}
      ${history(item)}${verified.size > 1 ? button('list', 'Все абонементы', 'text') : ''}`,
    );
    await draw(code, item.num);
  });
}
function login() {
  if (!secureConnection()) return;
  show(
    'Вход для тренера',
    `<form id="login">
      <label for="trainer-key">Код тренера</label>
      <div class="field-actions">
        <div class="secret">
          <input id="trainer-key" type="password" inputmode="numeric" enterkeyhint="go" required
            autocomplete="current-password" name="key" placeholder="Введите код">
          <button type="button" class="reveal" aria-label="Показать код" aria-pressed="false">
            <svg><use href="#eye"/></svg>
          </button>
        </div>
        <button type="submit" class="btn lime">Войти ${arrow}</button>
      </div>
    </form>`,
  );
  const reveal = $('.reveal');
  const input = $('#trainer-key');
  reveal.onpointerdown = (e) => e.preventDefault();
  reveal.onclick = () => {
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    reveal.setAttribute('aria-pressed', visible);
    reveal.setAttribute('aria-label', visible ? 'Скрыть код' : 'Показать код');
  };
}
async function dashboard(key = staff) {
  if (!key) return login();
  if (!dialog.open)
    show('Кабинет тренера', button('trainer', 'Обновить', 'lime') + button('logout', 'Выйти', 'text'));
  await run(async (v) => {
    const { recent } = await rpc({ staff_key: key });
    if (v !== version) return;
    staff = key;
    show(
      'Кабинет тренера',
      button('scan', '<svg><use href="#scan"/></svg>Сканировать QR-код', 'lime scan-start') +
        '<div class="trainer-tools">' +
        button('manual', 'Ввести код', 'secondary') +
        button('printOptions', 'Выпуск карт', 'secondary') +
        '</div>' +
        (lastIssue ? button('reopen', 'Открыть последний выпуск', 'text') : '') +
        '<h3>Последние карты</h3>' +
        (recent.length
          ? recent
              .map(
                (c) => `
      <button class="row" data-num="${c.num}"><span>${number(c.num)}<small>${date(c.updated)} мск${c.amount === null ? '' : ' · ' + (c.amount > 0 ? '+' : '') + c.amount}</small></span><b class="visits">${c.amount === null ? 'Новая' : plural(c.balance)}</b></button>`,
              )
              .join('')
          : '<p>Здесь появятся выданные карты.</p>') +
        button('logout', 'Выйти', 'text'),
    );
  });
}
let lastIssue = null;
function printOptions() {
  if (!staff) return login();
  show(
    'Выпуск карт',
    `<form id="batch">
    <label>Сколько карт выпустить<select name="quantity"><option value="1">Одна карта</option><option value="4">Четыре карты на А4</option></select></label>
    <label>Занятий на каждой карте<select name="pack">${packs.map((n) => `<option value="${n}" ${n === 4 ? 'selected' : ''}>${lessons(n)}</option>`).join('')}</select></label>
    <p class="muted">У каждой карты будет свой QR-код. Визиты начислятся при активации после оплаты.</p>
    <button type="submit" class="btn lime">Выпустить карту</button></form>${back()}`,
  );
  const form = $('#batch');
  form.elements.quantity.onchange = () => {
    form.querySelector('button').textContent =
      form.elements.quantity.value === '1' ? 'Выпустить карту' : 'Выпустить 4 карты';
  };
}
async function makeBatch(pack, quantity) {
  if (!staff || !packs.includes(pack) || ![1, 4].includes(quantity)) return;
  const v = show('Выпуск карт', '<p>Готовим QR-коды…</p>' + back());
  const key = staff;
  await run(async () => {
    if (!window.qrcode) await loadScript('vendor/qrcode.js');
    if (v !== version) return;
    const cards = await rpc({ staff_key: key, pack, quantity }, true);
    if (staff !== key) return;
    lastIssue = { cards, pack };
    if (v === version) await reopen();
  });
}
async function reopen() {
  if (!staff || !lastIssue) return;
  const { cards, pack } = lastIssue;
  if (cards.length === 1) {
    const { num, code } = cards[0];
    current = { code };
    show(
      'Карта выпущена',
      ticket(num) +
        `<p>${number(num)} · ${lessons(pack)}</p>
      <p class="muted">Скачайте карту и передайте клиенту. После оплаты откройте карту для активации.</p>
      ${button('retryStaff', 'Открыть карту', 'lime')}${back()}`,
    );
    await run(() => draw(code, num));
    return;
  }
  const v = show('Печать карт', '<p>Готовим лист…</p>' + back());
  await run(async () => {
    const entries = await Promise.all(
      cards.map(async ({ code, num }) => ({ num, canvas: await makeCard(makeQR(code), num) })),
    );
    if (v !== version) return;
    show(
      'Печать карт',
      `<p>4 карты · ${lessons(pack)} на каждой</p><div class="mini-sheet"></div>
      <p class="muted">А4, альбомная ориентация, масштаб 100%. Разрежьте лист по пунктиру. Печатайте один экземпляр, чтобы не выдать две копии одной карты.</p>
      ${button('printSheet', 'Печать / Сохранить PDF', 'lime')}${back()}`,
    );
    const sheet = document.createElement('div');
    sheet.className = 'print-sheet';
    sheet.hidden = true;
    for (const entry of entries) {
      sheet.append(entry.canvas);
      const thumb = document.createElement('canvas');
      thumb.width = 856;
      thumb.height = 580;
      thumb.getContext('2d').drawImage(entry.canvas, 0, 0, 856, 580);
      thumb.setAttribute('aria-label', number(entry.num));
      $('.mini-sheet').append(thumb);
    }
    document.body.append(sheet);
  });
}
function manage(code, item, notice = '') {
  current = { code, item };
  show(
    'Карта клиента',
    `${notice ? '<p class="notice" role="status">' + notice + '</p>' : ''}
    <div class="card-summary"><span>${number(item.num)} · ${lessons(item.plan)}</span>
      <strong class="balance">${item.revision ? plural(item.balance) : 'Ждёт активации'}</strong>
    </div>
    ${
      item.revision
        ? `${item.balance ? button('debit', 'Списать 1 визит', 'lime') : ''}
      <form id="credit">
        <label for="visit-count">Сколько визитов добавить</label>
        <div class="field-actions">
          <div class="stepper">
            <button type="button" data-step="-1" aria-label="Уменьшить количество">−</button>
            <input id="visit-count" name="count" type="number" inputmode="numeric" enterkeyhint="done" required min="1" max="100" step="1" value="${item.plan}">
            <button type="button" data-step="1" aria-label="Увеличить количество">+</button>
          </div>
          <button type="submit" class="btn dark">Добавить</button>
        </div>
      </form>`
        : '<p>Новая карта. Активируйте её после получения оплаты.</p>' +
          button('activate', 'Активировать · ' + lessons(item.plan), 'lime')
    }
    ${button('scan', 'Сканировать другую карту', 'secondary')}${history(item)}${back()}`,
  );
  const count = $('#visit-count');
  if (!count) return;
  const steps = $$('#credit [data-step]');
  function updateSteps() {
    steps[0].disabled = count.valueAsNumber <= 1;
    steps[1].disabled = count.valueAsNumber >= 100;
  }
  for (const step of steps) {
    step.onclick = () => {
      count.value = Math.max(
        1,
        Math.min(100, Math.trunc(count.valueAsNumber || 0) + Number(step.dataset.step)),
      );
      updateSteps();
    };
  }
  count.oninput = updateSteps;
  count.onfocus = () => count.select();
  updateSteps();
}
function confirmChange(amount) {
  current.amount = amount;
  const { item } = current;
  show(
    'Подтверждение',
    `<p>${number(item.num)}</p>
    <p>${!item.revision ? 'Оплата получена? Активировать карту на ' + lessons(amount) : amount > 0 ? 'Добавить ' + plural(amount) : 'Списать один визит'}?</p>
    <div class="change-summary"><span>Остаток</span><strong>${item.balance} <svg><use href="#arrow"/></svg> ${plural(item.balance + amount)}</strong></div>
    ${button('commit', item.revision ? 'Подтвердить' : 'Оплата получена', 'lime')}${button('retryStaff', 'Вернуться к карте', 'secondary')}`,
  );
}
async function commit() {
  const { code, item, amount } = current;
  await run(async (v) => {
    const updated = await rpc({ code, staff_key: staff, change_by: amount, expected: item.revision });
    if (v === version)
      manage(
        code,
        updated,
        !item.revision ? 'Карта активирована' : amount > 0 ? 'Визиты добавлены' : 'Визит списан',
      );
  });
}
function manual() {
  show(
    'Найти карту',
    `<form id="lookup">
    <label for="card-code">Номер карты или полный код</label>
    <div class="field-actions">
      <input id="card-code" enterkeyhint="go" required autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Номер с карты">
      <button type="submit" class="btn lime">Открыть</button>
    </div>
    <p class="muted">Введите 10 знаков номера под QR-кодом.</p>
    </form>${back()}`,
  );
}
async function scan() {
  const v = show(
    'Сканер',
    `<div class="viewfinder"><video playsinline muted></video></div><p class="muted">Наведите камеру на QR-код клиента. Списание нужно будет подтвердить.</p>
    ${button('manual', 'Ввести код вручную', 'secondary')}${back()}`,
  );
  const video = $('video');
  try {
    if (!window.jsQR) await loadScript('vendor/jsQR.js');
    if (v !== version) return;
    const source = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
      audio: false,
    });
    if (v !== version) {
      source.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = source;
    video.srcObject = source;
    await video.play();
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    function frame() {
      if (v !== version) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const scale = Math.min(1, 850 / Math.max(video.videoWidth, video.videoHeight));
        const w = (canvas.width = Math.round(video.videoWidth * scale)),
          h = (canvas.height = Math.round(video.videoHeight * scale));
        ctx.drawImage(video, 0, 0, w, h);
        const result = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {
          inversionAttempts: 'dontInvert',
        });
        const code = result ? readQR(result.data) : null;
        if (code && valid(code)) return readCard(code, true);
        if (result) $('.error').textContent = 'Этот QR-код не относится к ВСОЖ.';
      }
      timer = setTimeout(frame, 150);
    }
    frame();
  } catch {
    if (v === version) {
      stopCamera();
      video.parentElement.hidden = true;
      $('.viewfinder + p').textContent = 'Разрешите доступ к камере в браузере или введите код вручную.';
    }
  }
}
const actions = {
  printOptions,
  reopen,
  printSheet: () => window.print(),
  wallet: () => wallet(),
  list: () => wallet(true),
  retry: () => readCard(current.code),
  trainer: () => dashboard(),
  manual,
  scan,
  logout: () => {
    staff = '';
    lastIssue = null;
    close();
  },
  retryStaff: () => readCard(current.code, true),
  debit: () => confirmChange(-1),
  activate: () => confirmChange(current.item.plan),
  commit,
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('#burger')) menu(false);
  const el = e.target.closest('button');
  if (!el) return;
  const { detail, action, num, card } = el.dataset;
  if (detail !== undefined) {
    const [src, title, desc] = activities[detail];
    show(title, `<img alt="" src="${activityImage(src)}"><p>${desc}</p>${phone}`);
  }
  if (action) actions[action]();
  if (num) readCard(num, true);
  if (card) {
    const savedCard = [...verified.values()].find((c) => c.num === card);
    if (savedCard) readCard(savedCard.code);
  }
});
dialog.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'batch')
    return makeBatch(Number(form.elements.pack.value), Number(form.elements.quantity.value));
  const field = form.querySelector('input');
  const input = field.value.trim();
  field.blur();
  if (form.id === 'login') return dashboard(input);
  if (form.id === 'credit') return confirmChange(+input);
  const code = readQR(input) || input.replace(/^№\s*/, '').replace(/\s/g, '').toUpperCase();
  if (!valid(code) && !(form.id === 'lookup' && /^[A-F0-9]{10}$/.test(code))) {
    showError(errors.BAD_CODE);
    return;
  }
  readCard(code, form.id === 'lookup');
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#trainer') dashboard();
});
if (location.hash === '#trainer') login();

// A normal phone camera lands here. The trainer's in-page scanner parses the
// same link locally and never navigates to it or saves a client's pass.
const panel = $('#visit-panel');
const title = $('.visit-title');
const statusText = $('.visit-status');
const refresh = $('#visit-refresh');
const details = $('#visit-history');
let visitCode = null,
  requestId = 0;
function displayBalance(item) {
  title.textContent = 'Абонемент ' + number(item.num);
  statusText.textContent = item.revision ? 'Остаток · ' + plural(item.balance) : 'Ждёт активации';
  details.hidden = false;
}
async function loadBalance() {
  const id = ++requestId;
  if (!visitCode) return;
  refresh.disabled = true;
  try {
    const item = await rpc({ code: visitCode });
    if (id === requestId) displayBalance(item);
  } catch (e) {
    if (id !== requestId) return;
    if (e.code === 'NOT_FOUND') {
      forget(visitCode);
      visitCode = null;
      details.hidden = refresh.hidden = true;
      statusText.textContent = 'Карта не найдена';
    } else statusText.textContent = 'Не удалось обновить баланс';
  } finally {
    if (id === requestId) refresh.disabled = false;
  }
}
function openFromQR() {
  if (!location.hash.startsWith('#card=')) return;
  const code = readQR(location.hash.slice(6));
  if (!window.isSecureContext) {
    if (code) location.replace(cardSite + '#card=' + code);
    return;
  }
  window.history.replaceState(null, '', location.pathname);
  if (dialog.open) close();
  window.scrollTo({ top: 0, behavior: 'instant' });
  ++requestId;
  visitCode = null;
  panel.hidden = false;
  details.hidden = refresh.hidden = true;
  title.textContent = 'Карта ВСОЖ';
  if (!code) {
    statusText.textContent = 'Проверьте QR-код карты';
    return;
  }
  visitCode = code;
  statusText.textContent = 'Проверяем баланс…';
  refresh.hidden = false;
  loadBalance();
}
refresh.onclick = loadBalance;
details.onclick = () => {
  if (visitCode) readCard(visitCode);
};
$('#visit-hide').onclick = () => {
  requestId++;
  visitCode = null;
  panel.hidden = true;
  title.textContent = statusText.textContent = '';
};
document.addEventListener('visibilitychange', () => {
  if (visitCode && !document.hidden) loadBalance();
});
setInterval(() => {
  if (visitCode && !document.hidden && !refresh.disabled && panel.getBoundingClientRect().bottom > 0)
    loadBalance();
}, 30000);
window.addEventListener('hashchange', openFromQR);
openFromQR();
checkSavedCards();

// Sau Zhurek — логика теста риска (сердце · апноэ · диабет).
// Чистый ванильный JS. Данные и шкалы — в data/questions.js.

// === НАСТРОЙКИ КЛИНИКИ (заменить на реальные) ===========================
const CLINIC = {
  whatsapp: '77020623138',        // номер WhatsApp клиники
  instagram: 'zdorovoe.serdce.med',
  name: 'Sau Zhurek · Здоровое сердце',
};
// ========================================================================

const state = { step: 0, answers: {} };
const root = document.getElementById('app');

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html != null) node.innerHTML = html;
  return node;
}

const totalSteps = () => QUESTIONS.length;

function tierFor(scale, points) {
  return scale.tiers.find((t) => points <= t.max);
}

// Баллы «сердце/сосуды» по возрасту зависят от пола:
// у мужчин риск растёт с 45 лет, у женщин — со сдвигом ~5 лет (с 50).
function cvAgePoints(isMale, band) {
  const MEN   = { u45: 0, b45: 1, b50: 2, b55: 3, b65: 4 };
  const WOMEN = { u45: 0, b45: 0, b50: 1, b55: 2, b65: 3 };
  return (isMale ? MEN : WOMEN)[band] || 0;
}

// --- Подсчёт результата --------------------------------------------------
function computeResult() {
  const sum = { cv: 0, sb: 0, fr: 0 };
  let heartAge = 38, chronoAge = 38;
  const reasons = [];
  const avatarScore = {};

  QUESTIONS.forEach((q) => {
    const opt = state.answers[q.id];
    if (!opt) return;
    const add = opt.add || {};
    sum.cv += add.cv || 0;
    sum.sb += add.sb || 0;
    sum.fr += add.fr || 0;
    if (opt.base) { chronoAge = opt.age; heartAge = opt.age; }
    else if (opt.age) heartAge += opt.age;
    if (opt.reason) reasons.push(opt.reason);
    if (opt.tag) avatarScore[opt.tag] = (avatarScore[opt.tag] || 0) + 1;
  });

  // Возрастной вклад в «сердце/сосуды» — с учётом пола.
  const sexOpt = state.answers['sex'];
  const ageOpt = state.answers['age'];
  const isMale = !!(sexOpt && sexOpt.key === 'male');
  if (ageOpt && ageOpt.band) {
    const cvAge = cvAgePoints(isMale, ageOpt.band);
    sum.cv += cvAge;
    heartAge += cvAge;
    if (cvAge >= 3) reasons.push('Возраст — значимый фактор для сердца');
  }

  const scales = ['cv', 'sb', 'fr'].map((k) => {
    const scale = SCALES[k];
    const tier = tierFor(scale, sum[k]);
    return { key: k, scale, points: sum[k], tier };
  });

  // Главная шкала = с наибольшим уровнем риска; при равенстве приоритет: сердце → апноэ → диабет.
  const order = { cv: 0, sb: 1, fr: 2 };
  const primary = scales.slice().sort((a, b) =>
    (b.tier.level - a.tier.level) || (order[a.key] - order[b.key]))[0];

  // Аватар для тона рекомендации.
  const priority = ['apnea', 'diab', 'male', 'woman'];
  let avatar = null, best = 0;
  priority.forEach((key) => {
    const s = avatarScore[key] || 0;
    if (s > best) { best = s; avatar = key; }
  });
  if (!avatar) avatar = primary.key === 'fr' ? 'diab' : (primary.key === 'sb' ? 'apnea' : 'male');

  const advice = AVATAR_ADVICE[avatar];
  const pkg = PACKAGES[advice.pkg];
  const maxLevel = Math.max(...scales.map((s) => s.tier.level));

  return { scales, primary, heartAge, chronoAge, gap: heartAge - chronoAge, reasons, advice, pkg, maxLevel };
}

// --- Интро ---------------------------------------------------------------
function renderIntro() {
  root.innerHTML = '';
  const card = el('section', 'card intro');
  card.appendChild(el('div', 'pulse', '<span></span>'));
  card.appendChild(el('h1', null, 'Проверьте сердце, сон и обмен веществ за&nbsp;3&nbsp;минуты'));
  card.appendChild(el('p', 'lead',
    'Короткий тест по валидированным врачебным шкалам (SCORE2, STOP-BANG, FINDRISC). ' +
    'Покажет «возраст» вашего сердца и три риска сразу: инфаркт/инсульт, апноэ сна и диабет. ' +
    'Без анализов, анонимно.'));
  const start = el('button', 'btn btn-primary', 'Пройти тест →');
  start.onclick = () => { state.step = 1; renderQuestion(); };
  card.appendChild(start);
  card.appendChild(el('p', 'disclaimer',
    'Это скрининг по упрощённым шкалам, а не диагноз. Точную оценку даёт врач-кардиолог.'));
  root.appendChild(card);
}

// --- Вопрос --------------------------------------------------------------
function renderQuestion() {
  const q = QUESTIONS[state.step - 1];
  root.innerHTML = '';
  const card = el('section', 'card');

  const prog = el('div', 'progress');
  const fill = el('div', 'progress-fill');
  fill.style.width = `${(state.step / totalSteps()) * 100}%`;
  prog.appendChild(fill);
  card.appendChild(prog);
  card.appendChild(el('div', 'step-label', `Вопрос ${state.step} из ${totalSteps()}`));

  card.appendChild(el('h2', 'question', q.text));
  if (q.note) card.appendChild(el('p', 'note', q.note));

  const list = el('div', 'options');
  q.options.forEach((opt) => {
    const btn = el('button', 'option');
    btn.textContent = opt.label;
    if (state.answers[q.id] === opt) btn.classList.add('selected');
    btn.onclick = () => {
      state.answers[q.id] = opt;
      if (state.step < totalSteps()) { state.step += 1; renderQuestion(); }
      else renderResult();
    };
    list.appendChild(btn);
  });
  card.appendChild(list);

  if (state.step > 1) {
    const back = el('button', 'btn-back', '← Назад');
    back.onclick = () => { state.step -= 1; renderQuestion(); };
    card.appendChild(back);
  }
  root.appendChild(card);
}

// --- Результат -----------------------------------------------------------
function renderResult() {
  const r = computeResult();
  root.innerHTML = '';
  const card = el('section', 'card result');

  // Возраст сердца — крючок
  const ageBlock = el('div', 'heart-age');
  ageBlock.style.setProperty('--tier', r.primary.tier.color);
  ageBlock.appendChild(el('div', 'heart-age-label', 'Возраст вашего сердца'));
  ageBlock.appendChild(el('div', 'heart-age-num', `${r.heartAge}`));
  ageBlock.appendChild(el('div', 'heart-age-gap', r.gap > 0
    ? `Это на ${r.gap} ${plural(r.gap, 'год', 'года', 'лет')} больше вашего возраста`
    : 'Сердце моложе или соответствует возрасту — это хорошо'));
  card.appendChild(ageBlock);

  // Три шкалы риска
  const meters = el('div', 'meters');
  meters.appendChild(el('h3', 'meters-title', 'Ваши три риска'));
  r.scales.forEach((s) => meters.appendChild(buildMeter(s)));
  card.appendChild(meters);

  // Заголовок по главному риску
  card.appendChild(el('h2', 'result-headline',
    r.maxLevel === 0
      ? 'Сейчас всё под контролем — закрепим результат'
      : `Главное внимание — ${r.primary.scale.title.toLowerCase()}`));
  card.appendChild(el('p', 'result-text', r.primary.tier.note));

  if (r.reasons.length) {
    const box = el('div', 'reasons');
    box.appendChild(el('h3', null, 'Что сейчас повышает ваш риск'));
    const ul = el('ul');
    r.reasons.forEach((rs) => ul.appendChild(el('li', null, rs)));
    box.appendChild(ul);
    card.appendChild(box);
  }

  const adv = el('div', 'advice');
  adv.appendChild(el('h3', null, r.advice.title));
  const ul = el('ul');
  r.advice.items.forEach((it) => ul.appendChild(el('li', null, it)));
  adv.appendChild(ul);
  card.appendChild(adv);

  const pkg = el('div', 'package');
  pkg.appendChild(el('div', 'package-tag', 'Рекомендуем пройти'));
  pkg.appendChild(el('div', 'package-name', r.pkg.name));
  pkg.appendChild(el('div', 'package-price', r.pkg.price));
  pkg.appendChild(el('p', 'package-desc', r.pkg.desc));
  card.appendChild(pkg);

  card.appendChild(buildLeadForm(r));

  card.appendChild(el('p', 'disclaimer',
    'Тест основан на упрощённых версиях шкал SCORE2, STOP-BANG и FINDRISC и носит ознакомительный характер. ' +
    'Это не диагноз — точную оценку даёт врач по результатам обследования.'));

  const again = el('button', 'btn-back', '↺ Пройти заново');
  again.onclick = () => { state.step = 0; state.answers = {}; renderIntro(); };
  card.appendChild(again);

  root.appendChild(card);
}

// --- Шкала риска (полоска) -----------------------------------------------
function buildMeter(s) {
  const wrap = el('div', 'meter');
  const head = el('div', 'meter-head');
  head.appendChild(el('span', 'meter-name', s.scale.title));
  const badge = el('span', 'meter-badge', s.tier.label);
  badge.style.background = s.tier.color;
  head.appendChild(badge);
  wrap.appendChild(head);

  const steps = s.scale.tiers.length;
  const bar = el('div', 'meter-bar');
  const fill = el('div', 'meter-fill');
  fill.style.width = `${((s.tier.level + 1) / steps) * 100}%`;
  fill.style.background = s.tier.color;
  bar.appendChild(fill);
  wrap.appendChild(bar);

  wrap.appendChild(el('div', 'meter-sub', s.scale.subtitle));
  wrap.appendChild(el('div', 'meter-note', s.tier.note));
  return wrap;
}

// --- Форма заявки → WhatsApp ---------------------------------------------
function buildLeadForm(r) {
  const form = el('form', 'lead-form');
  form.appendChild(el('h3', null, 'Получите разбор результата от кардиолога'));
  form.appendChild(el('p', 'lead-sub',
    'Оставьте имя и телефон — администратор Sau Zhurek свяжется, ответит на вопросы и подберёт удобное время.'));

  const name = el('input', 'field');
  name.type = 'text'; name.placeholder = 'Ваше имя'; name.required = true;
  const phone = el('input', 'field');
  phone.type = 'tel'; phone.placeholder = 'Телефон (WhatsApp)'; phone.required = true;
  form.appendChild(name); form.appendChild(phone);

  const submit = el('button', 'btn btn-primary btn-wa', 'Записаться через WhatsApp');
  form.appendChild(submit);

  form.onsubmit = (e) => {
    e.preventDefault();
    if (!name.value.trim() || !phone.value.trim()) return;
    saveLead(name.value, phone.value, r);
    const risks = r.scales.map((s) => `${s.scale.title}: ${s.tier.label}`).join(', ');
    const msg =
      `Здравствуйте! Прошёл(ла) тест риска на сайте.%0A` +
      `Имя: ${encodeURIComponent(name.value)}%0A` +
      `Телефон: ${encodeURIComponent(phone.value)}%0A` +
      `Возраст сердца: ${r.heartAge}%0A` +
      `Риски — ${encodeURIComponent(risks)}%0A` +
      `Хочу разбор и запись на «${encodeURIComponent(r.pkg.name)}».`;
    window.open(`https://wa.me/${CLINIC.whatsapp}?text=${msg}`, '_blank');
    form.innerHTML =
      '<div class="thanks">✓ Спасибо! Открыли чат WhatsApp — отправьте сообщение, ' +
      'и администратор свяжется с вами. Если чат не открылся, напишите нам в Instagram @' +
      CLINIC.instagram + '.</div>';
  };
  return form;
}

function saveLead(name, phone, r) {
  try {
    const leads = JSON.parse(localStorage.getItem('sz_leads') || '[]');
    leads.push({
      name, phone, heartAge: r.heartAge,
      cv: r.scales[0].tier.label, sb: r.scales[1].tier.label, fr: r.scales[2].tier.label,
      pkg: r.pkg.name, at: new Date().toISOString(),
    });
    localStorage.setItem('sz_leads', JSON.stringify(leads));
  } catch (_) { /* приватный режим */ }
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

renderIntro();

'use strict';
const APP_NAME = 'ЕдаЛечит';
const PROXY = 'https://pitanie-ai.vercel.app/api/chat';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
};
const FOODS = window.FOODS, DISHES = window.DISHES, CONDS = window.CONDITIONS, SRC = window.SOURCES, CITIES = window.CITIES;
const food = Object.fromEntries(FOODS.map(f => [f.id, f]));
const cond = Object.fromEntries(CONDS.map(c => [c.id, c]));
const dish = Object.fromEntries(DISHES.map(d => [d.id, d]));
const rub = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';
const r0 = n => Math.round(n);
const ACT = [[1.2, 'Почти не двигаюсь (сидячая работа)'], [1.375, 'Лёгкая (прогулки, 1-3 тренировки в неделю)'], [1.55, 'Средняя (3-5 тренировок в неделю)'], [1.725, 'Высокая (тяжёлый труд или спорт каждый день)']];
const PER = {day: ['день', 1], week: ['неделю', 7], month: ['месяц', 30]};
const TYPE = {b: 'Завтрак', s: 'Перекус', soup: 'Суп', m: 'Основное блюдо'};
const COOK = {boil: ['Варка', 25], steam: ['На пару', 20], bake: ['Запекание', 40], stew: ['Тушение', 45], none: ['Без варки', 10], raw: ['Без варки', 10]};

const DEF_PROFILE = {sex: '', age: '', height: '', weight: '', act: 1.375, goal: 'auto', conds: [], allergies: [], city: 'Москва', budget: '', per: 'day', people: 1, story: '', want: ''};
const profile = () => Object.assign({}, DEF_PROFILE, store.get('profile', {}));
const saveProfile = p => store.set('profile', p);
const filled = p => p.sex && +p.age && +p.height && +p.weight;
const cityK = name => (CITIES.find(c => c[0] === name) || ['', 1])[1];

function md(text) {
  const lines = esc(text).split('\n');
  let html = '', list = null;
  const inline = s => s
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const l of lines) {
    const t = l.trim(); let m;
    if (!t) { close(); continue; }
    if ((m = t.match(/^(#{1,4})\s+(.*)/))) { close(); const n = Math.min(m[1].length + 1, 4); html += `<h${n}>${inline(m[2])}</h${n}>`; continue; }
    if ((m = t.match(/^\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = t.match(/^[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; continue; }
    if (/^\|?\s*:?-{3,}/.test(t)) continue;
    if (t.startsWith('|')) { close(); html += '<p>' + inline(t.replace(/^\||\|$/g, '').split('|').map(x => x.trim()).join(' - ')) + '</p>'; continue; }
    close(); html += `<p>${inline(t)}</p>`;
  }
  close();
  return html;
}
const srcLink = k => SRC[k] ? `<a href="${esc(SRC[k].u)}" target="_blank" rel="noopener">${esc(SRC[k].t)}</a>` : '';

// ---------- Расчёты ----------
function calc(p) {
  const w = +p.weight, h = +p.height, a = +p.age, cs = p.conds.map(id => cond[id]).filter(Boolean);
  const bmi = w / (h / 100) ** 2;
  const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'm' ? 5 : -161);
  const tdee = bmr * (+p.act || 1.375);
  const refW = bmi > 30 ? 25 * (h / 100) ** 2 : bmi < 18.5 ? w : w;
  const preg = cs.some(c => c.preg), lact = cs.some(c => c.lact);
  let goal = p.goal;
  if (goal === 'auto') goal = preg || lact ? 'keep' : (bmi < 18.5 || cs.some(c => c.gain)) ? 'gain' : (bmi >= 25 && !cs.some(c => c.kcalKg) && (cs.some(c => c.loss) || bmi >= 27 || cs.length === 0 || cs.every(c => c.id === 'healthy' || c.id === 'immunity'))) ? 'lose' : 'keep';
  if (preg || lact) goal = goal === 'lose' ? 'keep' : goal;
  let kcal = tdee + (preg ? 340 : 0) + (lact ? 500 : 0);
  const warns = [];
  if (goal === 'lose') kcal -= bmi >= 30 ? 600 : 500;
  if (goal === 'gain') kcal += 300;
  const kMin = Math.max(0, ...cs.map(c => (c.kcalKg || 0) * refW));
  if (kcal < kMin) kcal = kMin;
  const floor = p.sex === 'm' ? 1500 : 1200;
  if (kcal < floor) kcal = floor;
  if (a < 18) warns.push('Расчёт сделан для взрослых. Детям и подросткам питание подбирает педиатр.');
  if (preg) warns.push('При беременности калорийность не снижаем. Расчёт - для II триместра.');
  const pr = cs.filter(c => c.prot);
  let lo = pr.length ? Math.max(...pr.map(c => c.prot[0])) : 0.8, hi = pr.length ? Math.min(...pr.map(c => c.prot[1])) : 1.0;
  if (a >= 65 && !pr.length) { lo = 1.0; hi = 1.2; }
  if (lo > hi) {
    warns.push('Ваши болезни требуют разного количества белка (' + pr.map(c => c.n + ': ' + c.prot.join('-') + ' г/кг').join('; ') + '). Взято безопасное для почек значение - уточните у врача.');
    lo = hi;
  }
  const protK = (lo + hi) / 2, prot = protK * refW, protCap = hi <= 0.8 ? hi * refW : 0;
  const fat = kcal * 0.3 / 9, carb = Math.max(0, (kcal - prot * 4 - fat * 9) / 4);
  const na = Math.min(2000, ...cs.filter(c => c.na).map(c => c.na));
  const fiber = Math.max(25, ...cs.filter(c => c.fiber).map(c => c.fiber));
  const meals = Math.max(4, ...cs.filter(c => c.meals).map(c => c.meals));
  cs.filter(c => c.warn).forEach(c => warns.push(c.warn));
  const bmiCat = bmi < 18.5 ? 'дефицит массы' : bmi < 25 ? 'норма' : bmi < 30 ? 'избыточный вес' : bmi < 35 ? 'ожирение I степени' : bmi < 40 ? 'ожирение II степени' : 'ожирение III степени';
  return {bmi, bmiCat, bmr, tdee, kcal: Math.round(kcal / 10) * 10, prot, protK, fat, carb, na, salt: na * 2.54 / 1000, fiber, meals, goal, warns, cs, refW, protCap};
}

function rules(p) {
  const cs = p.conds.map(id => cond[id]).filter(Boolean);
  const ex = new Set(cs.flatMap(c => c.ex || []));
  const exA = new Set(cs.flatMap(c => c.exA || []));
  p.allergies.forEach(a => a === 'lactose_a' ? ex.add('lactose') : exA.add(a));
  const lim = {};
  cs.forEach(c => Object.entries(c.lim || {}).forEach(([t, n]) => { lim[t] = Math.min(lim[t] ?? 99, n); }));
  Object.keys(lim).forEach(t => { if (lim[t] === 0) ex.add(t); });
  return {ex, exA, lim, pref: new Set(cs.flatMap(c => c.pref || [])), soft: cs.some(c => c.soft), noFry: cs.some(c => c.noFry), noRaw: cs.some(c => c.noRaw)};
}
function dishBlock(d, R) {
  if (R.soft && !d.soft) return 'нужна щадящая (мягкая) пища';
  if (R.noFry && /обжар|жарить|жарен/i.test(d.r)) return 'жареное не рекомендуется';
  if (R.noRaw && (d.c === 'raw' || (d.c === 'none' && d.ing.some(([id]) => (food[id].t || []).some(t => t === 'veg' || t === 'fruit'))))) return 'сырые овощи и фрукты не рекомендуются';
  for (const [id] of d.ing) {
    const f = food[id];
    const t = (f.t || []).find(x => R.ex.has(x)); if (t) return f.n + ' - не рекомендуется при ваших состояниях';
    const a = (f.a || []).find(x => R.exA.has(x)); if (a) return f.n + ' - аллерген/непереносимость';
  }
  return '';
}
const dishTags = d => new Set(d.ing.flatMap(([id]) => food[id].t || []));
function nutr(d, k = 1) {
  const o = {kcal: 0, p: 0, f: 0, c: 0, fib: 0, na: 0, cost: 0};
  d.ing.forEach(([id, g]) => { const f = food[id], m = g * k / 100; o.kcal += f.kcal * m; o.p += f.p * m; o.f += f.f * m; o.c += f.c * m; o.fib += (f.fib || 0) * m; o.na += (f.na || 0) * m; o.cost += f.price * g * k / 1000; });
  return o;
}
const priceOf = (id, ck) => (store.get('prices', {})[id] ?? food[id].price) * ck;

// ---------- Меню ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const SLOTS = {4: [['b', .25], ['soup', .13], ['m', .27], ['s', .12], ['m', .23]], 5: [['b', .25], ['s', .1], ['soup', .12], ['m', .23], ['s', .1], ['m', .2]], 6: [['b', .22], ['s', .1], ['soup', .12], ['m', .22], ['s', .1], ['m', .17], ['s', .07]]};
const SLOT_NAME = (i, n) => ({4: ['Завтрак', 'Обед', 'Обед', 'Полдник', 'Ужин'], 5: ['Завтрак', '2-й завтрак', 'Обед', 'Обед', 'Полдник', 'Ужин'], 6: ['Завтрак', '2-й завтрак', 'Обед', 'Обед', 'Полдник', 'Ужин', 'На ночь']})[n][i];

function planDays(p, nDays, seed, costW) {
  const c = calc(p), R = rules(p), ck = cityK(p.city), nMeals = Math.min(6, c.meals);
  const pool = {b: [], s: [], soup: [], m: []};
  DISHES.forEach(d => { if (!dishBlock(d, R)) pool[d.t].push(d); });
  if (!pool.soup.length) pool.soup = pool.m;
  const notes = [], overTags = new Set();
  let slots = SLOTS[nMeals].map(([t, share], i) => [t, share, SLOT_NAME(i, nMeals)]);
  if (!pool.s.length) { slots = slots.filter(x => x[0] !== 's'); const sum = slots.reduce((a, x) => a + x[1], 0); slots = slots.map(([t, sh, nm]) => [t, sh / sum, nm]); notes.push('Подходящих перекусов при ваших ограничениях нет. Разделите завтрак, обед и ужин на ' + nMeals + ' небольших приёмов.'); }
  if (!pool.b.length || !pool.m.length) return {error: 'Слишком много ограничений - не нашлось подходящих блюд для всех приёмов пищи. Проверьте анкету или обратитесь к диетологу.'};
  const rand = rng(seed), days = [], used = {};
  let week = {};
  for (let di = 0; di < nDays; di++) {
    if (di % 7 === 0) week = {};
    const day = [], today = new Set();
    slots.forEach(([t, share, slotName]) => {
      const overLim = d => [...dishTags(d)].some(tg => R.lim[tg] !== undefined && (week[tg] || 0) >= R.lim[tg]);
      const kOf = n0 => Math.min(2, Math.max(0.6, c.kcal * share / n0.kcal));
      let cands = pool[t].filter(d => !today.has(d.id) && !overLim(d));
      if (!cands.length && t === 'soup') cands = pool.m.filter(d => !today.has(d.id) && !overLim(d));
      if (!cands.length) { cands = pool[t].filter(d => !today.has(d.id)); if (!cands.length) cands = pool[t]; }
      let best = null, bs = -1e9;
      cands.forEach(d => {
        const tags = dishTags(d);
        let s = rand() * 3;
        tags.forEach(tg => { if (R.pref.has(tg)) s += 0.8; });
        s -= (used[d.id] || 0) * 1.2 + (di - (used['_' + d.id] ?? -99) < 3 ? 6 : 0);
        const n0 = nutr(d), k = kOf(n0);
        if (c.protCap) s -= Math.max(0, n0.p * k - c.protCap * share) * 6;
        s -= costW * d.ing.reduce((a, [id, g]) => a + priceOf(id, ck) * g * k / 1000, 0) / Math.max(1, c.kcal * share / 100);
        if (s > bs) { bs = s; best = d; }
      });
      if (overLim(best)) overTags.add(t);
      const n0 = nutr(best), k = Math.round(kOf(n0) * 10) / 10;
      today.add(best.id); used[best.id] = (used[best.id] || 0) + 1; used['_' + best.id] = di;
      dishTags(best).forEach(tg => { week[tg] = (week[tg] || 0) + 1; });
      const n = nutr(best, k);
      n.cost = best.ing.reduce((a, [id, g]) => a + priceOf(id, ck) * g * k / 1000, 0);
      day.push({slot: slotName, d: best, k, n});
    });
    days.push(day);
  }
  if (overTags.size) notes.push('При ваших ограничениях подходящих блюд мало, поэтому некоторые блюда стоят в меню чаще недельной нормы (например, блюда с высоким гликемическим индексом). Обсудите меню с врачом или диетологом.');
  return {days, c, R, notes};
}
function buildPlan(p, nDays, seed) {
  const budgetDay = +p.budget ? +p.budget / PER[p.per][1] / Math.max(1, +p.people || 1) : 0;
  let plan, costW = 0;
  const dayCost = pl => pl.days.reduce((a, d) => a + d.reduce((b, x) => b + x.n.cost, 0), 0) / pl.days.length;
  for (let i = 0; i < 7; i++) {
    plan = planDays(p, nDays, seed, costW);
    if (plan.error || !budgetDay || dayCost(plan) <= budgetDay) break;
    costW = costW ? costW * 2 : 0.5;
  }
  if (!plan.error) {
    plan.dayCost = dayCost(plan); plan.budgetDay = budgetDay;
    const maxP = Math.max(...plan.days.map(d => d.reduce((a, x) => a + x.n.p, 0)));
    if (plan.c.protCap && maxP > plan.c.protCap * 1.05) plan.protWarn = (`В некоторых днях белка до ${r0(maxP)} г при норме до ${r0(plan.c.protCap)} г. Уменьшите порцию мяса, рыбы или творога, а калории доберите низкобелковым хлебом, крупами, маслом и овощами - уточните у нефролога.`);
  }
  return plan;
}
function shopping(days, people, ck) {
  const tot = {};
  days.flat().forEach(x => x.d.ing.forEach(([id, g]) => { tot[id] = (tot[id] || 0) + g * x.k * people; }));
  const cats = {};
  Object.entries(tot).forEach(([id, g]) => {
    const f = food[id], cost = priceOf(id, ck) * g / 1000;
    const qty = f.unit === 'шт' ? Math.ceil(g / f.pw) + ' шт' : g >= 1000 ? (g / 1000).toFixed(1).replace('.', ',') + ' кг' : Math.ceil(g / 10) * 10 + ' г';
    (cats[f.cat] = cats[f.cat] || []).push({f, g, qty, cost});
  });
  return cats;
}

// ---------- Пошаговые рецепты ----------
function steps(d, serv) {
  const ids = d.ing.map(([id]) => id), cats = new Set(ids.map(id => food[id].cat));
  const out = [];
  out.push(['Подготовьте продукты', 'Вымойте руки. Достаньте и взвесьте: ' + d.ing.map(([id, g]) => `${food[id].n.toLowerCase()} - ${fmtG(id, g * serv)}`).join(', ') + '.']);
  const prep = [];
  if (cats.has('Крупы и хлеб') && ids.some(id => ['buckwheat', 'rice', 'millet', 'bulgur', 'pearl', 'corn'].includes(id))) prep.push('крупу переберите и промойте в холодной воде 2-3 раза');
  if (cats.has('Бобовые')) prep.push('бобовые промойте; фасоль и горох замочите на 8-12 часов (чечевицу можно не замачивать)');
  if (cats.has('Овощи')) prep.push('овощи вымойте щёткой, очистите и нарежьте');
  if (cats.has('Фрукты и ягоды')) prep.push('фрукты и ягоды вымойте (замороженные ягоды разморозьте)');
  if (cats.has('Мясо и птица')) prep.push('мясо или птицу (с маркировкой «халяль») промойте, обсушите и нарежьте на отдельной доске; после - вымойте доску и нож с мылом');
  if (cats.has('Рыба')) prep.push('рыбу разморозьте в холодильнике (не в тёплой воде), промойте и удалите кости');
  if (prep.length) out.push(['Первичная обработка', prep.map(s => s[0].toUpperCase() + s.slice(1)).join('. ') + '.']);
  d.r.split(/(?<=[.!])\s+/).flatMap(s => s.split(/[,;]\s+(?=[а-яё]+(?:ть|ти|те)[\s,.])/)).map(s => s.trim().replace(/[.,;]?$/, '.')).filter(s => s.length > 1)
    .forEach((s, i) => out.push([i === 0 ? 'Приготовление' : 'Шаг приготовления', s[0].toUpperCase() + s.slice(1)]));
  if (cats.has('Мясо и птица')) out.push(['Проверьте готовность', 'Проткните самый толстый кусок: сок должен быть прозрачным, без розового цвета (внутри не менее 75 °C).']);
  if (cats.has('Рыба')) out.push(['Проверьте готовность', 'Рыба готова, когда мякоть белая, непрозрачная и легко отделяется вилкой.']);
  out.push(['Подача', 'Посолите по вкусу в пределах дневной нормы соли. Подавайте тёплым (не горячим).']);
  const meat = cats.has('Мясо и птица') || cats.has('Рыба');
  out.push(['Хранение', d.c === 'none' || d.c === 'raw' ? 'Лучше съесть сразу. Остатки - в холодильнике не более 12 часов.' : `Остудите не дольше 1-2 часов и уберите в холодильник в закрытой посуде. Хранить до ${meat ? '1-2 суток' : '2 суток'}, разогревать один раз.`]);
  return out;
}
function cookTime(d) {
  let t = COOK[d.c][1];
  if (d.ing.some(([id]) => ['beef', 'lamb'].includes(id))) t += 50;
  if (d.ing.some(([id]) => ['beans', 'peas'].includes(id))) t += 40;
  return t;
}
const fmtG = (id, g) => food[id].unit === 'шт' ? `${Math.max(1, Math.round(g / food[id].pw))} шт (${r0(g)} г)` : r0(g) + ' г';

// ---------- ИИ ----------
const aiKey = () => store.get('giga_key', '');
async function askAI(system, messages, json) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const r = await fetch(PROXY, {method: 'POST', signal: ctrl.signal, headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({key: aiKey() || undefined, model: store.get('giga_model', '') || 'GigaChat-2-Max', system, messages, json})});
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.text) return j.text;
    throw new Error(j.error || 'код ' + r.status);
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('ИИ слишком долго отвечал. Попробуйте ещё раз.');
    if (e instanceof TypeError) throw new Error('Нет связи с сервером ИИ. Проверьте интернет.');
    throw e;
  } finally { clearTimeout(timer); }
}
function profileText(p) {
  if (!filled(p) && !p.conds.length) return 'Анкета не заполнена.';
  const parts = [];
  if (p.sex) parts.push('Пол: ' + (p.sex === 'm' ? 'мужской' : 'женский'));
  if (+p.age) parts.push('Возраст: ' + p.age);
  if (+p.height) parts.push('Рост: ' + p.height + ' см');
  if (+p.weight) parts.push('Вес: ' + p.weight + ' кг');
  parts.push('Активность: ' + (ACT.find(a => a[0] == p.act) || ACT[1])[1]);
  parts.push('Болезни/состояния: ' + (p.conds.map(id => cond[id]?.n).filter(Boolean).join('; ') || 'не указаны'));
  parts.push('Аллергии/непереносимость: ' + (p.allergies.map(id => (window.ALLERGENS.find(a => a[0] === id) || [])[1]).filter(Boolean).join('; ') || 'нет'));
  parts.push('Город: ' + p.city);
  if (+p.budget) parts.push('Бюджет на питание: ' + p.budget + ' руб. в ' + PER[p.per][0] + ' на ' + (p.people || 1) + ' чел.');
  if (p.story) parts.push('Жалобы своими словами: ' + p.story);
  if (p.want) parts.push('Чего хочет: ' + p.want);
  if (filled(p)) { const c = calc(p); parts.push(`Расчёт: ИМТ ${c.bmi.toFixed(1)} (${c.bmiCat}), норма ${c.kcal} ккал, белок ${r0(c.prot)} г (${c.protK.toFixed(1)} г/кг), жиры ${r0(c.fat)} г, углеводы ${r0(c.carb)} г, соль до ${c.salt.toFixed(1)} г, клетчатка от ${c.fiber} г`); }
  return parts.join('\n');
}
function knowledge(p) {
  const mine = new Set(p.conds);
  const line = c => `### ${c.n} [${c.id}] - ${c.diet}, ${c.table}\n` + (c.tips || []).map(t => `- ${t[0]} [src:${t[1]}]`).join('\n') + `\n- Избегать: ${c.avoid}` + (c.warn ? `\n- Важно: ${c.warn}` : '');
  const first = CONDS.filter(c => mine.has(c.id)), rest = CONDS.filter(c => !mine.has(c.id));
  return first.concat(rest).map(line).join('\n\n');
}
function systemChat(p) {
  return `Ты - ИИ-помощник приложения «${APP_NAME}» по здоровому и лечебному питанию. Отвечаешь как опытный врач-диетолог, но простым языком, коротко, по-русски, в Markdown.

ПРАВИЛА:
1. Опирайся на базу знаний ниже (клинические рекомендации Минздрава РФ, ВОЗ, ESPEN, ADA, ESC, KDIGO, EASL и др.). Каждое медицинское утверждение помечай ключом источника в квадратных скобках, точно как в базе, например [src:ada26]. Используй ТОЛЬКО ключи из списка источников. Не выдумывай ссылки, исследования и цифры.
2. Если в базе нет ответа - скажи «в моей базе нет точных данных» и дай общий безопасный совет (без ключа источника) или посоветуй врача.
3. Не ставь диагнозы и не назначай и не отменяй лекарства. При опасных симптомах (кровь в стуле или рвоте, боль в груди, сильная боль в животе, резкое похудение, обморок, высокая температура более 3 дней, сахар выше 15 ммоль/л) - первой строкой посоветуй срочно обратиться к врачу или вызвать 103.
4. Питание только халяль: никакой свинины, алкоголя (в том числе в рецептах), свиного желатина и крови; мясо и птица - с маркировкой «халяль».
5. Учитывай анкету человека: болезни, аллергии, бюджет, город. Если ограничения разных болезней противоречат друг другу - скажи об этом и посоветуй согласовать с врачом.
6. Предлагай сначала самые бюджетные продукты.
7. В конце коротко: «Это не замена консультации врача».

АНКЕТА ЧЕЛОВЕКА:
${profileText(p)}

БАЗА ЗНАНИЙ (болезни и рекомендации):
${knowledge(p)}

СПИСОК ИСТОЧНИКОВ (ключ: название):
${Object.entries(SRC).map(([k, v]) => k + ': ' + v.t).join('\n')}`;
}
function withSources(text) {
  const used = [];
  let out = text.replace(/\[(?:src:\s*)?([a-z0-9_]+(?:\s*,\s*(?:src:\s*)?[a-z0-9_]+)*)\]/gi, (m, list) => {
    const ks = list.split(/\s*,\s*/).map(k => k.replace(/^src:\s*/i, '')).filter(k => SRC[k]);
    if (!ks.length) return /src:/i.test(m) ? '' : m;
    return ks.map(k => { if (!used.includes(k)) used.push(k); return `<sup>[${used.indexOf(k) + 1}]</sup>`; }).join('');
  });
  return {html: md(out).replace(/&lt;sup&gt;\[(\d+)\]&lt;\/sup&gt;/g, '<sup class="ref">[$1]</sup>'), used};
}
function sourcesHtml(used) {
  return used.length ? `<div class="srcs"><b>Источники:</b><ol>${used.map(k => `<li>${srcLink(k)}</li>`).join('')}</ol></div>` : '<div class="srcs muted">Источник из базы не указан - перепроверьте у врача.</div>';
}

function systemIntake() {
  return `Ты помогаешь заполнить анкету приложения по лечебному питанию по рассказу человека (он мог говорить голосом, в тексте возможны ошибки распознавания). Верни ТОЛЬКО JSON без пояснений и без Markdown, по схеме:
{"sex":"m"|"f"|null,"age":число|null,"height":см|null,"weight":кг|null,"activity":1.2|1.375|1.55|1.725|null,"city":"город из списка"|null,"budget":число рублей|null,"budget_period":"day"|"week"|"month"|null,"people":число|null,"goal":"lose"|"keep"|"gain"|"auto","conditions":["id"],"allergies":["id"],"want":"что хочет получить, кратко","summary":"кратко жалобы и ситуация","red_flags":["опасные симптомы, требующие срочного врача"],"questions":["2-4 уточняющих вопроса о том, чего не хватает"]}
Правила: conditions - только id из списка ниже, выбирай то, что человек назвал или явно описал (диагноз ставить нельзя: если жалобы похожи на болезнь, но диагноза нет - не добавляй, а задай вопрос). Если болезней нет - ["healthy"]. Бюджет «в день/в неделю/в месяц» - определи период. Город - только из списка, иначе null.
Болезни (id: название): ${CONDS.map(c => c.id + ': ' + c.n).join('; ')}
Аллергии (id: название): ${window.ALLERGENS.map(a => a[0] + ': ' + a[1]).join('; ')}
Города: ${CITIES.map(c => c[0]).join(', ')}`;
}
const RED = [/кров[ьи].{0,15}(стул|кал|рвот|моч)|(рвот|стул|кал).{0,15}кров/i, /чёрн\S* стул|черн\S* стул|дегтеобразн/i, /боль.{0,10}(в груди|за грудиной)/i, /резко (по)?худе|похудел\S* на \d+ ?кг за (месяц|неделю)/i, /теря\S* сознани|обморок/i, /не могу (глотать|есть)|не проходит еда/i];
function localParse(t) {
  const o = {conditions: [], allergies: []}, low = t.toLowerCase(); let m;
  if (/(^|[^а-яё])(мужчина|парень|мужской)/.test(low)) o.sex = 'm'; else if (/(^|[^а-яё])(женщина|девушка|беременн|женский)/.test(low)) o.sex = 'f';
  if ((m = low.match(/(\d{1,2})\s*(год|лет)/))) o.age = +m[1];
  if ((m = low.match(/рост\D{0,10}(\d{3})/))) o.height = +m[1];
  if ((m = low.match(/вес\D{0,10}(\d{2,3})/)) || (m = low.match(/(\d{2,3})\s*(кг|килограмм)/))) o.weight = +m[1];
  if ((m = low.match(/(\d[\d\s]{1,7})\s*(руб|₽|р\b|тысяч|тыс)/))) {
    let n = +m[1].replace(/\s/g, ''); if (/тыс/.test(m[2])) n *= 1000; o.budget = n;
    const after = low.slice(m.index, m.index + 40);
    o.budget_period = /недел/.test(after) ? 'week' : /месяц/.test(after) ? 'month' : 'day';
  }
  const city = CITIES.find(c => low.includes(c[0].toLowerCase().slice(0, Math.max(5, c[0].length - 2))));
  if (city) o.city = city[0];
  const kw = {t1dm: /диабет.{0,12}(1|перв)\b|диабет.{0,12}перв|1 типа|инсулинозавис/, t2dm: /диабет.{0,12}(2|втор)|сахарн\S* диабет/, hypertension: /давлен|гипертон/, gerd: /изжог|рефлюкс|гэрб/, gastritis: /гастрит/, ulcer: /язв/, gout: /подагр|мочев\S* кислот/, dyslipidemia: /холестерин/, weight_loss: /похуде|лишн\S* вес|ожирен|сбросить/, ibs: /срк|вздути/, constipation: /запор/, pancreatitis: /панкреатит/, gallstones: /желчн|холецист/, masld: /жиров\S* (печен|гепатоз)|гепатоз/, ida: /анеми|низк\S* гемоглобин/, hypothyroid: /гипотире|аит|тиреоидит/, pregnancy: /беременн/, ckd12: /почк/, celiac: /целиак/, lactose: /лактоз/, osteoporosis: /остеопор/};
  Object.entries(kw).forEach(([id, re]) => { if (re.test(low)) o.conditions.push(id); });
  if (o.conditions.includes('t1dm') && !/диабет.{0,12}(2|втор)/.test(low)) o.conditions = o.conditions.filter(id => id !== 't2dm');
  const ak = {nuts: /орех/, egg: /на яйц|яйца.{0,10}аллерг|аллерг.{0,20}яйц/, fish: /на рыб|аллерг.{0,20}рыб/, citrus: /цитрус/, honey: /на мёд|на мед\b/, milk: /белок молока|на молоко/};
  if (/аллерг/.test(low)) Object.entries(ak).forEach(([id, re]) => { if (re.test(low)) o.allergies.push(id); });
  o.red_flags = RED.some(re => re.test(t)) ? ['В рассказе есть тревожные симптомы - обратитесь к врачу как можно скорее.'] : [];
  return o;
}

// ---------- Голосовой ввод ----------
function micButton(target, btn, status) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.onclick = () => { status.innerHTML = 'Ваш браузер не умеет распознавать голос. Нажмите на поле и на клавиатуре телефона нажмите значок микрофона 🎤 - так тоже можно надиктовать.'; target.focus(); }; return; }
  let rec = null, base = '';
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'ru-RU'; rec.continuous = true; rec.interimResults = true;
    base = target.value ? target.value.replace(/\s*$/, ' ') : '';
    rec.onresult = e => {
      let fin = '', tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (tmp += e.results[i][0].transcript));
      if (fin) base += fin.trim() + ' ';
      target.value = base + tmp; target.dispatchEvent(new Event('input'));
    };
    rec.onerror = e => { status.textContent = e.error === 'not-allowed' ? 'Разрешите доступ к микрофону в настройках браузера.' : 'Ошибка распознавания: ' + e.error; };
    rec.onend = () => { rec = null; btn.classList.remove('rec'); btn.innerHTML = '🎤 Говорить'; if (!status.textContent.startsWith('Ошибка') && !status.textContent.startsWith('Разрешите')) status.textContent = 'Запись остановлена. Можно исправить текст руками.'; };
    rec.start(); btn.classList.add('rec'); btn.innerHTML = '⏹ Остановить'; status.textContent = 'Говорите... Расскажите всё по порядку.';
  };
}

// ---------- Экраны ----------
function setTab(tab) {
  $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  $('#back').hidden = !location.hash || location.hash === '#/';
}
function targetsCard(p) {
  const c = calc(p);
  return `<div class="card"><div class="t">Ваша норма в день</div>
    <div class="nums"><div><b>${c.kcal}</b><span>ккал</span></div><div><b>${r0(c.prot)}</b><span>белки, г</span></div><div><b>${r0(c.fat)}</b><span>жиры, г</span></div><div><b>${r0(c.carb)}</b><span>углеводы, г</span></div></div>
    <div class="s">ИМТ ${c.bmi.toFixed(1)} - ${c.bmiCat}. Цель: ${{lose: 'снижение веса (0,5-1 кг в неделю)', keep: 'поддержание веса', gain: 'набор веса'}[c.goal]}. Соль до ${c.salt.toFixed(1)} г, клетчатка от ${c.fiber} г, приёмов пищи: ${c.meals}.</div>
    ${c.warns.map(w => `<div class="warn">${esc(w)}</div>`).join('')}</div>`;
}
const DISCLAIMER = '<p class="muted small">Приложение основано на клинических рекомендациях и не заменяет консультацию врача. При беременности, у детей, при тяжёлых болезнях почек, печени и онкологии питание подбирается индивидуально с врачом.</p>';

const views = {
  home() {
    setTab('home');
    const p = profile();
    app.innerHTML = `<div class="hero"><img src="icons/logo.svg" alt="" class="hero-logo"><div><h1>${APP_NAME}</h1>
      <p>Лечебное и здоровое питание по клиническим рекомендациям - с учётом болезней, аллергий, бюджета и цен в вашем городе.</p></div></div>
      ${filled(p) ? targetsCard(p) : `<a class="card big-cta" href="#/talk"><span class="e">🎤</span><div class="t">Расскажите о себе</div><div class="s">Голосом или текстом: что беспокоит, какие болезни, какой бюджет. ИИ сам заполнит анкету и составит меню.</div></a>
      <a class="card" href="#/profile"><div class="t">📝 Заполнить анкету вручную</div><div class="s">Пол, возраст, рост, вес, болезни, аллергии, город, бюджет</div></a>`}
      <div class="grid2">
        <a class="card big" href="#/menu"><span class="e">📅</span>Меню<br><span class="s">день, неделя, месяц</span></a>
        <a class="card big" href="#/recipes"><span class="e">👩‍🍳</span>Рецепты<br><span class="s">пошагово</span></a>
        <a class="card big" href="#/shop"><span class="e">🛒</span>Покупки<br><span class="s">${esc(p.city)}</span></a>
        <a class="card big" href="#/ai"><span class="e">💬</span>ИИ-помощник<br><span class="s">с источниками</span></a>
      </div>
      ${filled(p) ? '<a class="btn gray block" href="#/talk">🎤 Рассказать о себе заново</a>' : ''}
      <a class="card" href="#/sources"><div class="t">📚 Доказательная база</div><div class="s">${Object.keys(SRC).length} источников: клинические рекомендации РФ, ВОЗ, ESPEN, ADA, ESC, KDIGO и др.</div></a>
      ${DISCLAIMER}`;
  },

  talk() {
    setTab('talk');
    const p = profile();
    app.innerHTML = `<h1>Расскажите о себе</h1>
      <p class="muted">Говорите или пишите как удобно, своими словами. Например: «Мне 52 года, женщина, рост 160, вес 85. Сахарный диабет 2 типа и давление. Аллергия на орехи. Живу в Махачкале. На еду могу тратить 3000 рублей в неделю. Хочу похудеть и снизить сахар».</p>
      <div class="hint">Что рассказать:<ol><li>Что беспокоит, какие болезни и диагнозы</li><li>Пол, возраст, рост, вес</li><li>Аллергии и что плохо переносите</li><li>Город</li><li>Сколько готовы тратить на еду: в день, в неделю или в месяц</li><li>Что хотите получить в итоге</li></ol></div>
      <button class="btn block mic" id="mic">🎤 Говорить</button><div id="micst" class="muted small"></div>
      <textarea id="story" placeholder="Расскажите здесь... (имя и фамилию писать не нужно)">${esc(p.story)}</textarea>
      <button class="btn block" id="go">✨ Разобрать и заполнить анкету</button>
      <div id="res"></div>${DISCLAIMER}`;
    micButton($('#story'), $('#mic'), $('#micst'));
    $('#story').oninput = () => { const q = profile(); q.story = $('#story').value; saveProfile(q); };
    $('#go').onclick = async () => {
      const text = $('#story').value.trim();
      if (text.length < 10) { $('#res').innerHTML = '<div class="warn">Расскажите чуть подробнее.</div>'; return; }
      $('#res').innerHTML = '<div class="spinner"></div><p class="muted center">ИИ разбирает ваш рассказ...</p>';
      let o = localParse(text), ai = false, err = '';
      try {
        const out = await askAI(systemIntake(), [{role: 'user', content: text}], true);
        const j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
        o = Object.assign({}, o, Object.fromEntries(Object.entries(j).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length))));
        o.red_flags = [...new Set([...(j.red_flags || []), ...(localParse(text).red_flags || [])])];
        ai = true;
      } catch (e) { err = e.message; }
      showIntake(o, text, ai, err);
    };
  },

  profile() {
    setTab('profile');
    const p = profile(), groups = [...new Set(CONDS.map(c => c.g))];
    app.innerHTML = `<h1>Анкета</h1>
      <label>Пол</label><div class="seg"><label><input type="radio" name="sex" value="f" ${p.sex === 'f' ? 'checked' : ''}><span>Женский</span></label><label><input type="radio" name="sex" value="m" ${p.sex === 'm' ? 'checked' : ''}><span>Мужской</span></label></div>
      <div class="grid3"><div><label>Возраст</label><input type="number" id="age" min="14" max="110" value="${esc(p.age)}"></div><div><label>Рост, см</label><input type="number" id="height" min="100" max="230" value="${esc(p.height)}"></div><div><label>Вес, кг</label><input type="number" id="weight" min="30" max="300" step="0.1" value="${esc(p.weight)}"></div></div>
      <label>Физическая активность</label><select id="act">${ACT.map(a => `<option value="${a[0]}" ${a[0] == p.act ? 'selected' : ''}>${a[1]}</option>`).join('')}</select>
      <label>Цель</label><select id="goal">${[['auto', 'Подобрать автоматически'], ['lose', 'Снизить вес'], ['keep', 'Сохранить вес'], ['gain', 'Набрать вес']].map(g => `<option value="${g[0]}" ${g[0] === p.goal ? 'selected' : ''}>${g[1]}</option>`).join('')}</select>
      <h2>🏙 Город</h2><input id="city" list="cities" value="${esc(p.city)}" placeholder="Начните вводить город"><datalist id="cities">${CITIES.map(c => `<option value="${esc(c[0])}">`).join('')}</datalist>
      <p class="muted small">Цены продуктов пересчитываются под ваш город.</p>
      <h2>💰 Бюджет на питание</h2>
      <div class="grid3"><div><label>Сумма, ₽</label><input type="number" id="budget" min="0" value="${esc(p.budget)}"></div><div><label>За</label><select id="per">${Object.entries(PER).map(([k, v]) => `<option value="${k}" ${k === p.per ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div><div><label>Человек</label><input type="number" id="people" min="1" max="10" value="${esc(p.people)}"></div></div>
      <h2>🩺 Болезни и состояния</h2><p class="muted small">Отметьте всё, что есть (диагнозы врача).</p>
      ${groups.map(g => `<details ${CONDS.some(c => c.g === g && p.conds.includes(c.id)) ? 'open' : ''}><summary>${g} <span class="cnt">${CONDS.filter(c => c.g === g && p.conds.includes(c.id)).length || ''}</span></summary>${CONDS.filter(c => c.g === g).map(c => `<label class="chk"><input type="checkbox" name="cond" value="${c.id}" ${p.conds.includes(c.id) ? 'checked' : ''}> ${esc(c.n)}</label>`).join('')}</details>`).join('')}
      <h2>⚠️ Аллергия и непереносимость</h2>
      ${window.ALLERGENS.map(a => `<label class="chk"><input type="checkbox" name="alg" value="${a[0]}" ${p.allergies.includes(a[0]) ? 'checked' : ''}> ${esc(a[1])}</label>`).join('')}
      <button class="btn block" id="save" style="margin-top:16px">Сохранить и составить меню</button><div id="msg"></div>`;
    $('#save').onclick = () => {
      const q = profile();
      q.sex = ($('input[name=sex]:checked') || {}).value || '';
      ['age', 'height', 'weight', 'budget', 'people'].forEach(k => q[k] = $('#' + k).value);
      q.act = +$('#act').value; q.goal = $('#goal').value; q.per = $('#per').value;
      const city = CITIES.find(c => c[0].toLowerCase() === $('#city').value.trim().toLowerCase());
      if (!city) { $('#msg').innerHTML = '<div class="warn">Выберите город из списка (если вашего нет - ближайший крупный).</div>'; return; }
      q.city = city[0];
      q.conds = $$('input[name=cond]:checked').map(i => i.value);
      q.allergies = $$('input[name=alg]:checked').map(i => i.value);
      if (!filled(q)) { $('#msg').innerHTML = '<div class="warn">Укажите пол, возраст, рост и вес.</div>'; return; }
      saveProfile(q); location.hash = '#/menu';
    };
  },

  menu(period) {
    setTab('menu');
    const p = profile();
    if (!filled(p)) { app.innerHTML = `<h1>Меню</h1><div class="tip">Сначала расскажите о себе или заполните анкету.</div><a class="btn block" href="#/talk">🎤 Рассказать о себе</a><br><a class="btn gray block" href="#/profile">📝 Анкета</a>`; return; }
    period = PER[period] ? period : store.get('period', 'day'); store.set('period', period);
    const seed = store.get('seed', 1), n = PER[period][1];
    const plan = buildPlan(p, n, seed);
    if (plan.error) { app.innerHTML = `<h1>Меню</h1><div class="warn">${esc(plan.error)}</div>`; return; }
    const people = Math.max(1, +p.people || 1);
    const total = plan.dayCost * n * people;
    const tips = plan.c.cs.flatMap(c => (c.tips || []).slice(0, 3).map(t => [c.n, ...t]));
    let budgetHtml = '';
    if (plan.budgetDay) {
      const ok = plan.dayCost <= plan.budgetDay * 1.02;
      budgetHtml = ok ? `<div class="okbox">✅ Укладываемся в бюджет: ${rub(total)} за ${PER[period][0]} при бюджете ${rub(plan.budgetDay * n * people)}.</div>`
        : `<div class="warn">Бюджет мал для полноценного питания по вашей норме: самый экономный вариант - ${rub(total)} за ${PER[period][0]} (бюджет ${rub(plan.budgetDay * n * people)}). Как сэкономить: крупы (гречка, пшено, перловка), бобовые, яйца, куриные бёдра и печень, сезонные и замороженные овощи, минтай и хек, кефир и творог 5% вместо дорогих продуктов. Не снижайте калорийность ниже нормы ради экономии.</div>`;
    }
    app.innerHTML = `<h1>Меню</h1>
      <div class="seg">${Object.entries(PER).map(([k, v]) => `<label><input type="radio" name="per" value="${k}" ${k === period ? 'checked' : ''}><span>На ${v[0]}</span></label>`).join('')}</div>
      ${targetsCard(p)}
      <div class="card"><div class="t">💰 Стоимость (${esc(p.city)})</div><div class="nums"><div><b>${rub(plan.dayCost * people)}</b><span>в день</span></div><div><b>${rub(plan.dayCost * 7 * people)}</b><span>в неделю</span></div><div><b>${rub(plan.dayCost * 30 * people)}</b><span>в месяц</span></div></div><div class="s">На ${people} чел., цены ориентировочные (эконом-сегмент сетевых магазинов). Блюда только халяль.</div></div>
      ${budgetHtml}
      ${plan.protWarn ? `<div class="warn">${esc(plan.protWarn)}</div>` : ''}
      ${plan.notes.map(t => `<div class="tip">${esc(t)}</div>`).join('')}
      <div class="row"><button class="btn gray" id="regen">🔄 Другое меню</button><a class="btn gray" href="#/shop">🛒 Покупки</a><button class="btn gray" id="print">🖨 Печать</button></div>
      ${plan.days.map((day, i) => dayHtml(day, i, n)).join('')}
      ${tips.length ? `<h2>Рекомендации при ваших состояниях</h2>${tips.map(t => `<div class="why"><b>${esc(t[0])}:</b> ${esc(t[1])} <span class="src">— ${srcLink(t[2])}</span></div>`).join('')}` : ''}
      ${plan.c.cs.filter(c => c.avoid && c.avoid !== '-').map(c => `<div class="tip"><b>${esc(c.n)} - избегать:</b> ${esc(c.avoid)}</div>`).join('')}
      ${DISCLAIMER}`;
    $$('input[name=per]').forEach(r => r.onchange = () => location.hash = '#/menu/' + r.value);
    $('#regen').onclick = () => { store.set('seed', (seed * 7919 + 13) % 100000); views.menu(period); };
    $('#print').onclick = () => { $$('details').forEach(d => d.open = true); window.print(); };
  },

  shop(period) {
    setTab('menu');
    const p = profile();
    if (!filled(p)) { location.hash = '#/profile'; return; }
    period = PER[period] ? period : store.get('period', 'week');
    const n = PER[period][1], plan = buildPlan(p, n, store.get('seed', 1));
    if (plan.error) { app.innerHTML = `<div class="warn">${esc(plan.error)}</div>`; return; }
    const people = Math.max(1, +p.people || 1), cats = shopping(plan.days, people, cityK(p.city));
    const sum = Object.values(cats).flat().reduce((a, x) => a + x.cost, 0);
    const got = store.get('got', {});
    app.innerHTML = `<h1>Список покупок</h1>
      <div class="seg">${Object.entries(PER).map(([k, v]) => `<label><input type="radio" name="per" value="${k}" ${k === period ? 'checked' : ''}><span>На ${v[0]}</span></label>`).join('')}</div>
      <div class="card"><div class="t">Итого: ${rub(sum)}</div><div class="s">${esc(p.city)}, на ${people} чел. Мясо и птицу покупайте с маркировкой «халяль». Цены можно поправить в Настройках.</div></div>
      ${Object.entries(cats).map(([cat, items]) => `<h3>${esc(cat)}</h3><div class="list">${items.sort((a, b) => b.cost - a.cost).map(x => `<label class="chk shop"><input type="checkbox" data-id="${x.f.id}" ${got[x.f.id] ? 'checked' : ''}><span class="nm">${esc(x.f.n)}</span><span class="q">${x.qty}</span><span class="pr">${rub(x.cost)}</span></label>`).join('')}</div>`).join('')}
      <button class="btn gray block" id="clr">Снять все отметки</button>`;
    $$('input[name=per]').forEach(r => r.onchange = () => location.hash = '#/shop/' + r.value);
    $$('.shop input').forEach(i => i.onchange = () => { const g = store.get('got', {}); g[i.dataset.id] = i.checked; store.set('got', g); });
    $('#clr').onclick = () => { store.set('got', {}); views.shop(period); };
  },

  recipes() {
    setTab('recipes');
    const p = profile(), R = rules(p), ck = cityK(p.city), q = store.get('rq', {t: '', mine: true, s: ''});
    const render = () => {
      const s = q.s.toLowerCase();
      const list = DISHES.filter(d => (!q.t || d.t === q.t) && (!q.mine || !dishBlock(d, R)) && (!s || (d.n + ' ' + d.ing.map(([id]) => food[id].n).join(' ')).toLowerCase().includes(s)));
      $('#list').innerHTML = list.length ? list.map(d => { const n = nutr(d); return `<a class="card" href="#/r/${d.id}"><div class="t">${esc(d.n)}</div><div class="s">${TYPE[d.t]} · ${COOK[d.c][0]} · ~${cookTime(d)} мин · ${r0(n.kcal)} ккал · ${rub(d.ing.reduce((a, [id, g]) => a + priceOf(id, ck) * g / 1000, 0))}</div>${d.soft ? '<span class="badge d1">щадящее</span>' : ''}</a>`; }).join('') : '<p class="muted">Ничего не нашлось.</p>';
      $('#cnt').textContent = list.length + ' блюд';
    };
    app.innerHTML = `<h1>Рецепты</h1><p class="muted">Готовые блюда с пошаговым приготовлением. Все рецепты халяль.</p>
      <input type="search" id="s" placeholder="Поиск: курица, гречка, суп..." value="${esc(q.s)}">
      <div class="chips">${[['', 'Все'], ['b', 'Завтраки'], ['soup', 'Супы'], ['m', 'Основные'], ['s', 'Перекусы']].map(([k, v]) => `<button class="chip ${q.t === k ? 'on' : ''}" data-t="${k}">${v}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="mine" ${q.mine ? 'checked' : ''}> Только подходящие мне (по анкете)</label>
      <div class="muted small" id="cnt"></div><div id="list"></div>`;
    $('#s').oninput = e => { q.s = e.target.value; store.set('rq', q); render(); };
    $('#mine').onchange = e => { q.mine = e.target.checked; store.set('rq', q); render(); };
    $$('.chip').forEach(b => b.onclick = () => { q.t = b.dataset.t; store.set('rq', q); $$('.chip').forEach(x => x.classList.toggle('on', x === b)); render(); });
    render();
  },

  r(id, kStr) {
    setTab('recipes');
    const d = dish[id]; if (!d) { location.hash = '#/recipes'; return; }
    const p = profile(), ck = cityK(p.city), block = dishBlock(d, rules(p));
    const serv = Math.max(1, Math.min(10, +store.get('serv', p.people || 1)));
    const n = nutr(d), cost = d.ing.reduce((a, [i, g]) => a + priceOf(i, ck) * g / 1000, 0);
    const done = store.get('done_' + id, []);
    app.innerHTML = `<h1>${esc(d.n)}</h1>
      <div><span class="badge">${TYPE[d.t]}</span><span class="badge">${COOK[d.c][0]}</span><span class="badge">⏱ ~${cookTime(d)} мин</span>${d.soft ? '<span class="badge d1">щадящее</span>' : ''}<span class="badge d1">халяль</span></div>
      ${block && filled(p) ? `<div class="warn">Вам не подходит: ${esc(block)}.</div>` : ''}
      <div class="card"><div class="nums"><div><b>${r0(n.kcal)}</b><span>ккал</span></div><div><b>${r0(n.p)}</b><span>белки</span></div><div><b>${r0(n.f)}</b><span>жиры</span></div><div><b>${r0(n.c)}</b><span>углеводы</span></div></div><div class="s">На 1 порцию. Стоимость порции в г. ${esc(p.city)}: ~${rub(cost)}</div></div>
      <h2>Продукты</h2><div class="row"><span>Порций:</span><button class="btn gray sm" id="minus">−</button><b id="sv">${serv}</b><button class="btn gray sm" id="plus">+</button></div>
      <table>${d.ing.map(([i, g]) => `<tr><td>${esc(food[i].n)}</td><td class="r">${fmtG(i, g * serv)}</td></tr>`).join('')}</table>
      <h2>Пошагово</h2>
      ${steps(d, serv).map((s, i) => `<div class="step ${done.includes(i) ? 'done' : ''}"><div class="h"><span class="n">${i + 1}</span>${esc(s[0])}</div><div>${esc(s[1])}</div><label><input type="checkbox" data-i="${i}" ${done.includes(i) ? 'checked' : ''}> Сделано</label></div>`).join('')}
      <button class="btn gray block" id="reset">Начать заново</button>`;
    const setServ = v => { store.set('serv', Math.max(1, Math.min(10, v))); views.r(id); };
    $('#minus').onclick = () => setServ(serv - 1); $('#plus').onclick = () => setServ(serv + 1);
    $$('.step input').forEach(c => c.onchange = () => { const s = new Set(store.get('done_' + id, [])); c.checked ? s.add(+c.dataset.i) : s.delete(+c.dataset.i); store.set('done_' + id, [...s]); c.closest('.step').classList.toggle('done', c.checked); });
    $('#reset').onclick = () => { store.set('done_' + id, []); views.r(id); };
  },

  ai() {
    setTab('ai');
    const p = profile(), chat = store.get('chat', []);
    app.innerHTML = `<h1>ИИ-помощник</h1>
      <p class="muted small">Отвечает по клиническим рекомендациям и даёт ссылки на источники. ${filled(p) ? 'Учитывает вашу анкету.' : '<a href="#/talk">Расскажите о себе</a>, чтобы ответы были точнее.'}</p>
      <div id="chat">${chat.map(msgHtml).join('') || `<div class="chips">${['Что мне можно есть, а что нельзя?', 'Составь меню на день до 400 рублей', 'Можно ли мне фрукты при диабете?', 'Чем заменить дорогие продукты?'].map(s => `<button class="chip q">${s}</button>`).join('')}</div>`}</div>
      <div class="ask"><textarea id="q" rows="2" placeholder="Ваш вопрос..."></textarea><div class="row"><button class="btn gray" id="mic">🎤</button><button class="btn" id="send">Спросить</button>${chat.length ? '<button class="btn gray" id="clr">Очистить</button>' : ''}</div><div id="micst" class="muted small"></div></div>`;
    micButton($('#q'), $('#mic'), $('#micst'));
    $('#mic').innerHTML = '🎤';
    $$('.chip.q').forEach(b => b.onclick = () => { $('#q').value = b.textContent; send(); });
    if ($('#clr')) $('#clr').onclick = () => { store.set('chat', []); views.ai(); };
    const send = async () => {
      const text = $('#q').value.trim(); if (!text) return;
      const c = store.get('chat', []); c.push({role: 'user', content: text}); store.set('chat', c);
      $('#chat').innerHTML = c.map(msgHtml).join('') + '<div class="spinner"></div>'; $('#q').value = ''; $('#send').disabled = true;
      window.scrollTo(0, document.body.scrollHeight);
      try {
        const out = await askAI(systemChat(profile()), c.slice(-10), false);
        c.push({role: 'assistant', content: out}); store.set('chat', c.slice(-30));
      } catch (e) { c.push({role: 'error', content: e.message}); }
      views.ai(); window.scrollTo(0, document.body.scrollHeight);
      const last = $$('.msg.a'); if (last.length) last[last.length - 1].scrollIntoView({block: 'start'});
    };
    $('#send').onclick = send;
    const pending = sessionStorage.getItem('ask'); if (pending) { sessionStorage.removeItem('ask'); $('#q').value = pending; send(); }
  },

  sources() {
    setTab('');
    app.innerHTML = `<h1>Доказательная база</h1><p class="muted">Рекомендации приложения основаны на этих документах. Ссылки ведут на официальные сайты и PubMed.</p>
      <ol class="srclist">${Object.entries(SRC).map(([, v]) => `<li><a href="${esc(v.u)}" target="_blank" rel="noopener">${esc(v.t)}</a></li>`).join('')}</ol>
      <p class="muted small">Состав продуктов: Скурихин И.М. «Химический состав российских пищевых продуктов», USDA FoodData Central. Цены - ориентировочные, эконом-сегмент сетевых магазинов, пересчитаны по относительной стоимости продуктовой корзины в городах.</p>${DISCLAIMER}`;
  },

  settings() {
    setTab('');
    const pr = store.get('prices', {});
    app.innerHTML = `<h1>Настройки</h1>
      <h2>ИИ</h2><p class="muted small">ИИ работает бесплатно, ничего настраивать не нужно. Если хотите - можно указать свой ключ GigaChat (Authorization key из личного кабинета developers.sber.ru), тогда не будет общих ограничений.</p>
      <input type="password" id="gkey" placeholder="Свой ключ GigaChat (необязательно)" value="${esc(aiKey())}">
      <select id="gmodel">${['GigaChat-2-Max', 'GigaChat-2-Pro', 'GigaChat-2'].map(m => `<option ${m === store.get('giga_model', 'GigaChat-2-Max') ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <button class="btn block" id="save">Сохранить</button><div id="msg"></div>
      <h2>Свои цены (₽ за кг)</h2><p class="muted small">Если в вашем магазине цена другая - впишите её (для Москвы, город пересчитается автоматически). Пусто - по умолчанию.</p>
      <details><summary>Изменить цены продуктов</summary><table>${FOODS.map(f => `<tr><td>${esc(f.n)}</td><td class="r"><input type="number" class="price" data-id="${f.id}" placeholder="${f.price}" value="${pr[f.id] ?? ''}"></td></tr>`).join('')}</table><button class="btn block" id="savep">Сохранить цены</button></details>
      <h2>Данные</h2><button class="btn gray block" id="wipe">Удалить все мои данные</button>
      <p class="muted small">Все данные хранятся только на вашем телефоне. В ИИ (GigaChat) отправляются вопрос, анкета и ваш рассказ - не пишите в них имя, фамилию и другие личные данные.</p>`;
    $('#save').onclick = () => { store.set('giga_key', $('#gkey').value.trim()); store.set('giga_model', $('#gmodel').value); $('#msg').innerHTML = '<div class="okbox">Сохранено ✔</div>'; };
    $('#savep').onclick = () => { const o = {}; $$('.price').forEach(i => { if (i.value) o[i.dataset.id] = +i.value; }); store.set('prices', o); $('#msg').innerHTML = '<div class="okbox">Цены сохранены ✔</div>'; window.scrollTo(0, 0); };
    $('#wipe').onclick = () => { if (confirm('Удалить анкету, историю ИИ и настройки?')) { localStorage.clear(); location.hash = '#/'; } };
  }
};

function dayHtml(day, i, n) {
  const sum = day.reduce((a, x) => (['kcal', 'p', 'f', 'c', 'cost'].forEach(k => a[k] += x.n[k]), a), {kcal: 0, p: 0, f: 0, c: 0, cost: 0});
  const names = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const title = n === 1 ? 'Меню на день' : (n > 7 ? `Неделя ${Math.floor(i / 7) + 1}, ` : '') + names[i % 7] + (n > 7 ? ` (день ${i + 1})` : '');
  return `<details class="day" ${i === 0 ? 'open' : ''}><summary><b>${title}</b><span class="muted small"> ${r0(sum.kcal)} ккал · Б${r0(sum.p)} Ж${r0(sum.f)} У${r0(sum.c)} · ${rub(sum.cost)}</span></summary>
    ${day.map(x => `<a class="meal" href="#/r/${x.d.id}"><span class="sl">${x.slot}</span><span class="dn">${esc(x.d.n)}</span><span class="muted small">${x.k !== 1 ? 'порция ×' + String(x.k).replace('.', ',') + ' · ' : ''}${r0(x.n.kcal)} ккал · ${rub(x.n.cost)}</span></a>`).join('')}</details>`;
}
function msgHtml(m) {
  if (m.role === 'user') return `<div class="msg u">${esc(m.content)}</div>`;
  if (m.role === 'error') return `<div class="warn">${esc(m.content)}</div>`;
  const {html, used} = withSources(m.content);
  return `<div class="msg a">${html}${sourcesHtml(used)}</div>`;
}
function showIntake(o, text, ai, err) {
  const p = profile(), ch = [];
  const set = (k, v, label, show) => { if (v !== undefined && v !== null && v !== '') { p[k] = v; ch.push([label, show ?? v]); } };
  set('sex', o.sex === 'm' || o.sex === 'f' ? o.sex : null, 'Пол', o.sex === 'm' ? 'мужской' : 'женский');
  set('age', +o.age || null, 'Возраст'); set('height', +o.height || null, 'Рост', o.height + ' см'); set('weight', +o.weight || null, 'Вес', o.weight + ' кг');
  if (ACT.some(a => a[0] == o.activity)) set('act', +o.activity, 'Активность', ACT.find(a => a[0] == o.activity)[1]);
  if (CITIES.some(c => c[0] === o.city)) set('city', o.city, 'Город');
  if (+o.budget) { set('budget', +o.budget, 'Бюджет', rub(o.budget) + ' в ' + PER[PER[o.budget_period] ? o.budget_period : 'day'][0]); p.per = PER[o.budget_period] ? o.budget_period : 'day'; }
  if (+o.people) set('people', +o.people, 'Человек');
  if (['lose', 'keep', 'gain'].includes(o.goal)) set('goal', o.goal, 'Цель', {lose: 'снизить вес', keep: 'сохранить вес', gain: 'набрать вес'}[o.goal]);
  const cs = (o.conditions || []).filter(id => cond[id]); if (cs.length) set('conds', [...new Set(cs)], 'Болезни', cs.map(id => cond[id].n).join('; '));
  const al = (o.allergies || []).filter(id => window.ALLERGENS.some(a => a[0] === id)); if (al.length) set('allergies', [...new Set(al)], 'Аллергии', al.map(id => window.ALLERGENS.find(a => a[0] === id)[1]).join('; '));
  p.story = text; if (o.want) p.want = String(o.want);
  const missing = [!p.sex && 'пол', !+p.age && 'возраст', !+p.height && 'рост', !+p.weight && 'вес'].filter(Boolean);
  $('#res').innerHTML = `${(o.red_flags || []).length ? `<div class="warn"><b>⚠️ Важно:</b> ${o.red_flags.map(esc).join(' ')} При сильной боли, кровотечении, потере сознания - звоните 103.</div>` : ''}
    ${!ai ? `<div class="tip">ИИ сейчас недоступен (${esc(err)}). Анкета заполнена автоматически по ключевым словам - проверьте её.</div>` : ''}
    ${o.summary ? `<div class="why"><b>Как я понял:</b> ${esc(o.summary)}${o.want ? '<br><b>Ваша цель:</b> ' + esc(o.want) : ''}</div>` : ''}
    <div class="card"><div class="t">Заполнено в анкете</div>${ch.length ? `<table>${ch.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : '<p class="muted">Не удалось ничего извлечь. Расскажите подробнее.</p>'}</div>
    ${missing.length ? `<div class="tip">Не хватает: ${missing.join(', ')}. Допишите в рассказ или поправьте в анкете.</div>` : ''}
    ${(o.questions || []).length ? `<div class="hint"><b>Уточните, чтобы меню было точнее:</b><ul>${o.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
    <button class="btn block" id="apply">✅ Применить и составить меню</button>
    <div class="row"><a class="btn gray" href="#/profile" id="edit">✏️ Проверить анкету</a><button class="btn gray" id="ask">💬 Советы ИИ</button></div>`;
  const apply = () => saveProfile(Object.assign(profile(), p));
  $('#apply').onclick = () => { apply(); location.hash = filled(p) ? '#/menu' : '#/profile'; };
  $('#edit').onclick = apply;
  $('#ask').onclick = () => { apply(); sessionStorage.setItem('ask', 'Дай мне персональные рекомендации по питанию с учётом моего рассказа и анкеты: что можно, что ограничить, примерный рацион в мой бюджет.' + (p.want ? ' Моя цель: ' + p.want : '')); location.hash = '#/ai'; };
}

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  (views[parts[0]] || views.home)(parts[1], parts[2]);
  window.scrollTo(0, 0);
}
$('#back').onclick = () => history.length > 1 ? history.back() : (location.hash = '#/');
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

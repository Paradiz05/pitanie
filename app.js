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
const READY = window.READY || [];
const STYLE = {cook: ['👩‍🍳', 'В основном готовлю сам(а)', 'Дешевле всего и полный контроль: сколько соли, масла и сахара в еде.'], mix: ['🥗', 'Смешанно: что-то готовлю, что-то покупаю', 'Простая база дома за 20-30 минут плюс полезная готовая еда.'], ready: ['🛍', 'В основном покупаю готовое', 'Минимум времени у плиты: учимся правильно выбирать готовую еду.']};
const TIMES = [[15, 'до 15 минут'], [30, '15-30 минут'], [60, 'час и больше']];
const LUNCH = {home: 'Дома', box: 'На работе или учёбе - беру с собой', cafe: 'В столовой или кафе'};
const food = Object.fromEntries(FOODS.map(f => [f.id, f]));
const cond = Object.fromEntries(CONDS.map(c => [c.id, c]));
const dish = Object.fromEntries(DISHES.map(d => [d.id, d]));
const rub = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';
const r0 = n => Math.round(n);
const ACT = [[1.2, 'Почти не двигаюсь (сидячая работа)'], [1.375, 'Лёгкая (прогулки, 1-3 тренировки в неделю)'], [1.55, 'Средняя (3-5 тренировок в неделю)'], [1.725, 'Высокая (тяжёлый труд или спорт каждый день)']];
const PER = {day: ['день', 1], week: ['неделю', 7], month: ['месяц', 30]};
const TYPE = {b: 'Завтрак', s: 'Перекус', soup: 'Суп', m: 'Основное блюдо'};
const COOK = {boil: ['Варка', 25], steam: ['На пару', 20], bake: ['Запекание', 40], stew: ['Тушение', 45], none: ['Без варки', 10], raw: ['Без варки', 10]};

const DEF_PROFILE = {sex: '', age: '', height: '', weight: '', act: 1.375, goal: 'auto', conds: [], allergies: [], city: 'Москва', budget: '', per: 'day', people: 1, meds: [], story: '', want: '', style: '', cookTime: 30, batch: false, lunch: 'home'};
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
function bmiInfo(p) {
  const w = +p.weight, h = +p.height / 100, a = +p.age;
  if (!(w >= 20 && w <= 400 && h >= 1 && h <= 2.5)) return null;
  const bmi = w / h / h, old = a >= 65, kid = a > 0 && a < 18, conds = p.conds || [], preg = conds.includes('pregnancy');
  const [lo, hi] = old ? [22, 27] : [20, 25];
  let cat = bmi < 18.5 ? 'дефицит массы тела' : bmi < 25 ? 'норма' : bmi < 30 ? 'избыточный вес' : bmi < 35 ? 'ожирение I степени' : bmi < 40 ? 'ожирение II степени' : 'ожирение III степени';
  let cls = bmi < 18.5 ? 'lo' : bmi < 25 ? 'ok' : bmi < 35 ? 'hi' : 'crit';
  if (old && bmi >= 18.5 && bmi < lo) { cat = 'ниже оптимума для 65+ лет'; cls = 'lo'; }
  else if (!old && bmi >= 18.5 && bmi < lo) cat = 'нижняя граница нормы';
  else if (old && bmi >= 25 && bmi < hi) { cat = 'оптимум для 65+ лет'; cls = 'ok'; }
  if (kid) { cat = 'оценивает педиатр'; cls = 'unk'; }
  const wr = [Math.ceil(lo * h * h), Math.floor((hi - 0.1) * h * h)];
  const say = kid ? 'У детей и подростков вес оценивают по таблицам ВОЗ для возраста и пола - покажите рост и вес педиатру.'
    : preg ? 'При беременности вес не снижают. Сколько можно прибавить, подскажет врач по весу до беременности.'
    : cls === 'ok' && bmi < lo ? 'Вес в пределах нормы ВОЗ, но у её нижней границы. Худеть не нужно, лучше держать вес или немного прибавить: меньше всего рисков для здоровья при ИМТ 20-25. Если вес падает без причины - покажитесь врачу.'
    : cls === 'ok' ? 'Вес подходит к росту.'
    : cls === 'lo' ? 'Вес ниже нормы для вашего роста. Худеть не нужно: стоит добавить калорий' + (conds.includes('ckd35') ? ', а белок - не больше нормы, которую назначил врач при болезни почек.' : ' и белка.') + ' Если вес падает без причины - покажитесь врачу.'
    : 'Вес выше нормы для вашего роста. Снижение даже на 5-10% веса уже улучшает сахар, давление и холестерин. Худеть лучше плавно: 0,5-1 кг в неделю.' + (cls === 'crit' ? ' При ИМТ 35 и выше стоит вместе с врачом составить план снижения веса.' : '');
  const notes = [];
  if (old) notes.push('После 65 лет лучший ИМТ - 22-27: небольшой запас веса защищает от слабости и потери мышц.');
  else if (!kid && !preg) notes.push(`Норма ИМТ по ВОЗ - 18,5-24,9 (${Math.ceil(18.5 * h * h)}-${Math.floor(24.9 * h * h)} кг при вашем росте). Но в самом крупном исследовании (10 млн человек, Lancet 2016) меньше всего рисков для здоровья было при ИМТ 20-25, поэтому здоровый вес показан по этим границам. Источники: ${srcLink('who_obes')}, ${srcLink('bmi_gbmc')}.`);
  notes.push('ИМТ - ориентир, а не диагноз: он не отличает мышцы от жира. Измерьте ещё талию: риск для сердца и сахара выше, если она больше 80 см у женщин и 94 см у мужчин.');
  return {bmi, cat, cls, lo, hi, wr, say, notes, old, preg, kid, wrOk: !kid && !preg};
}
function bmiHtml(p) {
  const b = bmiInfo(p);
  if (!b) return '<div class="bmi"><b>ИМТ</b> - индекс массы тела. Введите рост и вес - сразу покажем, подходит ли вес к росту.</div>';
  const pos = Math.min(98, Math.max(2, (b.bmi - 15) / 25 * 100)), mark = [[15, 0], ['18,5', 14], [25, 40], [30, 60], [40, 100]];
  return `<div class="bmi ${b.cls}"><div class="bmi-top"><b>ИМТ ${b.bmi.toFixed(1).replace('.', ',')}</b><span class="badge ${b.cls}">${b.cat}</span></div>
    ${b.kid ? '' : `<div class="bmi-scale"><i style="left:${pos}%"></i></div><div class="bmi-lbl">${mark.map(m => `<span style="left:${m[1]}%">${m[0]}</span>`).join('')}</div>`}
    <p>${b.say}</p>${!b.wrOk ? '' : `<p>Здоровый вес при росте ${esc(p.height)} см: <b>${b.wr[0]}-${b.wr[1]} кг</b>${b.old ? ' (для 65+ лет)' : ''}.</p>`}
    ${b.notes.map(n => `<p class="small muted">${n}</p>`).join('')}</div>`;
}
function bmiText(p) {
  const b = bmiInfo(p);
  if (!b) return '';
  return `ИМТ ${b.bmi.toFixed(1).replace('.', ',')} (${b.cat})` + (b.kid ? '; до 18 лет ИМТ взрослых не применяют' : b.preg ? '; при беременности обычный диапазон веса не применяют, прибавку оценивает врач' : `; здоровый вес для роста ${b.wr[0]}-${b.wr[1]} кг (ИМТ ${String(b.lo).replace('.', ',')}-${String(+(b.hi - 0.1).toFixed(1)).replace('.', ',')})`) + (b.old ? '; возраст 65+: оптимум ИМТ 22-27, худеть только медленно и с сохранением мышц' : '') + (b.preg ? '; беременность: вес не снижать' : '');
}

function calc(p) {
  const w = +p.weight, h = +p.height, a = +p.age, cs = p.conds.map(id => cond[id]).filter(Boolean);
  const bmi = w / (h / 100) ** 2;
  const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'm' ? 5 : -161);
  const tdee = bmr * (+p.act || 1.375);
  const refW = bmi > 30 ? 25 * (h / 100) ** 2 : bmi < 18.5 ? w : w;
  const preg = cs.some(c => c.preg), lact = cs.some(c => c.lact);
  let goal = p.goal;
  if (goal === 'auto') goal = preg || lact || a < 18 ? 'keep' : (bmi < 18.5 || cs.some(c => c.gain)) ? 'gain' : (bmi >= 25 && !(a >= 65 && bmi < 27) && !cs.some(c => c.kcalKg) && (cs.some(c => c.loss) || bmi >= 27 || cs.length === 0 || cs.every(c => c.id === 'healthy' || c.id === 'immunity'))) ? 'lose' : 'keep';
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
  const bmiCat = (bmiInfo(p) || {}).cat || '';
  return {bmi, bmiCat, bmr, tdee, kcal: Math.round(kcal / 10) * 10, prot, protK, fat, carb, na, salt: na * 2.54 / 1000, fiber, meals, goal, warns, cs, refW, protCap};
}

function rules(p) {
  const cs = p.conds.map(id => cond[id]).filter(Boolean);
  const ex = new Set(cs.flatMap(c => c.ex || []));
  const exA = new Set(cs.flatMap(c => c.exA || []));
  p.allergies.forEach(a => a === 'lactose_a' ? ex.add('lactose') : exA.add(a));
  const lim = {};
  cs.forEach(c => Object.entries(c.lim || {}).forEach(([t, n]) => { lim[t] = Math.min(lim[t] ?? 99, n); }));
  const labs = labFlags(p), labEx = new Set(labs.flatMap(f => f.ex || [])), pref = new Set(cs.flatMap(c => c.pref || []));
  labs.forEach(f => { labEx.forEach(t => ex.add(t)); Object.entries(f.lim || {}).forEach(([t, n]) => { lim[t] = Math.min(lim[t] ?? 99, n); }); (f.pref || []).forEach(t => pref.add(t)); });
  Object.keys(lim).forEach(t => { if (lim[t] === 0) ex.add(t); });
  return {ex, exA, lim, labs, labEx, pref, soft: cs.some(c => c.soft), noFry: cs.some(c => c.noFry), noRaw: cs.some(c => c.noRaw)};
}
const NW = '(?:^|[^а-яё])', NE = '(?![а-яё])';
const LBL_ALG = {milk: /молок|молоч|сливк|сливоч|сыворот|казеин|лактоз|творог|(?:^|[^а-яё])сыр(?:а|ы|ом|ный|ная|ное)?(?![а-яё])/, lactose_a: /лактоз|молок|сыворот/, egg: /яйц|яичн|меланж/,
  fish: /рыб|анчоус|лосос|тунц|тунец|треск|сельд/, gluten: /пшени|ржан|(?:^|[^а-яё])рож|ячмен|овс|овёс|глютен|клейковин|солод|манн/, nuts: /орех|миндал|фундук|кешью|фисташ|пекан|макадами/,
  peanut: /арахис/, citrus: /апельсин|лимон(?!н)|мандарин|грейпфрут|лайм|цитрус/, honey: /(?:^|[^а-яё])м[её]д(?![а-яё])|медов/, cocoa: /какао|шоколад/, tomato: /томат|помидор|кетчуп/,
  celery: /сельдер|петрушк|укроп/, birch: /яблок|груш|морков|миндал/, soy: /(?:^|[^а-яё])со[яиеюй](?![а-яё])|соев/, sesame: /кунжут|тахин/};
function labelCheck(text, p) {
  const t = ' ' + text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ') + ' ', R = rules(p), out = [];
  const i0 = t.search(/состав/), i1 = t.search(/пищев\S* ценност|энергетическ|хранить|годен/);
  const comp = i0 >= 0 ? t.slice(i0, i1 > i0 ? i1 : undefined) : t;
  const numAfter = re => { const m = t.match(new RegExp(re + '[^0-9]{0,15}?(\\d+(?:[.,]\\d+)?)\\s*г')); return m ? +m[1].replace(',', '.') : null; };
  const sat = numAfter('насыщенн[а-я]*\\s*жир[а-я]*'), tf = t.replace(/насыщенн[а-я]*\s*жир[а-я]*[^0-9]{0,15}\d+(?:[.,]\d+)?\s*г/g, ' ');
  const fatM = tf.match(/(?:^|[^а-я])жир(?:ы|ов)?(?![а-я])[^0-9]{0,15}?(\d+(?:[.,]\d+)?)\s*г/), fat = fatM ? +fatM[1].replace(',', '.') : null;
  const sug = numAfter('сахар(?:а|ов|ы)?(?![а-я])'), salt = numAfter('сол[ьи](?![а-я])');
  const has = ids => p.conds.some(c => ids.includes(c)), kid = has(['ckd35', 'dialysis']);
  const tr = (t.match(/(?:может содержать|следы)[^.]*/g) || []).join(' '), compA = comp.replace(/(?:может содержать|следы)[^.]*/g, ' '), aName = a => (window.ALLERGENS.find(x => x[0] === a) || [a, a])[1].toLowerCase();
  (p.allergies || []).forEach(a => { const re = LBL_ALG[a]; if (!re) return; if (re.test(compA)) out.push(['no', `Есть аллерген из анкеты: ${aName(a)}.`, '']); else if (re.test(tr)) out.push(['lim', `Производитель предупреждает: может содержать следы - ${aName(a)}. При сильной аллергии лучше не брать.`, '']); });
  const lvl = (v, lo, hi) => v > hi ? 'no' : v <= lo ? 'ok' : 'lim', word = {no: 'много', lim: 'средне', ok: 'мало'};
  const nums = [[salt, 'Соль', 0.3, 1.5, cs => cs.some(c => cond[c]?.na)], [sug, 'Сахар', 5, 22.5, cs => cs.some(c => ['t1dm', 't2dm', 'prediabetes', 'hypertg'].includes(c))],
    [fat, 'Жиры', 3, 17.5, () => false], [sat, 'Насыщенные жиры', 1.5, 5, cs => cs.some(c => ['dyslipidemia', 'ihd', 'hypertg'].includes(c))]];
  const perServ = /порци/.test(t) && !/100\s*-?\s*(?:г|мл)/.test(t);
  if (perServ && nums.some(x => x[0] != null)) out.push(['lim', 'Цифры, похоже, указаны на порцию, а не на 100 г. Оценку «много / мало» не делаю - найдите на упаковке значения на 100 г.', 'nhs_labels']);
  nums.forEach(([v, n, lo, hi, imp]) => { if (v == null || perServ) return; const l = lvl(v, lo, hi); out.push([l, `${n}: ${String(v).replace('.', ',')} г на 100 г - ${word[l]}${l !== 'ok' && imp(p.conds) ? '. При ваших болезнях это особенно важно' : ''}.`, 'nhs_labels']); });
  if ((sug == null || perServ) && has(['t1dm', 't2dm', 'prediabetes']) && new RegExp(NW + 'сахар(?!озамен)' + NE + '|глюкоз|фруктоз|декстроз|паток|сироп|мальтодекстрин|инвертн').test(comp)) out.push(['lim', 'В составе есть сахар или сиропы. При диабете выбирайте продукты без добавленного сахара.', 'ada26']);
  if ((kid || R.labEx.has('high_phosphorus')) && /(?:^|[^0-9])[еe]\s?-?\s?(?:338|339|340|341|343|450|451|452)(?![0-9])|фосфат|фосфорн/.test(comp)) out.push(['no', 'Есть фосфаты (Е338-Е343, Е450-Е452). Фосфор из них усваивается лучше, чем из обычной еды. При болезни почек или высоком фосфоре лучше выбрать продукт без них.', 'kdoqi20']);
  if ((kid || R.labEx.has('high_potassium') || (p.meds || []).includes('acei')) && /хлорид калия|калия хлорид|калий хлористый|(?:^|[^0-9])[еe]\s?-?\s?508(?![0-9])/.test(comp)) out.push(['no', 'Есть хлорид калия (Е508) - его кладут в соль с пониженным натрием. При болезни почек, высоком калии или лекарствах, повышающих калий, без согласия врача лучше не брать.', kid ? 'kdoqi20' : 'nhs_spiro']);
  if ((p.meds || []).some(m => ['statin_g', 'ccb'].includes(m)) && /грейпфрут/.test(comp)) out.push(['no', 'Есть грейпфрут - он не сочетается с вашими лекарствами (статины или лекарства от давления).', 'fda_grapefruit']);
  return out;
}
const mstGet = () => { const m = store.get('mst', null); return m && Number.isInteger(+m.score) && +m.score >= 0 && +m.score <= 5 && /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? {date: m.date, score: +m.score} : null; };
function labFlags(p) {
  if (store.get('labsOff', false)) return [];
  const last = {}, since = addDays(isoDay(), -365);
  labRecs().forEach(rec => rec.date >= since && (rec.items || []).forEach(it => { if (it.t && !last[it.t] && num(it.v) != null) last[it.t] = [it, rec.date]; }));
  const st = id => last[id] ? labEval(last[id][0], p).st : '', has = ids => p.conds.some(c => ids.includes(c)), out = [];
  const add = (ids, s, txt, r, src) => { const id = ids.find(i => st(i) === s); if (id) out.push(Object.assign({id, date: last[id][1], txt, src}, r)); };
  add(['k'], 'hi', 'калий выше нормы - продукты с большим калием в меню не включаем', {ex: ['high_potassium']}, 'kdoqi20');
  add(['phos'], 'hi', 'фосфор выше нормы - продукты с большим фосфором в меню не включаем', {ex: ['high_phosphorus']}, 'kdoqi20');
  if (!has(['t1dm', 't2dm', 'prediabetes'])) add(['hba1c'], 'hi', 'гликированный гемоглобин выше нормы - меньше быстрых углеводов, как при предиабете', {lim: cond.prediabetes.lim}, 'ada26');
  if (!has(['dyslipidemia'])) add(['ldl', 'chol'], 'hi', 'холестерин выше нормы - реже насыщенные жиры и красное мясо', {lim: cond.dyslipidemia.lim}, 'esc_lip');
  if (!has(['hypertg'])) add(['tg'], 'hi', 'триглицериды выше нормы - реже сладкое, белая мука и насыщенные жиры', {lim: cond.hypertg.lim}, 'esc_lip');
  if (!has(['ida'])) add(['ferr', 'hb'], 'lo', 'железо или гемоглобин ниже нормы - чаще блюда с железом (мясо, печень, бобовые); причину выясняет врач', {pref: ['iron', 'red_meat', 'legume']}, 'iron');
  return out;
}
function dishBlock(d, R) {
  for (const [id] of d.ing) { const f = food[id]; if ((f.a || []).some(x => R.exA.has(x))) return f.n + ' - аллерген/непереносимость'; }
  if (R.soft && !d.soft) return 'нужна щадящая (мягкая) пища';
  if (R.noFry && /обжар|жарить|жарен/i.test(d.r)) return 'жареное не рекомендуется';
  if (R.noRaw && (d.raw || d.ing.some(([id]) => id === 'cucumber') || d.c === 'raw' || (d.c === 'none' && d.ing.some(([id]) => (food[id].t || []).some(t => t === 'veg' || t === 'fruit'))))) return 'сырые овощи и фрукты не рекомендуются';
  for (const [id] of d.ing) {
    const f = food[id];
    const t = (f.t || []).find(x => R.ex.has(x)); if (t) return f.n + (t === 'high_potassium' || t === 'high_phosphorus' ? ` - много ${t === 'high_potassium' ? 'калия' : 'фосфора'}: в автоматическое меню не включаем, можно ли и сколько - решает врач по анализам` : ' - не рекомендуется при ваших состояниях');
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
  const nolike = new Set(store.get('nolike', []));
  Object.keys(pool).forEach(t => { const f = pool[t].filter(d => !nolike.has(d.id)); if (f.length || t === 'soup' || t === 's') pool[t] = f; });
  if (!pool.soup.length) pool.soup = pool.m;
  const notes = R.labs.map(f => `🧪 По анализу от ${dateRu(f.date)}: ${f.txt}. Покажите анализ врачу.`), overTags = new Set();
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
        const tMax = p.style === 'ready' || +p.cookTime <= 15 ? 20 : p.style === 'mix' || +p.cookTime <= 30 ? 35 : 999;
        s -= Math.max(0, cookTime(d) - tMax) / 8;
        const n0 = nutr(d), k = kOf(n0);
        s -= Math.max(0, c.kcal * share - n0.kcal * k) / 25;
        if (c.protCap) s -= Math.max(0, n0.p * k - c.protCap * share) * 6;
        else s -= (Math.max(0, n0.p * k - 2 * c.prot * share) + Math.max(0, c.prot * share - n0.p * k)) * 2;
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
  if (d.ing.some(([id]) => id === 'barley')) t += 30;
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
  if (filled(p) && waterInfo(p)) parts.push('Вода: ' + waterInfo(p).t + ' ' + waterInfo(p).src.map(k => '[src:' + k + ']').join(' '));
  if (filled(p)) parts.push('Суточные нормы витаминов и минералов (NIH ODS) [src:ods]: ' + nutrList(p).map(x => x.n + ' ' + x.v).join('; '));
  const ms = mstGet(); if (ms) parts.push(`Проверка на недоедание (тест MST) от ${dateRu(ms.date)}: ${ms.score} из 5 - ${ms.score >= 2 ? 'есть риск недоедания' : 'риска нет'} [src:mst]`);
  const lf = labFlags(p); if (lf.length) parts.push('Меню учитывает последние анализы: ' + lf.map(f => f.txt + ' [src:' + f.src + ']').join('; '));
  if (medsText(p)) parts.push('Принимает лекарства (учитывай сочетание с едой):\n' + medsText(p));
  if (diaryText()) parts.push('Дневник самоконтроля за 14 дней: ' + diaryText());
  if (p.story) parts.push('Жалобы своими словами: ' + p.story);
  if (p.want) parts.push('Чего хочет: ' + p.want);
  if (STYLE[p.style]) parts.push(`Как удобно питаться: ${STYLE[p.style][1]}; на готовку в день: ${(TIMES.find(t => t[0] == p.cookTime) || TIMES[1])[1]}; обед: ${LUNCH[p.lunch] || LUNCH.home}${p.batch ? '; готов(а) готовить заранее на 2-3 дня' : ''}`);
  if (filled(p)) { const c = calc(p); parts.push('Индекс массы тела: ' + bmiText(p)); parts.push(`Цель по весу: ${{lose: 'снижение', keep: 'поддержание', gain: 'набор'}[c.goal]}. Расчёт: норма ${c.kcal} ккал, белок ${r0(c.prot)} г (${c.protK.toFixed(1)} г/кг), жиры ${r0(c.fat)} г, углеводы ${r0(c.carb)} г, соль до ${c.salt.toFixed(1).replace('.', ',')} г, клетчатка от ${c.fiber} г`); }
  return parts.join('\n');
}
function knowledge(p) {
  const mine = new Set(p.conds);
  const line = c => `### ${c.n} [${c.id}] - ${c.diet}, ${c.table}\n` + (c.tips || []).map(t => `- ${t[0]} [src:${t[1]}]${t[2] === 'weak' ? ' (этот совет: мало данных)' : ''}`).join('\n') + `\n- Избегать: ${c.avoid}` + (c.warn ? `\n- Важно: ${c.warn}` : '');
  const first = CONDS.filter(c => mine.has(c.id)), rest = CONDS.filter(c => !mine.has(c.id));
  return first.concat(rest).map(line).join('\n\n');
}
function systemChat(p, refs = [], q = '') {
  const mt = mineText(q), healthyOnly = !p.conds.some(id => cond[id] && cond[id].g !== 'Общее');
  return `Ты - ИИ-помощник приложения «${APP_NAME}» по здоровому и лечебному питанию. Отвечаешь как опытный врач-диетолог, но простым языком, коротко, по-русски, в Markdown.

ПРАВИЛА:
1. Отвечай только на основе доказательной медицины: (а) клинические рекомендации, руководства и обзоры Cochrane из базы знаний ниже; (б) статьи PubMed и Cochrane, найденные сейчас по вопросу (раздел «НАЙДЕННЫЕ ИССЛЕДОВАНИЯ»). Приоритет: клинические рекомендации и обзоры Cochrane, затем мета-анализы и систематические обзоры. Найденную статью используй, только если она прямо относится к вопросу.
2. Каждое медицинское утверждение помечай ключом источника в квадратных скобках, например [src:ada26] или [pm12345678]. Используй ТОЛЬКО ключи из списков ниже. Не выдумывай исследования, цифры и ключи.
3. Не пиши в ответе адреса сайтов и названия статей - список источников человек откроет отдельной кнопкой. В тексте оставляй только ключи в квадратных скобках.
4. Если доказательства слабые или противоречивые - так и скажи простыми словами («исследований мало», «данные противоречивы»). Если ни в базе, ни в найденных исследованиях ответа нет - скажи «точных научных данных у меня нет» и дай общий безопасный совет без ключа или посоветуй врача.
5. Не ставь диагнозы и не назначай и не отменяй лекарства. При опасных симптомах (кровь в стуле или рвоте, боль в груди, сильная боль в животе, резкое похудение, обморок, высокая температура более 3 дней, сахар выше 15 ммоль/л) - первой строкой посоветуй срочно обратиться к врачу или вызвать 103.
6. Питание только халяль: никакой свинины, алкоголя (в том числе в рецептах), свиного желатина и крови; мясо и птица - с маркировкой «халяль».
7. Учитывай анкету человека: болезни, аллергии, бюджет, город и как ему удобно питаться (готовит сам, покупает готовое или смешанно). Если ограничения разных болезней противоречат друг другу - скажи об этом и посоветуй согласовать с врачом.
8. Предлагай сначала самые бюджетные продукты.
9. Ничего не придумывай от себя: только то, что есть в базе знаний и найденных исследованиях. После ответа ты сам проверишь его на ошибки.
10. Учитывай ИМТ из анкеты, но помни: ИМТ - ориентир, а не диагноз. При избыточном весе и ожирении советуй плавное снижение: 5-10% веса за 6 месяцев, 0,5-1 кг в неделю, без голодания [src:obes_aha]. При дефиците массы не советуй худеть: больше калорий и белка, а при потере веса без причины - к врачу. После 65 лет оптимум ИМТ 22-27: худеть только медленно, сохраняя белок и мышцы [src:geri_espen]. При беременности и до 18 лет вес оценивает только врач.
11. Говори, насколько сильны доказательства, простыми словами: «доказано надёжно» (клинические рекомендации, систематические обзоры, метаанализы), «есть одно крупное исследование», «данных мало, пока не доказано». Методы с малым количеством данных не советуй как лечение.
12. Материалы пользователя (ключи [my_...]) добавил сам человек, приложение их не проверяло. Используй их, помечай ключом и словами «по вашему материалу». Если материал противоречит клиническим рекомендациям, прямо скажи об этом и следуй рекомендациям.
13. В конце коротко: «Это не замена консультации врача».

АНКЕТА ЧЕЛОВЕКА:
${profileText(p)}

НАЙДЕННЫЕ ИССЛЕДОВАНИЯ (PubMed и Cochrane, поиск по вопросу):
${refs.length ? refs.map(r => `[pm${r.pmid}] ${r.type}, ${r.y}, ${r.j}. ${r.t}\nВыводы авторов: ${r.abs || 'аннотации нет'}`).join('\n\n') : 'Поиск не дал результатов.'}

БАЗА ЗНАНИЙ (болезни и рекомендации):
${knowledge(p)}
${healthyOnly && window.HEALTHY ? '\nЗДОРОВОЕ ПИТАНИЕ ДЛЯ ЛЮДЕЙ БЕЗ ХРОНИЧЕСКИХ БОЛЕЗНЕЙ:\n' + HEALTHY.topics.flatMap(t => t.cards).concat(HEALTHY.ages.map(a => [a.n, a.t, a.s])).map(c => `- ${c[0]}: ${c[1]} [src:${c[2]}]`).join('\n') + '\n' : ''}${mt ? '\nМАТЕРИАЛЫ ПОЛЬЗОВАТЕЛЯ (добавлены самим человеком, не проверены):\n' + mt + '\n' : ''}
СПИСОК ИСТОЧНИКОВ БАЗЫ (ключ: название):
${Object.entries(SRC).filter(([k]) => !/^my_/.test(k)).map(([k, v]) => k + ': ' + v.t + ' (' + LV[lvOf(k)][1] + ')').join('\n')}`;
}
function withSources(text, refs = {}) {
  const used = [], ok = k => SRC[k] || refs[k];
  const norm = text.replace(/\[\s*(?:pmid|pm)\s*:?\s*(\d{5,9})\s*\]/gi, '[pm$1]');
  let out = norm.replace(/\[(?:src:\s*)?([a-z0-9_]+(?:\s*[,;]\s*(?:src:\s*)?[a-z0-9_]+)*)\]/gi, (m, list) => {
    const ks = list.split(/\s*[,;]\s*/).map(k => k.replace(/^src:\s*/i, '')).map(k => ok(k) ? k : k.toLowerCase()).filter(ok);
    if (!ks.length) return /src:|^\[pm\d/i.test(m) ? '' : m;
    return ks.map(k => { if (!used.includes(k)) used.push(k); return `<sup>[${used.indexOf(k) + 1}]</sup>`; }).join('');
  });
  return {html: md(out).replace(/&lt;sup&gt;\[(\d+)\]&lt;\/sup&gt;/g, '<sup class="ref">[$1]</sup>'), used};
}
const srcType = k => /Cochrane/.test(SRC[k].t) ? 'Обзор Cochrane' : /^ВОЗ|WHO/.test(SRC[k].t) ? 'ВОЗ' : /Минздрав|РФ|Росс/.test(SRC[k].t) ? 'Клинические рекомендации РФ' : 'Рекомендации / руководство';
const LV = {sr: ['🟢', 'сильные доказательства', 'Систематический обзор или метаанализ многих исследований'], gl: ['🟢', 'клиническая рекомендация', 'Вывод экспертов по всем исследованиям'], rct: ['🟡', 'одно крупное исследование', 'Надёжное исследование, но одно'], ref: ['🔵', 'справочник', 'Официальный справочник или инструкция'], weak: ['🟠', 'мало данных', 'Исследований мало или они противоречат друг другу'], mine: ['⚪', 'ваш материал', 'Добавлен вами, приложение его не проверяло']};
const lvOf = (k, w) => w === 'weak' ? 'weak' : /^my_/.test(k) ? 'mine' : /^co_/.test(k) || /Cochrane|метаанализ/i.test((SRC[k] || {}).t || '') ? 'sr' : ['predimed', 'dash', 'direct', 'borghi'].includes(k) ? 'rct' : /^(nhs_|medline|fda_|ods|usda|niddk_|hsph_)/.test(k) ? 'ref' : 'gl';
const lvRef = t => /обзор|мета/i.test(t || '') ? 'sr' : /рекоменд|guideline/i.test(t || '') ? 'gl' : /РКИ|рандом/i.test(t || '') ? 'rct' : 'weak';
const lvSpan = l => `<span class="lv lv-${l}" title="${esc(LV[l][2])}">${LV[l][0]} ${LV[l][1]}</span>`;
const flagBtn = '<button class="flag" data-flag type="button" title="Сообщить, что совет неточный" aria-label="Совет неточный">⚑</button>';
const srcTag = (k, w) => SRC[k] ? `${lvSpan(lvOf(k, w))} ${srcLink(k)} ${flagBtn}` : flagBtn;
const ISSUES = 'https://github.com/Paradiz05/pitanie/issues/new', cut = (t, n) => Array.from(t).slice(0, n).join('');
function openFlag(txt) {
  const d = document.createElement('dialog'); d.className = 'dlg';
  d.innerHTML = `<h2>⚑ Совет неточный?</h2><label>Текст совета (уберите личные данные, если они есть)<textarea id="flt">${esc(txt)}</textarea></label>
    <label>Что не так? Если знаете - дайте ссылку на источник.<textarea id="flc" placeholder="Например: в рекомендации 2025 года норма другая"></textarea></label>
    <div class="row"><button class="btn" id="flgh">Отправить разработчику</button><button class="btn gray" id="flsh">📤 Поделиться</button></div>
    <p class="small muted">«Отправить разработчику» откроет GitHub (нужен бесплатный аккаунт). Отправляется только текст из окна выше: проверьте, нет ли в нём названия вашей болезни или других личных данных. Можно и просто переслать текст через «Поделиться».</p>
    <button class="btn gray block" id="flx">Закрыть</button>`;
  document.body.appendChild(d); d.showModal ? d.showModal() : d.setAttribute('open', '');
  const close = () => { d.close && d.close(); d.remove(); };
  const body = () => `Совет:\n> ${$('#flt').value.trim().replace(/\n/g, '\n> ')}\n\nЧто не так:\n${$('#flc').value.trim() || '-'}\n\nСтраница: ${location.hash || '#/'}`;
  const keep = () => { const f = store.get('flags', []); f.push({d: isoDay(), txt: $('#flt').value.trim(), c: $('#flc').value.trim()}); store.set('flags', f.slice(-50)); };
  $('#flgh').onclick = () => { keep(); window.open(`${ISSUES}?title=${encodeURIComponent('Неточный совет: ' + cut($('#flt').value.trim(), 70))}&body=${encodeURIComponent(cut(body(), 6000))}`, '_blank', 'noopener'); close(); };
  $('#flsh').onclick = () => { keep(); shareText('Неточный совет в ЕдаЛечит', body()); close(); };
  $('#flx').onclick = close; d.addEventListener('cancel', close);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-flag]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  let box = b.closest('li, .why, .tip, .okbox, .warn, .lcard, .msg, .card, p, details, section') || b.parentElement;
  const cl = box.cloneNode(true); if (cl.classList.contains('why')) cl.querySelectorAll(':scope > b').forEach(e => e.remove());
  box = cl; document.body.appendChild(cl); const it = cl.innerText; cl.remove();
  openFlag(it.replace(/⚑/g, '').replace(/(?:🟢|🟡|🔵|🟠|⚪) (сильные доказательства|клиническая рекомендация|одно крупное исследование|справочник|мало данных|ваш материал)/gu, '').replace(/\s+\n/g, '\n').trim().slice(0, 800).replace(/[\uD800-\uDBFF]$/, ''));
});
const MINE_KIND = {gl: 'Клиническая рекомендация', art: 'Научная статья', doc: 'Рекомендация моего врача', other: 'Другое'};
const mineAll = () => store.get('mine', []), MINE_MAX = 150000;
function syncMine() {
  Object.keys(SRC).filter(k => /^my_/.test(k)).forEach(k => delete SRC[k]);
  mineAll().forEach(m => { SRC['my_' + m.id] = {t: 'Ваш материал: ' + m.t + ' (' + MINE_KIND[m.kind] + ')', u: m.u || '#/mine'}; });
}
function mineText(q) {
  const ms = mineAll().filter(m => m.on !== false && m.txt); if (!ms.length) return '';
  const words = s => new Set((s.toLowerCase().match(/[а-яёa-z0-9]{4,}/g) || []).map(w => w.slice(0, 5)));
  const qw = words(q || '');
  const pars = t => t.split(/\n\s*\n/).flatMap(par => par.length <= 900 ? [par] : par.match(/[^]{1,900}(?=\s|$)|[^]{1,900}/g));
  const chunks = ms.flatMap(m => pars(m.txt).reduce((a, par) => { const l = a[a.length - 1]; if (l && l.length + par.length < 900) a[a.length - 1] = l + '\n' + par; else a.push(par); return a; }, []).map((t, i) => ({m, i, t, s: [...words(t)].filter(w => qw.has(w)).length})));
  let n = 0;
  const pick = chunks.filter(c => c.s > 0).sort((a, b) => b.s - a.s).filter(c => (n += c.t.length) <= 6000);
  if (!pick.length) return '';
  pick.sort((a, b) => a.m.id === b.m.id ? a.i - b.i : 0);
  return pick.map(c => `[my_${c.m.id}] «${c.m.t}» (${MINE_KIND[c.m.kind]}): ${c.t}`).join('\n\n');
}
let pdfP = null;
function pdfText(file, onp) {
  const load = (src, sri) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.integrity = sri; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => no(new Error('Не удалось загрузить чтение PDF. Проверьте интернет.')); document.head.appendChild(s); });
  const base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
  pdfP = pdfP || load(base + 'pdf.worker.min.js', 'sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2').then(() => load(base + 'pdf.min.js', 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e')).catch(e => { pdfP = null; throw e; });
  return pdfP.then(async () => {
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
    const doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false}).promise, out = [];
    const pages = Math.min(doc.numPages, 200);
    for (let i = 1; i <= pages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); out.push(tc.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('')); onp && onp(r0(i / pages * 100)); }
    if (doc.numPages > pages) out.push(`[Прочитаны первые ${pages} страниц из ${doc.numPages}]`);
    return out.join('\n\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  });
}
function srcItem(k, refs) {
  const r = refs[k];
  if (r) return `<li>${lvSpan(lvRef(r.type))} <span class="badge ev">${esc(r.type)}</span> <a href="${esc(r.u)}" target="_blank" rel="noopener">${esc(r.t)}</a> <span class="muted">${esc(r.j)}, ${esc(r.y)} · PMID ${esc(r.pmid)}</span></li>`;
  return `<li>${lvSpan(lvOf(k))} <span class="badge ev">${esc(srcType(k))}</span> ${srcLink(k)}</li>`;
}
function sourcesHtml(used, refs = {}) {
  if (!used.length) return '<div class="srcs muted">В этом ответе нет ссылок на источники - перепроверьте у врача.</div>';
  return `<details class="srcs"><summary>📚 Показать источники (${used.length})</summary><ol>${used.map(k => srcItem(k, refs)).join('')}</ol><div class="muted">Номер [1], [2] в тексте ответа - это номер источника в списке.</div></details>`;
}

// ---------- Поиск доказательств: PubMed и Cochrane ----------
const EU = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
function systemQuery(p) {
  return `Ты помогаешь найти научные доказательства в PubMed по вопросу о питании и здоровье. Верни ТОЛЬКО JSON без пояснений: {"medical": true или false, "query": "запрос на английском"}.
Если текущий вопрос - уточнение («а сколько?», «а при моей болезни?»), бери тему из предыдущих вопросов.
medical=false, если текущий вопрос не про здоровье, болезни или питание (приветствие, благодарность, вопрос о приложении).
query - 2-6 английских медицинских терминов (лучше MeSH) через пробел, без кавычек, скобок и AND/OR. Примеры: "hypertension sodium reduction diet", "type 2 diabetes low glycemic index diet", "gout diet purine".
Если вопрос про самого человека - учитывай его болезни: ${p.conds.map(id => cond[id]?.n).filter(Boolean).join('; ') || 'не указаны'}.`;
}
async function pubmed(query) {
  const base = `(${query}) AND english[la] AND 2005:3000[dp] NOT (animals[mh] NOT humans[mh])`;
  const terms = [[base + ' AND "Cochrane Database Syst Rev"[ta]', 3], [base + ' AND (guideline[pt] OR practice guideline[pt] OR meta-analysis[pt] OR systematic review[pt]) NOT "Cochrane Database Syst Rev"[ta]', 4]];
  const ids = [];
  for (const [term, n] of terms) {
    const r = await fetch(EU + 'esearch.fcgi?db=pubmed&retmode=json&sort=relevance&retmax=' + n + '&term=' + encodeURIComponent(term));
    ((await r.json()).esearchresult?.idlist || []).forEach(id => ids.includes(id) || ids.push(id));
  }
  if (!ids.length) return [];
  const xml = new DOMParser().parseFromString(await (await fetch(EU + 'efetch.fcgi?db=pubmed&retmode=xml&id=' + ids.join(','))).text(), 'text/xml');
  return [...xml.getElementsByTagName('PubmedArticle')].map(a => {
    const q = sel => a.querySelector(sel)?.textContent?.trim() || '';
    const pmid = q('MedlineCitation > PMID'), j = q('Journal > Title'), pts = [...a.querySelectorAll('PublicationType')].map(x => x.textContent);
    const type = /Cochrane/i.test(j) ? 'Обзор Cochrane' : pts.some(x => /Guideline/.test(x)) ? 'Клинические рекомендации' : pts.includes('Meta-Analysis') ? 'Мета-анализ' : 'Систематический обзор';
    const secs = [...a.querySelectorAll('Abstract AbstractText')].map(x => [x.getAttribute('Label') || '', x.textContent.trim()]);
    const main = secs.filter(([l]) => /CONCLU/i.test(l)).concat(secs.filter(([l]) => /RESULT/i.test(l)));
    const abs = (main.length ? main : secs).map(([l, t]) => (l ? l + ': ' : '') + t).join(' ');
    return {pmid, t: q('ArticleTitle'), j: q('Journal > ISOAbbreviation') || j, y: q('PubDate > Year') || q('PubDate > MedlineDate').slice(0, 4), type, abs: abs.slice(0, 1400), u: 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/'};
  }).filter(r => r.pmid && r.t).sort((x, y) => (y.type === 'Обзор Cochrane') - (x.type === 'Обзор Cochrane'));
}
async function findEvidence(text) {
  const out = await askAI(systemQuery(profile()), [{role: 'user', content: text}], true);
  const q = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  if (q.medical === false || q.medical === 'false' || !q.query) return {};
  const found = await pubmed(String(q.query).replace(/[()"[\]]/g, ' ').replace(/\b(AND|OR|NOT)\b/g, ' ').trim().slice(0, 150));
  return Object.fromEntries(found.map(r => ['pm' + r.pmid, r]));
}

function systemIntake() {
  return `Ты помогаешь заполнить анкету приложения по лечебному питанию по рассказу человека (он мог говорить голосом, в тексте возможны ошибки распознавания). Верни ТОЛЬКО JSON без пояснений и без Markdown, по схеме:
{"sex":"m"|"f"|null,"age":число|null,"height":см|null,"weight":кг|null,"activity":1.2|1.375|1.55|1.725|null,"city":"город из списка"|null,"budget":число рублей|null,"budget_period":"day"|"week"|"month"|null,"people":число|null,"goal":"lose"|"keep"|"gain"|"auto","conditions":["id"],"allergies":["id"],"style":"cook"|"mix"|"ready"|null,"cook_time":15|30|60|null,"want":"что хочет получить, кратко","summary":"кратко жалобы и ситуация","red_flags":["опасные симптомы, требующие срочного врача"],"questions":["2-4 уточняющих вопроса о том, чего не хватает"]}
Правила: conditions - только id из списка ниже, выбирай то, что человек назвал или явно описал (диагноз ставить нельзя: если жалобы похожи на болезнь, но диагноза нет - не добавляй, а задай вопрос). Если болезней нет - ["healthy"]. Бюджет «в день/в неделю/в месяц» - определи период. Город - только из списка, иначе null. style: cook - в основном готовит сам, ready - в основном покупает готовую еду, mix - и то и другое; cook_time - сколько минут в день готов готовить.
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
  if (/(покупа|бер)\S*.{0,15}готов|нет времени (на )?готов|не (умею|люблю|хочу) готов|столов|доставк/.test(low)) o.style = 'ready';
  else if (/(сам|сама)\S*.{0,10}готов|готовлю|люблю готовить/.test(low)) o.style = 'cook';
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
const NUTR = [
  ['Кальций', (p, t, g) => t ? 1300 : (p.age >= 71 || (p.sex === 'f' && p.age >= 51)) ? 1200 : 1000, 'мг', [['творог, кефир, сыр', 'milk'], ['сардины с косточками (консервы)', 'fish'], ['кунжут', 'sesame'], ['фасоль, капуста', '']]],
  ['Витамин D', p => p.age >= 71 ? '20 мкг (800 МЕ)' : '15 мкг (600 МЕ)', '', [['скумбрия, сельдь, сардины', 'fish'], ['яичный желток', 'egg']], 'Из еды набрать трудно. Нужен ли препарат и в какой дозе - решает врач по анализу.'],
  ['Железо', (p, t, g) => g === 'preg' ? 27 : g === 'lact' ? (t ? 10 : 9) : t ? (p.sex === 'f' ? 15 : 11) : (p.sex === 'f' && p.age < 51) ? 18 : 8, 'мг', [['говядина (халяль)', ''], ['говяжья печень', ['high_purine', 'vitA_high']], ['чечевица, фасоль + овощи с витамином C', ''], ['гречка', '']], 'Чай и кофе мешают усвоению железа - пейте их через 1-2 часа после еды.'],
  ['Витамин B12', (p, t, g) => g === 'preg' ? 2.6 : g === 'lact' ? 2.8 : 2.4, 'мкг', [['говядина (халяль)', ''], ['печень', ['high_purine', 'vitA_high']], ['рыба', 'fish'], ['яйца', 'egg'], ['молочные продукты', 'milk']], 'После 50 лет, при приёме метформина и без продуктов животного происхождения обсудите анализ B12 с врачом.'],
  ['Фолаты (витамин B9)', (p, t, g) => g === 'preg' ? 600 : g === 'lact' ? 500 : 400, 'мкг', [['чечевица, фасоль, нут', ''], ['зелень, шпинат', 'celery'], ['брокколи, капуста', '']], 'Женщинам, которые планируют беременность, фолиевую кислоту назначает врач.'],
  ['Магний', (p, t, g) => g === 'preg' ? (t ? 400 : p.age >= 31 ? 360 : 350) : t ? (p.sex === 'm' ? 410 : 360) : p.sex === 'm' ? (p.age >= 31 ? 420 : 400) : (p.age >= 31 ? 320 : 310), 'мг', [['гречка, пшено', ''], ['тыквенные семечки', ''], ['фасоль, нут', ''], ['овсянка', 'gluten']]],
  ['Йод', (p, t, g) => g === 'preg' ? 220 : g === 'lact' ? 290 : 150, 'мкг', [['йодированная соль (в пределах дневной нормы соли)', ''], ['морская рыба', 'fish'], ['молочные продукты', 'milk'], ['яйца', 'egg']]],
  ['Цинк', (p, t, g) => g === 'preg' ? (t ? 12 : 11) : g === 'lact' ? (t ? 13 : 12) : t ? (p.sex === 'm' ? 11 : 9) : p.sex === 'm' ? 11 : 8, 'мг', [['говядина (халяль)', ''], ['тыквенные семечки', ''], ['чечевица, нут', '']]],
  ['Калий', (p, t, g) => g === 'preg' ? (t ? 2600 : 2900) : g === 'lact' ? (t ? 2500 : 2800) : t ? (p.sex === 'm' ? 3000 : 2300) : p.sex === 'm' ? 3400 : 2600, 'мг', [['картофель в мундире', ''], ['фасоль, чечевица', ''], ['бананы, курага', ''], ['кефир', 'milk']]],
  ['Витамин C', (p, t, g) => g === 'preg' ? (t ? 80 : 85) : g === 'lact' ? (t ? 115 : 120) : t ? (p.sex === 'm' ? 75 : 65) : p.sex === 'm' ? 90 : 75, 'мг', [['квашеная капуста', ''], ['сладкий перец', ''], ['отвар шиповника', ''], ['цитрусовые, киви', 'citrus']]],
];
function nutrList(p) {
  const t = +p.age < 19, g = p.conds.includes('pregnancy') ? 'preg' : p.conds.includes('lactation') ? 'lact' : '';
  const alg = new Set(p.allergies.concat(p.conds.includes('celiac') ? ['gluten'] : []));
  const ckd = p.conds.some(c => ['ckd35', 'dialysis'].includes(c)), ex = new Set(p.conds.flatMap(c => cond[c]?.ex || []));
  return NUTR.map(([n, f, u, foods, note]) => {
    const v = f(p, t, g), fs = foods.filter(x => ![].concat(x[1] || []).some(tg => alg.has(tg) || ex.has(tg))).map(x => x[0]);
    if (n === 'Калий' && ckd) return {n, v: 'по назначению врача', fs: [], nt: 'При болезни почек норму калия задаёт врач по анализу крови - продукты, богатые калием, не добавляйте сами.'};
    return {n, v: typeof v === 'number' ? String(v).replace('.', ',') + ' ' + u : v, fs, nt: note || ''};
  });
}
function nutrCard(p) {
  return `<details class="card"><summary><b>💊 Витамины и минералы: сколько нужно в день</b></summary>
    <p class="small muted">Нормы для вашего пола и возраста${p.conds.includes('pregnancy') ? ', беременность' : p.conds.includes('lactation') ? ', кормление грудью' : ''}. Лучше всего получать их из еды. Таблетки и дозы - только по назначению врача.</p>
    ${nutrList(p).map(x => `<div class="nutr"><div><b>${x.n}</b> <span class="badge">${x.v}</span></div><div class="small">Где взять: ${esc(x.fs.join(', ') || 'обсудите с врачом')}</div>${x.nt ? `<div class="small muted">${x.nt}</div>` : ''}</div>`).join('')}
    ${sourcesHtml(['ods', 'mr_norms'])}</details>`;
}

function waterInfo(p) {
  const a = +p.age, has = (...ids) => ids.some(id => p.conds.includes(id));
  if (!(a >= 14)) return null;
  if (has('hf', 'cirrhosis', 'dialysis', 'ckd35')) return {t: 'Сколько пить при вашей болезни, назначает врач: при сердечной недостаточности, циррозе и болезни почек 3-5 стадии часто нужно ограничение жидкости.', src: ['efsa_water']};
  let l = p.sex === 'm' ? 2.5 : 2.0;
  if (has('pregnancy')) l += 0.3;
  if (has('lactation')) l += 0.7;
  const src = ['efsa_water'], fx = x => String(Math.round(x * 10) / 10).replace('.', ',');
  let d = l * 0.8, t = `Воды в сумме около ${fx(l)} л в день: примерно ${fx(l * 0.8)} л - питьё (вода, чай, супы, напитки), остальное даёт еда. В жару и при нагрузках нужно больше.`;
  if (a >= 65) { t += ' После 65 лет жажда слабее - пейте понемногу в течение дня, не дожидаясь жажды.'; src.push('geri_espen'); }
  if (has('stones_ox', 'stones_ur')) { t += ' При камнях в почках пейте столько, чтобы мочи было не меньше 2-2,5 л в день (обычно 2,5-3 л жидкости), если врач не ограничил.'; src.push('eau_stones'); d = Math.max(d, 2.5); }
  return {t, src, l, d};
}
const TAGL = {sugar: 'сахар', high_gi: 'быстрые углеводы', refined: 'рафинированный продукт', saturated: 'насыщенные жиры', fatty: 'жирный продукт', red_meat: 'красное мясо', high_purine: 'много пуринов', purine_mod: 'есть пурины', high_potassium: 'много калия', high_phosphorus: 'много фосфора', high_sodium: 'много соли', high_oxalate: 'много оксалатов', high_fodmap: 'может вызывать вздутие (FODMAP)', coarse: 'грубая клетчатка', gas: 'вызывает газы', acid: 'кислый продукт', vitK: 'много витамина K', vitA_high: 'очень много витамина A', organ: 'субпродукты', caffeine: 'кофеин', lactose: 'лактоза', starchy: 'крахмалистый продукт', fermented: 'ферментированный продукт'};
function foodVerdict(f, p, R) {
  const cs = p.conds.map(id => cond[id]).filter(Boolean), t = f.t || [];
  const who = x => cs.filter(c => (c.ex || []).includes(x) || (c.lim && c.lim[x] != null)).map(c => c.n.toLowerCase()).concat(R.labs.filter(f => (f.ex || []).includes(x) || (f.lim && f.lim[x] != null)).map(f => 'анализ: ' + f.txt.split(' - ')[0])).join(', ');
  const alg = (f.a || []).filter(a => R.exA.has(a));
  if (alg.length) return ['no', 'Нельзя: аллергия или непереносимость из анкеты (' + alg.map(a => (window.ALLERGENS.find(x => x[0] === a) || [a, a])[1].toLowerCase()).join(', ') + ').'];
  const kid = p.conds.some(c => ['ckd35', 'dialysis'].includes(c));
  const ex = t.filter(x => R.ex.has(x) && !(kid && (x === 'high_potassium' || x === 'high_phosphorus') && !R.labEx.has(x)));
  if (ex.length) return ['no', 'Лучше исключить: ' + ex.map(x => (TAGL[x] || x) + (who(x) ? ' (при: ' + who(x) + ')' : x === 'lactose' ? ' (непереносимость лактозы)' : '')).join('; ') + '.'];
  const out = [];
  const lims = t.filter(x => R.lim[x] != null);
  if (lims.length) { const x = lims.reduce((a, b) => R.lim[b] < R.lim[a] ? b : a); out.push(`${lims.map(y => TAGL[y] || y).join(', ')} - ${R.lim[x] ? `лучше не чаще ${R.lim[x]} раз в неделю` : 'лучше не есть'} (при: ${who(x)})`); }
  if (kid && t.includes('high_potassium')) out.push('много калия - в автоматическое меню не включаем; можно ли и сколько, решает врач по анализу калия');
  if (kid && t.includes('high_phosphorus')) out.push('много фосфора - в автоматическое меню не включаем; можно ли и сколько, решает врач по анализу фосфора');
  (p.meds || []).map(id => MED[id]).filter(m => m && m.food && m.food.includes(f.id)).forEach(m => out.push(m.n.split(' (')[0] + ': ' + m.fm));
  if (t.includes('vitK') && p.conds.includes('warfarin')) out.push('много витамина K - при варфарине ешьте примерно одинаковое количество каждую неделю, без резких изменений; МНО контролирует врач');
  if (t.includes('high_sodium') && cs.some(c => c.na)) out.push('много соли - редко и небольшой порцией');
  if (R.noRaw && t.some(x => x === 'veg' || x === 'fruit')) out.push('только после тепловой обработки: варёное, тушёное, запечённое');
  if (R.soft) out.push('в щадящем виде: отварное или на пару, мягкое или протёртое');
  if (out.length) return ['lim', 'Можно с ограничением: ' + out.join('; ') + '.'];
  const good = cs.filter(c => (c.pref || []).some(x => t.includes(x))).map(c => c.n.toLowerCase());
  return ['ok', good.length ? 'Можно и полезно при: ' + good.join(', ') + '.' : 'Можно.'];
}
const shareText = (title, text) => {
  const copy = () => navigator.clipboard.writeText(text).then(() => alert('Скопировано. Вставьте в мессенджер или заметки.'), () => alert('Не удалось скопировать'));
  return navigator.share ? navigator.share({title, text}).catch(e => { if (!e || e.name !== 'AbortError') copy(); }) : copy();
};
function targetsCard(p) {
  const c = calc(p);
  return `<div class="card"><div class="t">Ваша норма в день</div>
    <div class="nums"><div><b>${c.kcal}</b><span>ккал</span></div><div><b>${r0(c.prot)}</b><span>белки, г</span></div><div><b>${r0(c.fat)}</b><span>жиры, г</span></div><div><b>${r0(c.carb)}</b><span>углеводы, г</span></div></div>
    <div class="s">${bmiInfo(p) && bmiInfo(p).wrOk ? `ИМТ ${c.bmi.toFixed(1).replace('.', ',')} - ${c.bmiCat}, здоровый вес ${bmiInfo(p).wr.join('-')} кг. ` : ''}Цель${p.goal === 'auto' ? ' (подобрана по ИМТ и болезням)' : ''}: ${{lose: 'снижение веса (0,5-1 кг в неделю)', keep: 'поддержание веса', gain: 'набор веса'}[c.goal]}. Соль до ${c.salt.toFixed(1).replace('.', ',')} г, клетчатка от ${c.fiber} г, приёмов пищи: ${c.meals}.</div>
    ${c.warns.map(w => `<div class="warn">${esc(w)}</div>`).join('')}
    ${waterInfo(p) ? `<div class="s">💧 ${esc(waterInfo(p).t)} <span class="src">— ${waterInfo(p).src.map(srcLink).join('; ')}</span></div>` : ''}</div>`;
}
const MEDS = window.MEDS || [], MED = Object.fromEntries(MEDS.map(m => [m.id, m])), SCHOOL = window.SCHOOL || [];
const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDay(d); };
const diaryAll = () => store.get('diary', {});
const diaryGet = date => Object.assign({water: 0}, diaryAll()[date] || {});
const diarySet = (date, e) => { const all = diaryAll(); all[date] = e; store.set('diary', all); };
const isDiab = p => p.conds.some(c => ['t1dm', 't2dm'].includes(c));
const fx1 = n => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
function bpFlag(s, d) {
  if (!(s > 0 && d > 0)) return null;
  if (s >= 180 || d >= 110) return ['crit', 'Очень высокое давление. Посидите спокойно 5 минут и перемерьте. Если снова 180/110 и выше или есть боль в груди, одышка, слабость в руке или ноге, нарушение речи или зрения - звоните 103.', 'esc_ht24'];
  if (s >= 140 || d >= 90) return ['hi', 'Давление выше нормы (140/90 и выше). Если так держится несколько дней - покажите записи врачу.', 'esc_ht24'];
  if (s < 90) return ['lo', 'Давление низкое. Если есть слабость, головокружение или обморок - обратитесь к врачу.', ''];
  return ['ok', 'Давление в норме.', ''];
}
function gluFlag(v, when, p) {
  if (!(v > 0)) return null;
  if (v < 3.0) return ['crit', 'Очень низкий сахар! Сразу съешьте 15-20 г быстрых углеводов (4 таблетки глюкозы или полстакана сладкого сока), через 15 минут перемерьте. Если человек без сознания - ничего в рот, звоните 103.', 'niddk_hypo'];
  if (v < 3.9) return ['lo', 'Низкий сахар. Съешьте 15-20 г быстрых углеводов (4 таблетки глюкозы или полстакана сладкого сока), через 15 минут перемерьте.', 'niddk_hypo'];
  if (v > 13.9) return ['crit', isDiab(p) ? 'Высокий сахар. Пейте воду. При диабете 1 типа проверьте кетоны. Сообщите врачу; при рвоте, сильной слабости, спутанности сознания - звоните 103.' : 'Очень высокий сахар. Перемерьте и сегодня же обратитесь к врачу. При сильной жажде, рвоте, сильной слабости, спутанности сознания - звоните 103.', isDiab(p) ? 'ada26_6' : 'who_dm_dx'];
  if (isDiab(p)) {
    if (when === 'fast' ? v > 7.2 : when === 'after' ? v > 10 : v > 10) return ['hi', 'Выше обычной цели при диабете (натощак 4,4-7,2, через 1-2 часа после еды меньше 10 ммоль/л). Если часто так - обсудите с врачом.', 'ada26_6'];
    return ['ok', 'Сахар в пределах обычной цели.', 'ada26_6'];
  }
  if (when === 'fast' && v >= 6.1 || v >= 11.1) return ['hi', 'Сахар выше нормы. Покажите врачу: нужно проверить, нет ли диабета или преддиабета.', 'who_dm_dx'];
  return ['ok', 'Сахар в норме.', 'who_dm_dx'];
}
const FLAG_CLS = {crit: 'warn', hi: 'tip', lo: 'tip', ok: 'okbox'};
const flagHtml = f => f ? `<div class="${FLAG_CLS[f[0]]}">${esc(f[1])}${f[2] ? ` <span class="src">— ${srcTag(f[2])}</span>` : ''}</div>` : '';
function diaryRange(days) {
  const all = diaryAll(), end = isoDay(), out = [];
  for (let i = days - 1; i >= 0; i--) { const d = addDays(end, -i); if (all[d]) out.push([d, all[d]]); }
  return out;
}
function diaryStats(days) {
  const r = diaryRange(days), pick = f => r.map(([d, e]) => [d, f(e)]).filter(x => x[1] > 0);
  const kg = pick(e => +e.kg), sys = r.filter(([, e]) => +e.sys > 0 && +e.dia > 0).map(([d, e]) => [d, +e.sys, +e.dia]);
  const gf = pick(e => e.gluT === 'fast' ? +e.glu : 0), ga = pick(e => e.gluT !== 'fast' ? +e.glu : 0);
  const meals = r.flatMap(([, e]) => e.meals || []), ate = meals.filter(m => m.ok).length;
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
  return {r, kg, sys, gf, ga, meals: meals.length, ate, water: avg(r.map(([, e]) => +e.water || 0).filter(x => x > 0)),
    sysAvg: avg(sys.map(x => x[1])), diaAvg: avg(sys.map(x => x[2])), avg};
}
function diaryText(days = 14) {
  const s = diaryStats(days); if (!s.r.length) return '';
  const out = [];
  if (s.kg.length) out.push(`вес ${fx1(s.kg[0][1])} → ${fx1(s.kg[s.kg.length - 1][1])} кг (${s.kg.length} изм.)`);
  if (s.sys.length) out.push(`давление в среднем ${r0(s.sysAvg)}/${r0(s.diaAvg)}, максимум ${Math.max(...s.sys.map(x => x[1]))}/${Math.max(...s.sys.map(x => x[2]))} (${s.sys.length} изм.)`);
  if (s.gf.length) out.push(`сахар натощак ${fx1(Math.min(...s.gf.map(x => x[1])))}-${fx1(Math.max(...s.gf.map(x => x[1])))} ммоль/л`);
  if (s.ga.length) out.push(`сахар после еды/другое ${fx1(Math.min(...s.ga.map(x => x[1])))}-${fx1(Math.max(...s.ga.map(x => x[1])))} ммоль/л`);
  if (s.meals) out.push(`съедено по меню ${r0(s.ate / s.meals * 100)}% приёмов`);
  if (s.water) out.push(`воды в среднем ${fx1(s.water * 0.25)} л в день`);
  return out.join('; ');
}
function chart(dates, lines, unit) {
  const vals = lines.flatMap(l => l.v).filter(v => v != null); if (vals.length < 2) return '';
  let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
  const W = 320, H = 110, n = dates.length, X = i => 30 + (n > 1 ? i / (n - 1) : 0.5) * (W - 40), Y = v => 10 + (1 - (v - lo) / (hi - lo)) * (H - 30);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="график">
    <text x="0" y="14">${fx1(hi)}</text><text x="0" y="${H - 18}">${fx1(lo)}</text><text x="30" y="${H - 2}">${dateRu(dates[0]).slice(0, 5)}</text><text x="${W - 10}" y="${H - 2}" text-anchor="end">${dateRu(dates[n - 1]).slice(0, 5)}</text>
    ${lines.map(l => { const pts = l.v.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean); return `<polyline fill="none" stroke="${l.c}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => p.join(',')).join(' ')}"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${l.c}"/>`).join('')}`; }).join('')}
  </svg>${lines.length > 1 ? `<div class="small muted">${lines.map(l => `<span style="color:${l.c}">●</span> ${l.n}`).join(' &nbsp; ')}${unit ? ', ' + unit : ''}</div>` : `<div class="small muted">${unit}</div>`}`;
}
function medsText(p) {
  const ms = (p.meds || []).map(id => MED[id]).filter(Boolean); if (!ms.length) return '';
  return ms.map(m => m.n + ': ' + m.tips.map(t => `${t[0]} [src:${t[1]}]`).join(' ')).join('\n');
}
const REM_DEF = n => ({3: ['08:00', '13:00', '19:00'], 4: ['08:00', '12:30', '16:00', '19:00'], 5: ['08:00', '11:00', '13:30', '16:30', '19:30'], 6: ['07:30', '10:30', '13:00', '16:00', '19:00', '21:00']})[Math.max(3, Math.min(6, n || 4))];
function remGet() {
  const p = profile(), n = filled(p) ? calc(p).meals : 4, w = filled(p) ? waterInfo(p) : null;
  return Object.assign({meals: REM_DEF(n).map(t => ({t, on: true})), mealsOn: true, water: {on: !(w && !w.d), from: '09:00', to: '21:00', every: 2}, meds: [], lab: {d: '', n: ''}}, store.get('rem', {}));
}
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0); };
function remList(R = remGet()) {
  const out = [];
  if (R.mealsOn) R.meals.filter(m => m.on && m.t).forEach((m, i) => out.push({t: m.t, title: '🍽 Время поесть', body: 'Откройте «Меню на сегодня» и отметьте в дневнике, что съели.'}));
  if (R.water.on) { const st = Math.max(60, (+R.water.every || 2) * 60); for (let m = toMin(R.water.from); m <= toMin(R.water.to); m += st) out.push({t: hm(m), title: '💧 Выпейте воды', body: 'Стакан воды - и отметьте его в дневнике.'}); }
  R.meds.filter(m => m.n && m.t).forEach(m => out.push({t: m.t, title: '💊 ' + m.n, body: 'Время принять лекарство. Как сочетать его с едой - в разделе «Лекарства и еда».'}));
  return out.sort((a, b) => toMin(a.t) - toMin(b.t));
}
function toast(title, body) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<b>${esc(title)}</b><div>${esc(body)}</div>`;
  t.onclick = () => t.remove(); document.body.appendChild(t); setTimeout(() => t.remove(), 12000);
}
function remTick() {
  const R = remGet(); if (!R.on) return;
  const now = new Date(), t = hm(now.getHours() * 60 + now.getMinutes()), day = isoDay(now), fired = store.get('remFired', {});
  if (fired.d !== day) { fired.d = day; fired.k = []; }
  const due = remList(R).filter(x => x.t === t);
  if (R.lab.d === day && t === '09:00') due.push({t, title: '🧪 Сдать анализы', body: R.lab.n || 'Сегодня день сдачи анализов.'});
  due.forEach(x => {
    const k = t + x.title; if (fired.k.includes(k)) return; fired.k.push(k);
    if (window.Notification && Notification.permission === 'granted' && navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(x.title, {body: x.body, icon: 'icons/icon-192.png', tag: k}));
    else if (window.Notification && Notification.permission === 'granted') new Notification(x.title, {body: x.body, icon: 'icons/icon-192.png'});
    else toast(x.title, x.body);
  });
  store.set('remFired', fired);
}
function icsText(R = remGet()) {
  const e = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const today = isoDay().replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = (uid, dt, title, body, extra = '') => ['BEGIN:VEVENT', 'UID:' + uid + '@edalechit', 'DTSTAMP:' + stamp, 'DTSTART:' + dt, 'DURATION:PT10M', extra, 'SUMMARY:' + e(title), 'DESCRIPTION:' + e(body), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].filter(Boolean).join('\r\n');
  const out = remList(R).map((x, i) => ev(`r${i}-${x.t.replace(':', '')}-${today}`, today + 'T' + x.t.replace(':', '') + '00', x.title, x.body, 'RRULE:FREQ=DAILY'));
  if (R.lab.d) out.push(ev('lab-' + R.lab.d, R.lab.d.replace(/-/g, '') + 'T090000', '🧪 Сдать анализы', R.lab.n || 'День сдачи анализов. Обычно натощак, утром.'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EdaLechit//RU', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:ЕдаЛечит', ...out, 'END:VCALENDAR'].join('\r\n');
}
function saveIcs() {
  const text = icsText(), name = 'edalechit-napominaniya.ics', blob = new Blob([text], {type: 'text/calendar'});
  const dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  try { const f = new File([blob], name, {type: 'text/calendar'}); if (navigator.canShare && navigator.canShare({files: [f]})) return navigator.share({files: [f], title: 'Напоминания ЕдаЛечит'}).catch(err => { if (!err || err.name !== 'AbortError') dl(); }); } catch (err) { }
  dl();
}
const DISCLAIMER = '<p class="muted small">Приложение основано на клинических рекомендациях и не заменяет консультацию врача. При беременности, у детей, при тяжёлых болезнях почек, печени и онкологии питание подбирается индивидуально с врачом.</p>';

const views = {
  home() {
    setTab('home');
    const p = profile(), ok = filled(p), c = ok ? calc(p) : null, w = ok ? waterInfo(p) : null;
    const got = Object.keys(store.get('got', {})).length > 0;
    const path = [['🎤', 'Расскажите о себе', 'голосом, текстом или анкетой', ok, ok ? '#/profile' : '#/talk'], ['📅', 'Получите меню', 'на день, неделю или месяц', ok && store.get('menuSeen', 0), '#/menu'], ['🛒', 'Купите по списку', 'с ценами вашего города', got, '#/shop']];
    let today = '';
    if (ok) try {
      const pl = buildPlan(p, 1, store.get('seed', 1)), d = pl.days[0], sum = d.reduce((a, x) => (a.k += x.n.kcal, a.r += x.n.cost, a), {k: 0, r: 0});
      today = `<section class="glass today"><div class="sec-h"><b>🍽 Меню на сегодня</b><span class="muted small">${r0(sum.k)} ккал · ${rub(sum.r)}</span></div>
        ${d.map(x => `<a class="trow" href="#/r/${x.d.id}"><span class="sl">${x.slot}</span><span class="dn">${esc(x.d.n)}</span><span class="go">›</span></a>`).join('')}
        <a class="btn block" href="#/menu/day">Открыть меню и покупки</a></section>`;
    } catch (e) { today = ''; }
    const cs = p.conds.map(id => cond[id]).filter(c => c && c.tips && c.tips.length), tips = (cs.length ? cs : [cond.healthy]).flatMap(c => c.tips);
    const tip = tips[Math.floor(Date.now() / 864e5) % tips.length];
    const tiles = [['#/menu', '📅', 'Меню', 'g1'], ['#/recipes', '👩‍🍳', 'Рецепты', 'g2'], ['#/shop', '🛒', 'Покупки', 'g3'], ['#/ai', '💬', 'ИИ-помощник', 'g4'], ['#/labs', '🧪', 'Анализы', 'g5'], ['#/check', '✅', 'Можно или нельзя', 'g6'], ['#/diary', '📔', 'Дневник', 'g7'], ['#/school', '🎓', 'Школа питания', 'g8'], ['#/meds', '💊', 'Лекарства и еда', 'g9']];
    app.innerHTML = `<section class="hx"><div class="hx-orb o1"></div><div class="hx-orb o2"></div>
      <div class="hx-top"><img src="icons/logo.svg" alt="" class="hx-logo"><span class="hx-tag">ИИ + клинические рекомендации</span></div>
      ${ok ? `<h1 class="hx-title">Ваш план <span class="grad">здоровья</span></h1>
        <p class="hx-sub">${esc(p.conds.map(id => cond[id] && cond[id].n).filter(Boolean).slice(0, 2).join(', ') || 'Здоровое питание')}${p.conds.length > 2 ? ' и ещё ' + (p.conds.length - 2) : ''} · ${esc(p.city)}</p>
        <div class="hx-stats"><div><b>${c.kcal}</b><span>ккал в день</span></div><div><b>${r0(c.prot)} г</b><span>белка</span></div>${c.bmi ? `<div><b>${c.bmi.toFixed(1).replace('.', ',')}</b><span>ИМТ</span></div>` : ''}${w && w.d ? `<div><b>${String(Math.round(w.d * 10) / 10).replace('.', ',')}${w.d > w.l * 0.8 ? '+' : ''} л</b><span>питья</span></div>` : ''}</div>`
      : `<h1 class="hx-title">Еда, которая <span class="grad">лечит</span></h1>
        <p class="hx-sub">Меню при болезнях и для здоровья - с учётом аллергий, бюджета и цен в вашем городе. По клиническим рекомендациям.</p>
        <div class="hx-cta"><a class="btn glow" href="#/talk">🎤 Рассказать о себе</a><a class="btn ghost" href="#/profile">📝 Анкета за 2 минуты</a></div>
        <div class="hx-pills"><span>Бесплатно</span><span>Без регистрации</span><span>Данные только у вас</span></div>`}
      </section>
      ${ok ? '' : `<div class="path">${path.map(([e, t, s2, done, h], i) => `<a class="pstep ${done ? 'done' : ''}" href="${h}"><span class="pn">${done ? '✓' : i + 1}</span><span class="pe">${e}</span><b>${t}</b><small>${s2}</small></a>`).join('')}</div>`}
      ${today}
      ${ok ? (() => { const de = diaryGet(isoDay()), gl = w && w.d ? Math.round(w.d / 0.25) : 0, ms = de.meals || []; return `<section class="glass dwid"><div class="sec-h"><b>📔 Дневник сегодня</b><a class="small" href="#/diary">открыть ›</a></div><div class="dw"><div>💧 <b id="hwn">${de.water || 0}</b>${gl ? ' из ' + gl : ''} стаканов</div><button class="btn sm" id="hwp">+ стакан</button></div>${ms.length ? `<div class="small muted">🍽 Съедено по меню: ${ms.filter(m => m.ok).length} из ${ms.length}</div>` : ''}</section>`; })() : ''}
      ${ok ? `<a class="hbanner aib" href="#/ai"><span>💬</span><div><b>Спросить ИИ-помощника</b><small>например: «Можно ли мне виноград?»</small></div><i>›</i></a>
      <details class="more"><summary>☰ Ещё: рецепты, анализы, лекарства и другое</summary>` : ''}
      <a class="hbanner" href="#/healthy"><span>🥗</span><div><b>Здоровое питание</b><small>правила для всех: тарелка здоровья, вода, этикетки, мифы</small></div><i>›</i></a>
      <div class="tiles">${tiles.map(([h, e, t, g]) => `<a class="tile" href="${h}"><span class="ti ${g}">${e}</span>${t}</a>`).join('')}</div>
      ${tip ? `<section class="glass tipday"><div class="sec-h"><b>💡 Совет дня</b></div><p>${esc(tip[0])}</p><div class="src">${srcTag(tip[1], tip[2])}</div></section>` : ''}
      ${ok ? `<details class="glass norms"><summary>📊 Мои нормы: калории, БЖУ, ИМТ, вода</summary>${targetsCard(p)}</details>` : ''}
      <div class="links">
        <a href="#/style"><span>🍽</span><div><b>Стратегия питания</b><small>${STYLE[p.style] ? esc(STYLE[p.style][1]) : 'готовить самому или покупать готовое'}</small></div></a>
        ${ok ? '<a href="#/talk"><span>🎤</span><div><b>Рассказать о себе заново</b><small>если что-то изменилось</small></div></a>' : ''}
        <a href="#/remind"><span>⏰</span><div><b>Напоминания</b><small>еда, вода, лекарства, анализы</small></div></a>
        <a href="#/label"><span>📷</span><div><b>Проверка этикетки</b><small>фото состава: аллергены, соль, сахар, жиры</small></div></a>
        <a href="#/mst"><span>⚖️</span><div><b>Проверка на недоедание</b><small>${(m => m ? `ваш результат: ${m.score >= 2 ? 'есть риск' : 'риска нет'}` : '2 вопроса: нет ли риска истощения')(mstGet())}</small></div></a>
        <a href="#/mine"><span>📂</span><div><b>Мои материалы</b><small>ваши статьи и методички - ИИ их учтёт</small></div></a>
        <a href="#/report"><span>🩺</span><div><b>Отчёт для врача</b><small>анкета, анализы и дневник на одной странице</small></div></a>
        <a href="#/help"><span>📖</span><div><b>Инструкция</b><small>пошагово и простыми словами</small></div></a>
        <a href="#/sources"><span>📚</span><div><b>Доказательная база</b><small>${Object.keys(SRC).length} источников: клинические рекомендации, ВОЗ, Cochrane</small></div></a>
      </div>
      ${ok ? '</details>' : ''}
      ${DISCLAIMER}`;
    if ($('#hwp')) $('#hwp').onclick = () => { const d = isoDay(), x = diaryGet(d); x.water = (x.water || 0) + 1; diarySet(d, x); $('#hwn').textContent = x.water; };
  },


  talk() {
    setTab('talk');
    const p = profile();
    app.innerHTML = `<h1>Расскажите о себе</h1>
      <p class="muted">Говорите или пишите как удобно, своими словами. Например: «Мне 52 года, женщина, рост 160, вес 85. Сахарный диабет 2 типа и давление. Аллергия на орехи. Живу в Махачкале. На еду могу тратить 3000 рублей в неделю. Готовить много времени нет, обед покупаю на работе. Хочу похудеть и снизить сахар».</p>
      <div class="hint">Что рассказать:<ol><li>Что беспокоит, какие болезни и диагнозы</li><li>Пол, возраст, рост, вес</li><li>Аллергии и что плохо переносите</li><li>Город</li><li>Сколько готовы тратить на еду: в день, в неделю или в месяц</li><li>Как удобнее питаться: готовить самому, покупать готовое или и то и другое</li><li>Что хотите получить в итоге</li></ol></div>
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
    const STEPS = ['О вас', 'Активность и цель', 'Болезни', 'Аллергия', 'Город и бюджет'];
    const radio = (name, val, txt, sub, on) => `<label class="wopt"><input type="radio" name="${name}" value="${val}" ${on ? 'checked' : ''}><span><b>${txt}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    const num = (id, lbl, ph, v, dec) => `<div><label for="${id}">${lbl}</label><input type="text" id="${id}" inputmode="${dec ? 'decimal' : 'numeric'}" autocomplete="off" maxlength="5" placeholder="${ph}" value="${esc(v)}"></div>`;
    const nav = (i) => `<div class="wz-nav">${i > 1 ? '<button class="btn gray" data-go="-1">← Назад</button>' : ''}<button class="btn" data-go="1">${i < STEPS.length ? 'Далее →' : '✅ Сохранить и составить меню'}</button></div><div class="wz-msg"></div>`;
    app.innerHTML = `<h1>Анкета</h1>
      <div class="wz-top"><div class="wz-bar"><div></div></div><div class="wz-dots">${STEPS.map((t, i) => `<button data-step="${i + 1}" title="${t}">${i + 1}</button>`).join('')}</div><div class="wz-title"></div></div>
      <section class="wz-step" data-s="1">
        <p class="muted">Это займёт 1-2 минуты. Не хотите заполнять? <a href="#/talk">🎤 Расскажите голосом</a> - ИИ заполнит сам.</p>
        <label>Пол</label><div class="seg big"><label><input type="radio" name="sex" value="f" ${p.sex === 'f' ? 'checked' : ''}><span>👩 Женщина</span></label><label><input type="radio" name="sex" value="m" ${p.sex === 'm' ? 'checked' : ''}><span>👨 Мужчина</span></label></div>
        <div class="grid3">${num('age', 'Возраст, лет', 'напр. 45', p.age)}${num('height', 'Рост, см', 'напр. 165', p.height)}${num('weight', 'Вес, кг', 'напр. 70', p.weight, 1)}</div>
        <div id="bmibox"></div>${nav(1)}</section>
      <section class="wz-step" data-s="2">
        <label>Сколько вы двигаетесь?</label><div class="wopts">${ACT.map(a => { const m = a[1].match(/^(.*?)\s*\((.*)\)$/) || [0, a[1], '']; return radio('act', a[0], m[1], m[2], a[0] == (p.act || 1.375)); }).join('')}</div>
        <label>Какая цель?</label><div class="wopts">${[['auto', 'Подберите за меня', 'По ИМТ и болезням - так проще всего'], ['lose', 'Снизить вес', ''], ['keep', 'Сохранить вес', ''], ['gain', 'Набрать вес', '']].map(g => radio('goal', g[0], g[1], g[2], g[0] === (p.goal || 'auto'))).join('')}</div>
        <div id="goalhint"></div>${nav(2)}</section>
      <section class="wz-step" data-s="3">
        <p class="muted">Отметьте диагнозы, которые поставил врач. Если болезней нет - просто нажмите «Далее».</p>
        <input type="search" id="cq" placeholder="🔍 Найти: диабет, гастрит, давление...">
        <div class="wz-sel" id="csel"></div>
        <div id="clist">${groups.map(g => `<details ${CONDS.some(c => c.g === g && p.conds.includes(c.id)) ? 'open' : ''}><summary>${g}</summary>${CONDS.filter(c => c.g === g).map(c => `<label class="chk"><input type="checkbox" name="cond" value="${c.id}" ${p.conds.includes(c.id) ? 'checked' : ''}> ${esc(c.n)}</label>`).join('')}</details>`).join('')}</div>
        ${nav(3)}</section>
      <section class="wz-step" data-s="4">
        <p class="muted">Отметьте продукты, от которых бывает аллергия или плохо. Нет аллергии - нажмите «Далее».</p>
        <div class="achips">${window.ALLERGENS.map(a => `<label class="achip"><input type="checkbox" name="alg" value="${a[0]}" ${p.allergies.includes(a[0]) ? 'checked' : ''}><span>${esc(a[1])}</span></label>`).join('')}</div>
        ${nav(4)}</section>
      <section class="wz-step" data-s="5">
        <label for="city">Ваш город</label><input id="city" list="cities" value="${esc(p.city)}" placeholder="Начните вводить город"><datalist id="cities">${CITIES.map(c => `<option value="${esc(c[0])}">`).join('')}</datalist>
        <p class="muted small">Цены продуктов считаем по вашему городу. Нет в списке - выберите ближайший крупный.</p>
        <label for="budget">Сколько готовы тратить на еду, ₽</label><input type="number" id="budget" inputmode="numeric" placeholder="сумма в рублях" value="${esc(p.budget)}">
        <div class="seg">${Object.entries(PER).map(([k, v]) => `<label><input type="radio" name="per" value="${k}" ${k === (p.per || 'month') ? 'checked' : ''}><span>в ${v[0]}</span></label>`).join('')}</div>
        <p class="muted small">Не знаете - оставьте пустым: покажем, сколько стоит меню.</p>
        <label for="people">На сколько человек готовите</label><input type="number" id="people" inputmode="numeric" min="1" max="10" value="${esc(p.people || 1)}">
        ${nav(5)}</section>`;
    let cur = 1;
    const collect = () => {
      const q = profile();
      q.sex = ($('input[name=sex]:checked') || {}).value || '';
      ['age', 'height', 'weight', 'budget', 'people'].forEach(k => q[k] = $('#' + k).value.replace(',', '.').trim());
      q.act = +(($('input[name=act]:checked') || {}).value || 1.375);
      q.goal = ($('input[name=goal]:checked') || {}).value || 'auto';
      q.per = ($('input[name=per]:checked') || {}).value || q.per;
      const city = CITIES.find(c => c[0].toLowerCase() === $('#city').value.trim().toLowerCase());
      if (city) q.city = city[0];
      q.conds = $$('input[name=cond]:checked').map(i => i.value);
      q.allergies = $$('input[name=alg]:checked').map(i => i.value);
      return {q, city};
    };
    const errs1 = q => [!q.sex && 'пол', !(+q.age >= 14 && +q.age <= 110) && 'возраст (от 14 до 110 лет)', !(+q.height >= 100 && +q.height <= 230) && 'рост в сантиметрах (100-230)', !(+q.weight >= 30 && +q.weight <= 300) && 'вес в килограммах (30-300)'].filter(Boolean);
    const refresh = () => {
      const {q} = collect();
      $('#bmibox').innerHTML = bmiHtml(q);
      const sel = CONDS.filter(c => q.conds.includes(c.id));
      $('#csel').innerHTML = sel.length ? 'Выбрано: ' + sel.map(c => `<span class="badge">${esc(c.n)}</span>`).join(' ') : '';
      if (filled(q)) {
        const c = calc(q), g = {lose: 'снижение веса', keep: 'сохранение веса', gain: 'набор веса'}[c.goal];
        $('#goalhint').innerHTML = `<div class="tip">${q.goal === 'auto' ? `По вашему ИМТ (${c.bmi.toFixed(1).replace('.', ',')}) и болезням подойдёт: <b>${g}</b>.` : `Выбрано: <b>${g}</b>.`} Норма - около ${c.kcal} ккал в день.</div>`;
      }
    };
    const show = n => {
      cur = n;
      $$('.wz-step').forEach(e => e.hidden = +e.dataset.s !== n);
      $('.wz-bar div').style.width = (n / STEPS.length * 100) + '%';
      $('.wz-title').textContent = `Шаг ${n} из ${STEPS.length}: ${STEPS[n - 1]}`;
      $$('.wz-dots button').forEach(b => { b.classList.toggle('on', +b.dataset.step === n); b.classList.toggle('done', +b.dataset.step < n); });
      $$('.wz-msg').forEach(m => m.innerHTML = '');
      refresh(); window.scrollTo(0, 0);
    };
    const go = n => {
      const {q, city} = collect(), msg = $(`.wz-step[data-s="${cur}"] .wz-msg`);
      if (n > cur && cur === 1) { const e = errs1(q); if (e.length) { msg.innerHTML = `<div class="warn">Укажите: ${e.join(', ')}.</div>`; return; } }
      if (n > 1 && cur !== 1 && errs1(q).length) n = 1;
      if (n > STEPS.length && !city) { msg.innerHTML = '<div class="warn">Выберите город из списка (если вашего нет - ближайший крупный).</div>'; return; }
      if (filled(q)) saveProfile(q);
      if (n > STEPS.length) { location.hash = '#/menu'; return; }
      show(Math.max(1, n));
    };
    app.onclick = e => {
      const b = e.target.closest('[data-go],[data-step]');
      if (!b || !app.contains(b) || !$('.wz-top')) return;
      go(b.dataset.go ? cur + +b.dataset.go : +b.dataset.step);
    };
    app.oninput = app.onchange = e => { if ($('.wz-top') && e.target.closest('.wz-step')) refresh(); };
    $('#cq').oninput = () => {
      const v = $('#cq').value.trim().toLowerCase();
      $$('#clist details').forEach(d => {
        let any = false;
        d.querySelectorAll('.chk').forEach(l => { const ok = !v || l.textContent.toLowerCase().includes(v); l.hidden = !ok; any = any || ok; });
        d.hidden = !any; if (v) d.open = any;
      });
    };
    show(1);
  },

  menu(period) {
    setTab('menu');
    const p = profile();
    if (!filled(p)) { app.innerHTML = `<h1>Меню</h1><div class="tip">Сначала расскажите о себе или заполните анкету.</div><a class="btn block" href="#/talk">🎤 Рассказать о себе</a><br><a class="btn gray block" href="#/profile">📝 Анкета</a>`; return; }
    period = PER[period] ? period : store.get('period', 'day'); store.set('period', period); store.set('menuSeen', 1);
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
      ${nutrCard(p)}
      <div class="card"><div class="t">💰 Стоимость (${esc(p.city)})</div><div class="nums"><div><b>${rub(plan.dayCost * people)}</b><span>в день</span></div><div><b>${rub(plan.dayCost * 7 * people)}</b><span>в неделю</span></div><div><b>${rub(plan.dayCost * 30 * people)}</b><span>в месяц</span></div></div><div class="s">На ${people} чел., цены ориентировочные (эконом-сегмент сетевых магазинов). Блюда только халяль.</div></div>
      ${budgetHtml}
      ${plan.protWarn ? `<div class="warn">${esc(plan.protWarn)}</div>` : ''}
      ${plan.notes.map(t => `<div class="tip">${esc(t)}</div>`).join('')}
      ${STYLE[p.style] ? `<a class="hint" href="#/style" style="display:block">${STYLE[p.style][0]} Ваша стратегия: ${esc(STYLE[p.style][1].toLowerCase())}. ${p.style === 'cook' ? 'Как готовить заранее и экономить' : 'Что из готового можно покупать'} - открыть план →</a>` : '<a class="hint" href="#/style" style="display:block">🍽 Готовите сами или покупаете готовое? Ответьте на 4 вопроса - подберём стратегию →</a>'}
      <div class="row"><button class="btn gray" id="regen">🔄 Другое меню</button><a class="btn gray" href="#/shop">🛒 Покупки</a><button class="btn gray" id="print">🖨 Печать</button><button class="btn gray" id="share">📤 Отправить</button></div>
      <p class="muted small">Не нравится блюдо - нажмите 👎 рядом с ним, и меню подберёт замену. Сомневаетесь в продукте - <a href="#/check">проверьте, можно ли его вам</a>.</p>
      ${plan.days.map((day, i) => dayHtml(day, i, n)).join('')}
      ${tips.length ? `<h2>Рекомендации при ваших состояниях</h2>${tips.map(t => `<div class="why"><b>${esc(t[0])}:</b> ${esc(t[1])} <span class="src">— ${srcTag(t[2], t[3])}</span></div>`).join('')}` : ''}
      ${plan.c.cs.filter(c => c.avoid && c.avoid !== '-').map(c => `<div class="tip"><b>${esc(c.n)} - избегать:</b> ${esc(c.avoid)}</div>`).join('')}
      ${DISCLAIMER}`;
    $$('input[name=per]').forEach(r => r.onchange = () => location.hash = '#/menu/' + r.value);
    $('#regen').onclick = () => { store.set('seed', (seed * 7919 + 13) % 100000); views.menu(period); };
    $('#print').onclick = () => { $$('details').forEach(d => d.open = true); window.print(); };
    $('#share').onclick = () => shareText(APP_NAME + ': меню', `${APP_NAME} - меню на ${PER[period][0]}, ${plan.c.kcal} ккал в день\n\n` + plan.days.map((day, i) => dayTitle(i, n) + '\n' + day.map(x => `- ${x.slot}: ${x.d.n} (${r0(x.n.kcal)} ккал)`).join('\n')).join('\n\n') + (plan.notes.length ? '\n\n' + plan.notes.join('\n') : '') + `\n\nСтоимость: ${rub(total)} за ${PER[period][0]} (${p.city}, на ${people} чел.)`);
    $$('.nolike').forEach(b => b.onclick = () => {
      const d = DISHES.find(x => x.id === b.dataset.id), s = new Set(store.get('nolike', [])), y = window.scrollY;
      const open = $$('details.day').map(x => x.open);
      s.add(b.dataset.id); store.set('nolike', [...s]); views.menu(period);
      $$('details.day').forEach((x, i) => { x.open = !!open[i]; });
      $('h1').insertAdjacentHTML('afterend', `<div class="okbox">«${esc(d ? d.n : '')}» больше не будет в меню - подобрана замена. Вернуть блюдо можно в Настройках.</div>`);
      window.scrollTo(0, y);
    });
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
      <button class="btn block" id="share">📤 Отправить список (что ещё не куплено)</button>
      <button class="btn gray block" id="clr">Снять все отметки</button>`;
    $$('input[name=per]').forEach(r => r.onchange = () => location.hash = '#/shop/' + r.value);
    $$('.shop input').forEach(i => i.onchange = () => { const g = store.get('got', {}); g[i.dataset.id] = i.checked; store.set('got', g); });
    $('#clr').onclick = () => { store.set('got', {}); views.shop(period); };
    $('#share').onclick = () => { const g = store.get('got', {}); shareText(APP_NAME + ': покупки', `Список покупок на ${PER[period][0]} (${p.city})\n` + Object.entries(cats).map(([cat, items]) => { const l = items.filter(x => !g[x.f.id]); return l.length ? `\n${cat}:\n` + l.map(x => `- ${x.f.n} - ${x.qty}`).join('\n') : ''; }).join('') + `\n\nИтого около ${rub(Object.values(cats).flat().filter(x => !g[x.f.id]).reduce((a, x) => a + x.cost, 0))}`); };
  },

  recipes() {
    setTab('recipes');
    const p = profile(), R = rules(p), ck = cityK(p.city), q = store.get('rq', {t: '', mine: true, s: ''});
    let shown = 12;
    const render = () => {
      const s = q.s.toLowerCase();
      const list = DISHES.filter(d => (!q.t || d.t === q.t) && (!q.mine || !dishBlock(d, R)) && (!s || (d.n + ' ' + d.ing.map(([id]) => food[id].n).join(' ')).toLowerCase().includes(s)));
      $('#list').innerHTML = list.length ? list.slice(0, shown).map(d => { const n = nutr(d); return `<a class="card" href="#/r/${d.id}"><div class="t">${esc(d.n)}</div><div class="s">${TYPE[d.t]} · ${COOK[d.c][0]} · ~${cookTime(d)} мин · ${r0(n.kcal)} ккал · ${rub(d.ing.reduce((a, [id, g]) => a + priceOf(id, ck) * g / 1000, 0))}</div>${d.soft ? '<span class="badge d1">щадящее</span>' : ''}</a>`; }).join('') : '<p class="muted">Ничего не нашлось.</p>';
      $('#cnt').textContent = list.length + ' блюд';
      if (list.length > shown) { $('#list').insertAdjacentHTML('beforeend', `<button class="btn gray block" id="rmore">Показать ещё (${list.length - shown})</button>`); $('#rmore').onclick = () => { shown += 12; render(); }; }
    };
    app.innerHTML = `<h1>Рецепты</h1><p class="muted">Готовые блюда с пошаговым приготовлением. Все рецепты халяль.</p>
      <input type="search" id="s" aria-label="Поиск рецептов" placeholder="Поиск: курица, гречка, суп..." value="${esc(q.s)}">
      <div class="chips">${[['', 'Все'], ['b', 'Завтраки'], ['soup', 'Супы'], ['m', 'Основные'], ['s', 'Перекусы']].map(([k, v]) => `<button class="chip ${q.t === k ? 'on' : ''}" data-t="${k}">${v}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="mine" ${q.mine ? 'checked' : ''}> Только подходящие мне (по анкете)</label>
      <div class="muted small" id="cnt"></div><div id="list"></div>`;
    $('#s').oninput = e => { q.s = e.target.value; store.set('rq', q); shown = 12; render(); };
    $('#mine').onchange = e => { q.mine = e.target.checked; store.set('rq', q); shown = 12; render(); };
    $$('.chip').forEach(b => b.onclick = () => { q.t = b.dataset.t; shown = 12; store.set('rq', q); $$('.chip').forEach(x => x.classList.toggle('on', x === b)); render(); });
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
      <p class="muted small">Отвечает по клиническим рекомендациям, обзорам Cochrane и исследованиям PubMed. Ссылки на источники - по кнопке «📚 Показать источники» под ответом. ${filled(p) ? 'Учитывает вашу анкету.' : '<a href="#/talk">Расскажите о себе</a>, чтобы ответы были точнее.'}</p>
      <div id="chat">${chat.map(msgHtml).join('') || `<div class="chips">${['Что мне можно есть, а что нельзя?', 'Составь меню на день до 400 рублей', 'Можно ли мне фрукты при диабете?', 'Какую готовую еду мне можно покупать?', 'Помогают ли пробиотики при диарее?'].map(s => `<button class="chip q">${s}</button>`).join('')}</div>`}</div>
      <div class="ask"><textarea id="q" rows="2" aria-label="Ваш вопрос ИИ-помощнику" placeholder="Ваш вопрос..."></textarea><div class="row"><button class="btn gray" id="mic" aria-label="Спросить голосом">🎤</button><button class="btn" id="send">Спросить</button>${chat.length ? '<button class="btn gray" id="clr">Очистить</button>' : ''}</div><div id="micst" class="muted small"></div></div>`;
    micButton($('#q'), $('#mic'), $('#micst'));
    $('#mic').innerHTML = '🎤';
    $$('.chip.q').forEach(b => b.onclick = () => { $('#q').value = b.textContent; send(); });
    if ($('#clr')) $('#clr').onclick = () => { store.set('chat', []); views.ai(); };
    const send = async () => {
      const text = $('#q').value.trim(); if (!text) return;
      const c = store.get('chat', []); c.push({role: 'user', content: text}); store.set('chat', c);
      $('#chat').innerHTML = c.map(msgHtml).join('') + '<div class="spinner"></div><p class="muted small center" id="aist"></p>'; $('#q').value = ''; $('#send').disabled = true;
      window.scrollTo(0, document.body.scrollHeight);
      try {
        let refs = {};
        $('#aist').textContent = '🔎 Ищу исследования в PubMed и Cochrane...';
        const prevQ = c.filter(m => m.role === 'user').slice(-3, -1).map(m => m.content);
        try { refs = await findEvidence(prevQ.length ? `Текущий вопрос: ${text.slice(0, 3000)}\nПредыдущие вопросы (для контекста): ${prevQ.map(q => q.slice(0, 1200)).join(' | ')}` : text); } catch (e) { refs = {}; }
        const nf = Object.keys(refs).length;
        $('#aist').textContent = nf ? `📚 Нашёл научных работ: ${nf}. Сверяю с клиническими рекомендациями и готовлю ответ...` : '✍️ Готовлю ответ по клиническим рекомендациям...';
        const hist = c.filter(m => m.role === 'user' || m.role === 'assistant').slice(-10).map(({role, content}) => ({role, content}));
        const sys = systemChat(profile(), Object.values(refs), [text, ...prevQ].join("\n")), draft = await askAI(sys, hist, false);
        $('#aist').textContent = '🧐 Проверяю ответ: ищу ошибки и сверяю с источниками...';
        const chk = await selfCheck(sys, hist, draft);
        const used = withSources(chk.text, refs).used.filter(k => refs[k]);
        c.push({role: 'assistant', content: chk.text, refs: Object.fromEntries(used.map(k => [k, refs[k]])), issues: chk.issues, checked: chk.checked}); store.set('chat', c.slice(-30));
      } catch (e) { c.push({role: 'error', content: e.message}); }
      views.ai(); window.scrollTo(0, document.body.scrollHeight);
      const last = $$('.msg.a'); if (last.length) last[last.length - 1].scrollIntoView({block: 'start'});
    };
    $('#send').onclick = send;
    const pending = sessionStorage.getItem('ask'); if (pending) { sessionStorage.removeItem('ask'); $('#q').value = pending; send(); }
  },

  style() {
    setTab('');
    const p = profile();
    const radio = (name, val, cur, label, sub) => `<label class="opt"><input type="radio" name="${name}" value="${val}" ${String(cur) === String(val) ? 'checked' : ''}><span><b>${label}</b>${sub ? `<br><span class="muted small">${sub}</span>` : ''}</span></label>`;
    app.innerHTML = `<h1>🍽 Стратегия питания</h1>
      <p class="muted">Ответьте на 4 вопроса - план сразу подстроится под ваши ответы. Меню тоже учтёт их: если времени мало, будет больше быстрых блюд.</p>
      <h2>1. Как вам удобнее питаться?</h2>${Object.entries(STYLE).map(([k, v]) => radio('style', k, p.style, v[0] + ' ' + v[1], v[2])).join('')}
      <h2>2. Сколько времени в день готовы готовить?</h2><div class="seg">${TIMES.map(t => `<label><input type="radio" name="ct" value="${t[0]}" ${p.cookTime == t[0] ? 'checked' : ''}><span>${t[1]}</span></label>`).join('')}</div>
      <h2>3. Где вы обычно обедаете?</h2>${Object.entries(LUNCH).map(([k, v]) => radio('lunch', k, p.lunch, v)).join('')}
      <h2>4. Готовить заранее</h2><label class="chk"><input type="checkbox" id="batch" ${p.batch ? 'checked' : ''}> Готов(а) 1-2 раза в неделю готовить сразу на 2-3 дня</label>
      <div id="plan"></div>`;
    const upd = () => {
      const q = profile();
      q.style = ($('input[name=style]:checked') || {}).value || '';
      q.cookTime = +(($('input[name=ct]:checked') || {}).value || 30);
      q.lunch = ($('input[name=lunch]:checked') || {}).value || 'home';
      q.batch = $('#batch').checked;
      saveProfile(q); $('#plan').innerHTML = strategyHtml(q);
      const ask = $('#askst'); if (ask) ask.onclick = () => { sessionStorage.setItem('ask', 'Составь мне подробную стратегию питания на неделю с учётом того, как мне удобно питаться, моих болезней и бюджета: что готовить самому, что можно покупать готовым и как выбирать готовую еду.'); location.hash = '#/ai'; };
    };
    $$('#app input').forEach(i => i.onchange = upd);
    upd();
  },

  help() {
    setTab('help');
    const step = (n, title, items, link) => `<details class="step hstep"><summary class="h"><span class="n">${n}</span>${title}</summary><ol>${items.map(i => `<li>${i}</li>`).join('')}</ol>${link ? `<a class="btn gray sm" href="${link[0]}">${link[1]}</a>` : ''}</details>`;
    app.innerHTML = `<h1>📖 Инструкция</h1>
      <p>${APP_NAME} помогает питаться правильно с учётом ваших болезней, аллергий, бюджета и цен в вашем городе. Всё бесплатно. Пройдите эти шаги один раз - дальше приложение будет подсказывать само.</p>
      <div class="tip">Коротко: <b>1)</b> расскажите о себе → <b>2)</b> проверьте анкету → <b>3)</b> выберите, как удобно питаться → <b>4)</b> откройте меню и список покупок → <b>5)</b> готовьте по рецептам → <b>6)</b> спрашивайте ИИ.</div>
      ${step(1, 'Установите приложение на телефон', ['<b>Android (Chrome):</b> нажмите ⋮ справа вверху → «Добавить на главный экран».', '<b>iPhone (Safari):</b> нажмите кнопку «Поделиться» (квадрат со стрелкой) → «На экран «Домой»».', 'Теперь приложение открывается с иконки, как обычное. Меню и рецепты работают даже без интернета.'])}
      ${step(2, 'Расскажите о себе - голосом или текстом', ['Откройте вкладку <b>🎤 О себе</b> внизу.', 'Нажмите <b>«Говорить»</b> и разрешите доступ к микрофону. Говорите спокойно, как врачу.', 'Расскажите: что беспокоит и какие болезни; пол, возраст, рост, вес; аллергии; город; сколько готовы тратить на еду (в день, неделю или месяц); готовите сами или покупаете готовое; что хотите получить.', 'Нажмите <b>«Остановить»</b>, потом <b>«Разобрать и заполнить анкету»</b>. ИИ сам заполнит анкету.', 'Если появилось предупреждение ⚠️ - не откладывайте визит к врачу.', 'Нажмите <b>«Применить и составить меню»</b>.'], ['#/talk', '🎤 Рассказать о себе'])}
      ${step(3, 'Проверьте анкету', ['Нажмите 👤 вверху экрана. Анкета идёт по шагам: 5 коротких экранов, внизу кнопки «Назад» и «Далее».', 'Шаг 1: пол, возраст, рост и вес. Сразу появится <b>ИМТ</b> (индекс массы тела) - он показывает, подходит ли вес к росту, и какой вес для вас здоровый. ИМТ учитывают меню, советы и ИИ.', 'Шаг 2: сколько вы двигаетесь и цель. Не знаете цель - оставьте «Подберите за меня»: приложение выберет её по ИМТ и болезням.', 'Шаг 3: болезни - начните вводить название в поиске (только диагнозы врача).', 'Шаг 4: аллергия - нажмите на продукты, от которых плохо.', 'Шаг 5: город, бюджет и на сколько человек. Нажмите <b>«Сохранить и составить меню»</b>.'], ['#/profile', '👤 Открыть анкету'])}
      ${step(4, 'Выберите, как вам удобно питаться', ['Откройте <b>🍽 Стратегию питания</b> (на главной).', 'Выберите: готовлю сам(а), смешанно или покупаю готовое.', 'Укажите, сколько времени есть на готовку и где обедаете.', 'Приложение составит план: что готовить, что покупать, как выбирать готовую еду, сколько это стоит.'], ['#/style', '🍽 Стратегия питания'])}
      ${step(5, 'Откройте меню на день, неделю или месяц', ['Вкладка <b>📅 Меню</b>. Сверху выберите срок: на день, на неделю или на месяц.', 'Не нравится блюдо - нажмите 👎 рядом с ним, меню подберёт замену. Вернуть блюдо можно в ⚙ Настройках.', 'Кнопка <b>📤 Отправить</b> - переслать меню родным или врачу в мессенджер. Под нормой калорий указано, сколько вам пить воды в день.', 'Сомневаетесь в продукте - откройте <b>✅ Можно или нельзя?</b> на главной: там видно, подходит ли продукт при ваших болезнях и аллергиях.', 'Вверху - ваша норма: калории, белки, жиры, углеводы, соль.', 'Ниже - стоимость в вашем городе и укладываемся ли в бюджет.', 'Нажмите на любое блюдо - откроется рецепт.', 'Не нравится меню - нажмите <b>«Другое меню»</b>. Нужна бумага - <b>«Печать»</b>.', 'Внизу - советы по вашим болезням со ссылками на рекомендации.'], ['#/menu', '📅 Меню'])}
      ${step(6, 'Купите продукты по списку', ['В меню нажмите <b>🛒 Покупки</b>.', 'Кнопка <b>📤 Отправить список</b> перешлёт то, что ещё не куплено - удобно, если в магазин идёт кто-то из семьи.', 'Список уже посчитан на выбранный срок и количество человек, с примерной ценой.', 'Цены в вашем магазине другие? Впишите свои в ⚙️ Настройках - всё пересчитается.'], ['#/shop', '🛒 Покупки'])}
      ${step(7, 'Готовьте по пошаговым рецептам', ['Вкладка <b>🥣 Рецепты</b>. Есть поиск и фильтр «подходит мне».', 'Кнопками − и + выберите число порций - граммы пересчитаются.', 'Отмечайте шаги галочкой «Сделано», чтобы не сбиться.'], ['#/recipes', '🥣 Рецепты'])}
      ${step(8, 'Спрашивайте ИИ-помощника', ['Вкладка <b>💬 ИИ</b>. Пишите или нажмите 🎤 и спросите голосом. Например: «Можно ли мне виноград при диабете?»', 'ИИ знает вашу анкету и отвечает по клиническим рекомендациям, обзорам Cochrane и исследованиям PubMed.', 'Перед ответом ИИ сам проверяет свой черновик: ищет ошибки и сверяет с источниками. Что он исправил - видно по кнопке «🔍 Проверка ответа».', 'Номера [1], [2] в ответе - это ссылки на доказательства. Нажмите <b>«📚 Показать источники»</b> под ответом, чтобы увидеть, откуда взята информация.', 'Ответ ИИ - подсказка, а не назначение. Лекарства меняет только врач.'], ['#/ai', '💬 Спросить ИИ'])}
      ${step(9, 'Добавляйте анализы', ['Вкладка <b>🧪 Анализы</b> → <b>«Добавить анализы»</b>.', 'Сфотографируйте бланк, вставьте текст или введите показатели вручную. Обязательно сверьте цифры с бланком.', 'Если на бланке есть норма (референсный интервал) - впишите её: у каждой лаборатории нормы немного свои.', 'Приложение покажет: ✅ норма, ⬆️ выше, ⬇️ ниже, и что изменилось с прошлого раза.', 'Нажмите <b>«Разобрать с ИИ»</b> - он простыми словами объяснит, что это значит и что делать, и сам проверит свой ответ по источникам.', 'Опасные значения подсвечиваются красным - тогда сразу звоните врачу.'], ['#/labs', '🧪 Открыть анализы'])}
      ${step(10, 'Ведите дневник', ['Вкладка <b>📔 Дневник</b> внизу.', 'Отмечайте, что съели по меню, и нажимайте <b>+</b> за каждый стакан воды.', 'Записывайте вес, давление, пульс и сахар. Опасные значения приложение сразу подсветит и подскажет, что делать.', 'Через несколько дней появятся графики. ИИ-помощник видит сводку дневника и советует точнее.'], ['#/diary', '📔 Открыть дневник'])}
      ${step(11, 'Включите напоминания', ['Откройте <b>⏰ Напоминания</b> на главной.', 'Выберите время еды, воды, лекарств и дату анализов, нажмите «Сохранить».', 'Нажмите <b>«📅 Добавить в календарь телефона»</b> - напоминания придут, даже если приложение закрыто.'], ['#/remind', '⏰ Напоминания'])}
      ${step(12, 'Отметьте лекарства', ['Откройте <b>💊 Лекарства и еда</b> на главной.', 'Отметьте, что принимаете. Появятся советы: как пить таблетку и с какой едой её не сочетать.', 'Это учтут ИИ-помощник и проверка «Можно или нельзя?».'], ['#/meds', '💊 Лекарства и еда'])}
      ${step(13, 'Покажите отчёт врачу', ['Откройте <b>🩺 Отчёт для врача</b> на главной или в дневнике.', 'Там анкета, лекарства, анализы и дневник за 30 дней на одной странице.', 'Нажмите «Печать / PDF» или «Отправить текстом».'], ['#/report', '🩺 Отчёт для врача'])}
      ${step(14, 'Пройдите Школу питания', ['Откройте <b>🎓 Школа питания</b> на главной.', 'Короткие уроки по вашим болезням: диабет, давление, почки, основы питания.', 'В конце - мини-тест из 3-4 вопросов.'], ['#/school', '🎓 Школа питания'])}
      <h2>Как получить максимум пользы</h2>
      <ul class="plain">
        <li>✅ Взвешивайтесь раз в 1-2 недели и обновляйте вес в анкете - норма пересчитается.</li>
        <li>✅ Новый диагноз или анализы - обновите анкету и спросите ИИ, что изменить.</li>
        <li>✅ Покажите меню своему врачу - особенно при болезнях почек, печени, беременности и у детей.</li>
        <li>✅ Пейте воду, если врач не ограничил жидкость. Меньше соли и сахара - это работает при большинстве болезней.</li>
        <li>✅ Мало денег - не урезайте калории. Меню само подберёт дешёвые продукты: крупы, бобовые, яйца, сезонные овощи.</li>
      </ul>
      <h2>Частые вопросы</h2>
      <details><summary>Это бесплатно?</summary><p>Да, полностью. Регистрация не нужна.</p></details>
      <details><summary>Где хранятся мои данные?</summary><p>Только на вашем телефоне. Для ответа ИИ вопрос и анкета отправляются в GigaChat - не пишите имя, фамилию и адрес. Удалить всё можно в ⚙️ Настройках.</p></details>
      <details><summary>Микрофон не работает</summary><p>Разрешите доступ к микрофону в настройках браузера. В Яндекс.Браузере проще нажать микрофон на клавиатуре телефона и говорить - текст появится в поле.</p></details>
      <details><summary>ИИ не отвечает</summary><p>Проверьте интернет и подождите минуту - бесплатный ИИ иногда занят. Меню, покупки и рецепты работают и без ИИ.</p></details>
      <details><summary>Можно ли лечиться только приложением?</summary><p>Нет. Питание помогает лечению, но не заменяет врача и лекарства. При боли в груди, крови в стуле или рвоте, потере сознания - звоните 103.</p></details>
      <details><summary>Почему цены отличаются от магазина?</summary><p>Цены примерные, по эконом-сегменту сетевых магазинов. Впишите свои цены в ⚙️ Настройках.</p></details>
      ${DISCLAIMER}`;
  },

  sources() {
    setTab('');
    app.innerHTML = `<h1>Доказательная база</h1><p class="muted">Рекомендации приложения основаны на этих документах. Ссылки ведут на официальные сайты и PubMed.</p>
      <p class="small">Метки у советов: ${Object.keys(LV).map(lvSpan).join(' ')}. Нашли ошибку - нажмите ⚑ рядом с советом.</p><div class="hint"><b>Насколько можно доверять:</b><ol><li><b>Клинические рекомендации</b> (Минздрав РФ, ВОЗ, ESPEN, ADA, ESC, KDIGO) - решения экспертов по всем исследованиям. Основа приложения.</li><li><b>Обзоры Cochrane</b> - самые строгие сводки всех исследований по вопросу.</li><li><b>Мета-анализы и систематические обзоры PubMed</b> - объединяют результаты многих исследований.</li></ol>ИИ-помощник при каждом вопросе дополнительно ищет свежие обзоры Cochrane и мета-анализы в PubMed и показывает их по кнопке «Показать источники».</div>
      <ol class="srclist">${Object.entries(SRC).map(([, v]) => `<li><a href="${esc(v.u)}" target="_blank" rel="noopener">${esc(v.t)}</a></li>`).join('')}</ol>
      <p class="muted small">Состав продуктов: Скурихин И.М. «Химический состав российских пищевых продуктов», USDA FoodData Central. Цены - ориентировочные, эконом-сегмент сетевых магазинов, пересчитаны по относительной стоимости продуктовой корзины в городах.</p>${DISCLAIMER}`;
  },

  check() {
    setTab('');
    const p = profile(), R = rules(p), names = p.conds.map(id => cond[id] && cond[id].n).filter(Boolean);
    const alg = p.allergies.map(id => (window.ALLERGENS.find(a => a[0] === id) || [])[1]).filter(Boolean);
    const all = FOODS.map(f => [f, foodVerdict(f, p, R)]), ic = {no: '⛔', lim: '⚠️', ok: '✅'};
    let fl = '', shown = 20;
    app.innerHTML = `<h1>✅ Можно или нельзя?</h1>
      <p class="muted small">${names.length || alg.length ? 'Проверка по анкете: ' + esc(names.concat(alg).join(', ')) + '.' : 'В анкете нет болезней и аллергий - проверка общая. <a href="#/profile">Заполнить анкету</a>'}</p>
      <a class="btn gray block" href="#/label">📷 Проверить этикетку из магазина</a>
      <input type="search" id="cq" aria-label="Найти продукт" placeholder="Найти продукт: гречка, банан, творог..." autocomplete="off">
      <div class="seg" id="cf">${[['', 'Все'], ['no', '⛔ Нельзя'], ['lim', '⚠️ Осторожно'], ['ok', '✅ Можно']].map(([k, v]) => `<label><input type="radio" name="cf" value="${k}" ${k ? '' : 'checked'}><span>${v}</span></label>`).join('')}</div>
      <div id="cl"></div>
      <div class="tip">Нет нужного продукта или блюда? Спросите <a href="#/ai">ИИ-помощника</a>, например: «Можно ли мне виноград?»</div>${DISCLAIMER}`;
    const draw = () => {
      const s = $('#cq').value.trim().toLowerCase(), l = all.filter(([f, v]) => (!fl || v[0] === fl) && (!s || f.n.toLowerCase().includes(s)));
      $('#cl').innerHTML = l.length ? l.slice(0, shown).map(([f, v]) => `<div class="vf ${v[0]}"><b>${ic[v[0]]} ${esc(f.n)}</b><div class="s">${esc(v[1])}</div></div>`).join('') : '<p class="muted">Ничего не нашлось.</p>';
      if (l.length > shown) { $('#cl').insertAdjacentHTML('beforeend', `<button class="btn gray block" id="cmore">Показать ещё (${l.length - shown})</button>`); $('#cmore').onclick = () => { shown += 40; draw(); }; }
    };
    $('#cq').oninput = () => { shown = 20; draw(); };
    $$('input[name=cf]').forEach(r => r.onchange = () => { fl = r.value; shown = 20; draw(); });
    draw();
  },

  diary(date) {
    setTab('diary');
    const p = profile(), today = isoDay(); date = /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date <= today ? date : today;
    const e = diaryGet(date), w = filled(p) ? waterInfo(p) : null, goal = w && w.d ? Math.round(w.d / 0.25) : 0;
    if (!e.meals && date === today && filled(p)) { try { const d = buildPlan(p, 1, store.get('seed', 1)).days[0]; e.meals = d.map(x => ({s: x.slot, n: x.d.n, id: x.d.id, ok: false})); diarySet(date, e); } catch (err) { } }
    const st = diaryStats(30), dts = st.r.map(x => x[0]), val = f => st.r.map(([, x]) => +f(x) > 0 ? +f(x) : null);
    const charts = [
      st.kg.length > 1 ? `<div class="card"><div class="t">⚖️ Вес</div>${chart(dts, [{v: val(x => x.kg), c: '#0f9f68', n: 'вес'}], 'кг')}</div>` : '',
      st.sys.length > 1 ? `<div class="card"><div class="t">🩺 Давление</div>${chart(dts, [{v: val(x => x.dia > 0 ? x.sys : 0), c: '#e0533d', n: 'верхнее'}, {v: val(x => x.sys > 0 ? x.dia : 0), c: '#3a7bd5', n: 'нижнее'}], 'мм рт. ст.')}</div>` : '',
      (st.gf.length + st.ga.length) > 1 ? `<div class="card"><div class="t">🩸 Сахар</div>${chart(dts, [{v: val(x => x.glu), c: '#8b5cf6', n: 'сахар'}], 'ммоль/л')}</div>` : ''].join('');
    const adh = st.meals ? r0(st.ate / st.meals * 100) : null;
    app.innerHTML = `<h1>📔 Дневник</h1>
      <div class="daynav"><a class="btn gray sm" href="#/diary/${addDays(date, -1)}">‹</a><b>${date === today ? 'Сегодня' : dateRu(date)}</b>${date < today ? `<a class="btn gray sm" href="#/diary/${addDays(date, 1)}">›</a>` : '<span></span>'}</div>
      <section class="glass"><div class="sec-h"><b>🍽 Что съели по меню</b>${e.meals ? `<span class="muted small">${e.meals.filter(m => m.ok).length} из ${e.meals.length}</span>` : ''}</div>
        ${e.meals ? e.meals.map((m, i) => `<label class="opt"><input type="checkbox" data-meal="${i}" ${m.ok ? 'checked' : ''}><span><b>${esc(m.s)}</b> · ${esc(m.n)}</span></label>`).join('') : `<p class="muted small">${filled(p) ? 'Меню на этот день не записано.' : 'Заполните <a href="#/profile">анкету</a> - появится меню, и здесь можно будет отмечать съеденное.'}</p>`}
        <input type="text" id="dfood" aria-label="Что ещё съели" placeholder="Съели что-то другое? Запишите" value="${esc(e.food || '')}"></section>
      <section class="glass"><div class="sec-h"><b>💧 Вода</b><span class="muted small">стакан = 250 мл</span></div>
        <div class="water"><button class="btn gray" id="wminus" aria-label="Минус стакан">−</button><div class="wv"><b id="wn">${e.water || 0}</b>${goal ? ` из ${goal}` : ''} стаканов<div class="wbar"><div style="width:${goal ? Math.min(100, (e.water || 0) / goal * 100) : 0}%"></div></div></div><button class="btn" id="wplus" aria-label="Плюс стакан">+</button></div>
        <p class="small muted">${w ? (w.d ? 'Цель на день - из вашей нормы воды.' : esc(w.t)) : 'Норма воды появится после анкеты.'}</p></section>
      <section class="glass"><div class="sec-h"><b>📏 Измерения</b></div>
        <div class="grid3"><label>Вес, кг<input type="text" inputmode="decimal" id="dkg" value="${esc(e.kg || '')}" placeholder="${esc(p.weight || '')}"></label>
          <label>Давление верх.<input type="number" inputmode="numeric" id="dsys" value="${esc(e.sys || '')}" placeholder="120"></label>
          <label>Давление нижн.<input type="number" inputmode="numeric" id="ddia" value="${esc(e.dia || '')}" placeholder="80"></label></div>
        <div class="grid3"><label>Пульс<input type="number" inputmode="numeric" id="dpul" value="${esc(e.pul || '')}" placeholder="70"></label>
          <label>Сахар, ммоль/л<input type="text" inputmode="decimal" id="dglu" value="${esc(e.glu || '')}" placeholder="5,5"></label>
          <label>Когда сахар<select id="dgluT">${[['fast', 'натощак'], ['after', 'после еды'], ['other', 'в другое время']].map(([k, v]) => `<option value="${k}" ${e.gluT === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <textarea id="dnote" aria-label="Заметка о самочувствии" placeholder="Самочувствие, симптомы, что было необычного">${esc(e.note || '')}</textarea>
        <button class="btn block" id="dsave">Сохранить</button><div id="dmsg">${flagHtml(bpFlag(+e.sys, +e.dia))}${flagHtml(gluFlag(+e.glu, e.gluT, p))}</div></section>
      ${st.r.length ? `<h2>📈 За 30 дней</h2>${adh != null ? `<div class="card"><div class="t">По меню съедено ${adh}% приёмов</div><div class="s">${adh >= 80 ? 'Отлично, так держать! 👍' : adh >= 50 ? 'Хорошо. Попробуйте заменить 👎 блюда, которые не нравятся.' : 'Меню не подходит? Нажмите 👎 у блюд, которые не нравятся, или выберите другую стратегию питания.'}</div></div>` : ''}${charts || '<p class="muted small">Графики появятся, когда будет хотя бы 2 измерения.</p>'}` : ''}
      <div class="links"><a href="#/report"><span>🩺</span><div><b>Отчёт для врача</b><small>анкета, анализы и дневник на одной странице</small></div></a><a href="#/remind"><span>⏰</span><div><b>Напоминания</b><small>еда, вода, лекарства, анализы</small></div></a></div>
      <p class="muted small">Данные дневника хранятся только на вашем телефоне. ИИ-помощник видит краткую сводку за 14 дней, чтобы давать точнее советы.</p>`;
    const save = (rerender) => {
      const x = diaryGet(date);
      x.food = $('#dfood').value.trim(); x.note = $('#dnote').value.trim(); x.gluT = $('#dgluT').value;
      [['kg', 'dkg'], ['sys', 'dsys'], ['dia', 'ddia'], ['pul', 'dpul'], ['glu', 'dglu']].forEach(([k, id]) => { const v = num($('#' + id).value); if (v != null && v > 0) x[k] = v; else delete x[k]; });
      diarySet(date, x); if (rerender) views.diary(date);
      return x;
    };
    $$('[data-meal]').forEach(c => c.onchange = () => { const x = diaryGet(date); x.meals[+c.dataset.meal].ok = c.checked; diarySet(date, x); views.diary(date); });
    const water = d => { const x = diaryGet(date); x.water = Math.max(0, (x.water || 0) + d); diarySet(date, x); $('#wn').textContent = x.water; if (goal) $('.wbar div').style.width = Math.min(100, x.water / goal * 100) + '%'; };
    $('#wplus').onclick = () => water(1); $('#wminus').onclick = () => water(-1);
    $('#dsave').onclick = () => {
      const x = save(false), b = bpFlag(+x.sys, +x.dia), g = gluFlag(+x.glu, x.gluT, p);
      const kgMsg = x.kg && date === today && filled(p) && Math.abs(x.kg - +p.weight) >= 0.5 ? `<div class="tip">В анкете вес ${esc(p.weight)} кг. <button class="btn sm" id="dkgup">Обновить вес в анкете</button> - норма калорий пересчитается.</div>` : '';
      $('#dmsg').innerHTML = '<div class="okbox">Сохранено ✔</div>' + flagHtml(b) + flagHtml(g) + kgMsg;
      if ($('#dkgup')) $('#dkgup').onclick = () => { saveProfile(Object.assign(profile(), {weight: x.kg})); $('#dmsg').innerHTML = '<div class="okbox">Вес в анкете обновлён ✔</div>'; };
    };
  },

  remind() {
    setTab('');
    const R = remGet(), perm = window.Notification ? Notification.permission : 'none';
    const p = profile(), myMeds = (p.meds || []).map(id => MED[id]).filter(Boolean);
    app.innerHTML = `<h1>⏰ Напоминания</h1>
      <p class="muted">Напомним поесть, выпить воды, принять лекарства и сдать анализы.</p>
      <div class="hint"><b>Как это работает:</b><ol><li><b>📅 В календарь телефона</b> - самый надёжный способ: напоминания придут, даже если приложение закрыто.</li><li><b>🔔 В приложении</b> - уведомление придёт, пока приложение открыто или свёрнуто.</li></ol></div>
      <section class="glass"><label class="opt"><input type="checkbox" id="rmeals" ${R.mealsOn ? 'checked' : ''}><span><b>🍽 Приёмы пищи</b></span></label>
        <div class="tgrid">${R.meals.map((m, i) => `<label class="tchip"><input type="checkbox" data-mon="${i}" ${m.on ? 'checked' : ''}><input type="time" data-mt="${i}" value="${esc(m.t)}"></label>`).join('')}</div></section>
      <section class="glass"><label class="opt"><input type="checkbox" id="rwater" ${R.water.on ? 'checked' : ''}><span><b>💧 Вода</b></span></label>
        <div class="grid3"><label>С<input type="time" id="rwf" value="${esc(R.water.from)}"></label><label>До<input type="time" id="rwt" value="${esc(R.water.to)}"></label><label>Каждые<select id="rwe">${[1, 1.5, 2, 3].map(h => `<option value="${h}" ${+R.water.every === h ? 'selected' : ''}>${String(h).replace('.', ',')} ч</option>`).join('')}</select></label></div>
        ${filled(p) && waterInfo(p) && !waterInfo(p).d ? `<p class="small muted">${esc(waterInfo(p).t)}</p>` : ''}</section>
      <section class="glass"><b>💊 Лекарства</b>
        <div id="rmeds">${R.meds.map((m, i) => `<div class="row mrow"><input type="text" data-mn="${i}" value="${esc(m.n)}" placeholder="Название"><input type="time" data-mtm="${i}" value="${esc(m.t)}"><button class="btn gray sm" data-mdel="${i}" aria-label="Удалить">✕</button></div>`).join('')}</div>
        <div class="row">${myMeds.filter(m => !R.meds.some(x => x.n === m.n.split(' (')[0])).map(m => `<button class="btn gray sm" data-madd="${esc(m.n.split(' (')[0])}">+ ${esc(m.n.split(' (')[0])}</button>`).join('')}<button class="btn gray sm" data-madd="">+ Добавить лекарство</button></div>
        <p class="small muted">Время приёма назначает врач. Как сочетать лекарство с едой - в разделе <a href="#/meds">💊 Лекарства и еда</a>.</p></section>
      <section class="glass"><b>🧪 Сдать анализы</b><div class="grid3"><label>Дата<input type="date" id="rld" value="${esc(R.lab.d)}"></label><label style="grid-column:span 2">Какие<input type="text" id="rln" value="${esc(R.lab.n)}" placeholder="Например: сахар, холестерин"></label></div></section>
      <button class="btn block" id="rsave">💾 Сохранить</button>
      <div class="row" style="margin-top:10px"><button class="btn block" id="rics">📅 Добавить в календарь телефона</button></div>
      <div class="row"><button class="btn gray block" id="rnot">${R.on && perm === 'granted' ? '🔔 Уведомления включены' : '🔔 Включить уведомления в приложении'}</button></div>
      <div id="rmsg"></div>
      <details><summary>Как добавить в календарь</summary><ol><li>Нажмите «📅 Добавить в календарь телефона».</li><li><b>iPhone:</b> выберите «Календарь» и нажмите «Добавить все».</li><li><b>Android:</b> выберите «Календарь» (или откройте скачанный файл .ics из уведомления или папки «Загрузки»).</li><li>Изменили время - добавьте заново, а старые события удалите в календаре.</li></ol></details>
      <p class="muted small">Сегодня напомним: ${remList().map(x => x.t + ' ' + x.title.replace(/^\S+ /, '')).join(', ') || 'ничего не выбрано'}.</p>`;
    const read = () => {
      const x = remGet();
      x.mealsOn = $('#rmeals').checked; x.meals = x.meals.map((m, i) => ({t: $(`[data-mt="${i}"]`).value || m.t, on: $(`[data-mon="${i}"]`).checked}));
      x.water = {on: $('#rwater').checked, from: $('#rwf').value || '09:00', to: $('#rwt').value || '21:00', every: +$('#rwe').value};
      x.meds = x.meds.map((m, i) => ({n: $(`[data-mn="${i}"]`).value.trim(), t: $(`[data-mtm="${i}"]`).value})).filter(m => m.n || m.t);
      x.lab = {d: $('#rld').value, n: $('#rln').value.trim()};
      store.set('rem', x); return x;
    };
    $$('[data-madd]').forEach(b => b.onclick = () => { const x = read(); x.meds.push({n: b.dataset.madd, t: '08:00'}); store.set('rem', x); views.remind(); });
    $$('[data-mdel]').forEach(b => b.onclick = () => { const x = read(); x.meds.splice(+b.dataset.mdel, 1); store.set('rem', x); views.remind(); });
    $('#rsave').onclick = () => { read(); views.remind(); $('#rmsg').innerHTML = '<div class="okbox">Сохранено ✔</div>'; };
    $('#rics').onclick = () => { read(); saveIcs(); };
    $('#rnot').onclick = async () => {
      const x = read();
      if (!window.Notification) { x.on = true; store.set('rem', x); $('#rmsg').innerHTML = '<div class="tip">Этот браузер не умеет показывать уведомления. Напоминания будут появляться внутри приложения, пока оно открыто. Надёжнее - добавить в календарь.</div>'; return; }
      const r = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      x.on = true; store.set('rem', x);
      $('#rmsg').innerHTML = r === 'granted' ? '<div class="okbox">Уведомления включены ✔ Они приходят, пока приложение открыто или свёрнуто.</div>' : '<div class="tip">Уведомления запрещены в браузере - напоминания будут появляться внутри приложения. Разрешить можно в настройках браузера для этого сайта.</div>';
      $('#rnot').textContent = '🔔 Уведомления включены';
    };
  },

  meds() {
    setTab('');
    const p = profile(), sel = new Set(p.meds || []);
    const groups = [...new Set(MEDS.map(m => m.g))];
    const card = m => `<div class="card"><div class="t">💊 ${esc(m.n)}</div><ul class="plain">${m.tips.map(t => `<li>${esc(t[0])} <span class="src">— ${srcTag(t[1], t[2])}</span></li>`).join('')}</ul></div>`;
    app.innerHTML = `<h1>💊 Лекарства и еда</h1>
      <p class="muted">Некоторые лекарства плохо сочетаются с едой или напитками. Отметьте, что вы принимаете, - приложение подскажет, что важно в питании. Это учтут ИИ-помощник и «Можно или нельзя?».</p>
      <div class="warn">Не меняйте лекарства, дозы и время приёма сами - только с врачом.</div>
      ${sel.size ? `<h2>Мои лекарства</h2>${MEDS.filter(m => sel.has(m.id)).map(card).join('')}<a class="btn gray block" href="#/remind">⏰ Напоминать о приёме</a>` : ''}
      <h2>Что вы принимаете?</h2>
      ${groups.map(g => `<h3>${esc(g)}</h3>${MEDS.filter(m => m.g === g).map(m => `<label class="opt"><input type="checkbox" data-med="${m.id}" ${sel.has(m.id) ? 'checked' : ''}><span>${esc(m.n)}</span></label>`).join('')}`).join('')}
      <div class="tip">Вашего лекарства нет в списке? Спросите <a href="#/ai">ИИ-помощника</a>: «Как сочетать [название] с едой?» - и обязательно прочитайте инструкцию к лекарству.</div>${DISCLAIMER}`;
    $$('[data-med]').forEach(c => c.onchange = () => {
      const q = profile(), s = new Set(q.meds || []), m = MED[c.dataset.med], cs = new Set(q.conds);
      c.checked ? s.add(m.id) : s.delete(m.id);
      if (m.cond) c.checked ? cs.add(m.cond) : cs.delete(m.cond);
      q.meds = [...s]; q.conds = [...cs]; saveProfile(q); views.meds();
    });
  },

  report() {
    setTab('');
    const p = profile(), ok = filled(p), c = ok ? calc(p) : null, st = diaryStats(30), rec = labRecs()[0];
    const al = p.allergies.map(id => (window.ALLERGENS.find(a => a[0] === id) || [])[1]).filter(Boolean);
    const row = (k, v) => v ? `<tr><th>${k}</th><td>${v}</td></tr>` : '';
    let menu = '';
    if (ok) try { menu = buildPlan(p, 1, store.get('seed', 1)).days[0].map(x => `<li>${esc(x.slot)}: ${esc(x.d.n)}</li>`).join(''); } catch (err) { }
    const last = st.r.filter(([, e]) => e.kg || e.sys || e.glu).slice(-14);
    app.innerHTML = `<div class="noprint"><h1>🩺 Отчёт для врача</h1><p class="muted">Покажите врачу на приёме или распечатайте. Имени в приложении нет - впишите его от руки.</p>
      <div class="row"><button class="btn" id="rpr">🖨 Печать / PDF</button><button class="btn gray" id="rsh">📤 Отправить текстом</button></div></div>
      <div class="report" id="rep">
      <h2>Сводка по питанию и самоконтролю</h2><p class="small">Составлено ${dateRu(isoDay())} в приложении «${APP_NAME}». ФИО: ____________________________</p>
      <h3>Пациент</h3><table>${row('Пол, возраст', ok ? `${p.sex === 'm' ? 'мужской' : 'женский'}, ${esc(p.age)} лет` : '')}${row('Рост, вес', ok ? `${esc(p.height)} см, ${esc(p.weight)} кг` : '')}${row('ИМТ', ok ? esc(bmiText(p)) : '')}
        ${row('Болезни и состояния', esc(p.conds.map(id => cond[id] && cond[id].n).filter(Boolean).join('; ')) || 'не указаны')}${row('Аллергии, непереносимость', esc(al.join('; ')) || 'нет')}
        ${row('Лекарства', esc((p.meds || []).map(id => MED[id] && MED[id].n).filter(Boolean).join('; ')) || 'не указаны')}${row('Особенности', 'питание халяль')}</table>
      ${ok ? `<h3>Расчёт питания</h3><table>${row('Калории', c.kcal + ' ккал/сут')}${row('Белки / жиры / углеводы', `${r0(c.prot)} / ${r0(c.fat)} / ${r0(c.carb)} г (белок ${c.protK.toFixed(1)} г/кг)`)}${row('Соль, клетчатка', `до ${c.salt.toFixed(1).replace('.', ',')} г, от ${c.fiber} г`)}${row('Цель по весу', {lose: 'снижение', keep: 'поддержание', gain: 'набор'}[c.goal])}${row('Вода', waterInfo(p) ? esc(waterInfo(p).t) : '')}</table>` : ''}
      <h3>Дневник за 30 дней</h3>${st.r.length ? `<p>${esc(diaryText(30))}.</p>
        ${last.length ? `<table><tr><th>Дата</th><th>Вес</th><th>АД</th><th>Пульс</th><th>Сахар</th></tr>${last.map(([d, e]) => `<tr><td>${dateRu(d)}</td><td>${e.kg ? fx1(e.kg) : ''}</td><td>${e.sys && e.dia ? e.sys + '/' + e.dia : ''}</td><td>${e.pul || ''}</td><td>${e.glu ? fx1(e.glu) + (e.gluT === 'fast' ? ' натощак' : e.gluT === 'after' ? ' после еды' : '') : ''}</td></tr>`).join('')}</table>` : ''}
        ${st.r.filter(([, e]) => e.note).slice(-5).map(([d, e]) => `<p class="small"><b>${dateRu(d)}:</b> ${esc(e.note)}</p>`).join('')}` : '<p class="muted">Записей нет.</p>'}
      ${(ms => ms ? `<p><b>Проверка на недоедание (MST)</b> от ${dateRu(ms.date)}: ${ms.score} из 5 - ${ms.score >= 2 ? 'есть риск недоедания' : 'риска нет'}.</p>` : '')(mstGet())}
      <h3>Последние анализы</h3>${rec ? `<p class="small">${dateRu(rec.date)}${rec.lab ? ', ' + esc(rec.lab) : ''}</p><table><tr><th>Показатель</th><th>Значение</th><th>Норма</th><th>Было</th></tr>${rec.items.map(it => { const e = labEval(it, p), pr = labPrev(rec, it); return `<tr><td>${esc(labName(it))}</td><td>${ST[e.st][0]} ${esc(it.v)} ${esc(it.u || '')}${e.crit ? ' ⚠️' : ''}</td><td class="small">${esc(e.range.replace(/^[^:]+: /, ''))}</td><td class="small">${pr ? esc(pr.it.v) + ' (' + dateRu(pr.r.date) + ')' : ''}</td></tr>`; }).join('')}</table>` : '<p class="muted">Анализов нет.</p>'}
      ${menu ? `<h3>Пример меню на день</h3><ul class="plain">${menu}</ul>` : ''}
      <h3>Вопросы к врачу</h3><textarea id="rq" class="noprint" placeholder="Что хотите спросить у врача">${esc(store.get('repq', ''))}</textarea><div class="printonly" id="rqp">${esc(store.get('repq', '')).replace(/\n/g, '<br>') || '<br><br><br>'}</div>
      <p class="small muted">Расчёты по клиническим рекомендациям (ВОЗ, ESPEN, ADA, ESC, KDIGO и др.). Самоконтроль пациента, не медицинский документ.</p></div>`;
    $('#rq').oninput = () => { store.set('repq', $('#rq').value); $('#rqp').innerHTML = esc($('#rq').value).replace(/\n/g, '<br>'); };
    $('#rpr').onclick = () => window.print();
    $('#rsh').onclick = () => shareText('Отчёт для врача', $('#rep').innerText.replace(/\n{3,}/g, '\n\n'));
  },

  school(id) {
    setTab('');
    const p = profile(), prog = store.get('school', {}), L = SCHOOL.find(x => x.id === id);
    if (!L) {
      const mine = SCHOOL.filter(x => x.c.some(c => p.conds.includes(c))), rest = SCHOOL.filter(x => !mine.includes(x));
      const item = x => `<a class="card lesson" href="#/school/${x.id}"><span class="le">${x.e}</span><div><div class="t">${esc(x.n)}</div><div class="s">${x.cards.length} карточек · тест из ${x.quiz.length} вопросов${prog[x.id] != null ? ` · ✅ ${prog[x.id]} из ${x.quiz.length}` : ''}</div></div></a>`;
      app.innerHTML = `<h1>🎓 Школа питания</h1><p class="muted">Короткие уроки на 3 минуты по клиническим рекомендациям и мини-тест: проверьте себя.</p>
        ${mine.length ? `<h2>Советуем вам</h2>${mine.map(item).join('')}<h2>Другие уроки</h2>` : ''}${rest.map(item).join('')}${DISCLAIMER}`;
      return;
    }
    app.innerHTML = `<h1>${L.e} ${esc(L.n)}</h1>
      ${L.cards.map((c, i) => `<div class="card lcard"><div class="t"><span class="ln">${i + 1}</span>${esc(c[0])}</div><p>${esc(c[1])}</p><div class="src">${srcTag(c[2], c[3])}</div></div>`).join('')}
      <h2>✍️ Проверьте себя</h2><div id="quiz">${L.quiz.map((q, i) => `<div class="card qz" data-q="${i}"><b>${i + 1}. ${esc(q.q)}</b>${q.a.map((a, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"><span>${esc(a)}</span></label>`).join('')}<div class="qe"></div></div>`).join('')}</div>
      <button class="btn block" id="qchk">Проверить ответы</button><div id="qres"></div>
      <a class="btn gray block" href="#/school" style="margin-top:10px">← Все уроки</a>${DISCLAIMER}`;
    $('#qchk').onclick = () => {
      let score = 0, miss = 0;
      L.quiz.forEach((q, i) => {
        const v = $(`input[name=q${i}]:checked`), box = $(`[data-q="${i}"]`), ok = v && +v.value === q.r;
        if (!v) miss++; if (ok) score++;
        box.classList.toggle('good', !!ok); box.classList.toggle('bad', !!v && !ok);
        box.querySelector('.qe').innerHTML = v ? `<div class="${ok ? 'okbox' : 'tip'}">${ok ? '✅ Верно.' : '❌ Правильно: ' + esc(q.a[q.r]) + '.'} ${esc(q.e)}</div>` : '';
      });
      if (miss) { $('#qres').innerHTML = `<div class="tip">Ответьте на все вопросы (осталось ${miss}).</div>`; return; }
      prog[L.id] = Math.max(prog[L.id] || 0, score); store.set('school', prog);
      $('#qres').innerHTML = `<div class="${score === L.quiz.length ? 'okbox' : 'tip'}"><b>${score} из ${L.quiz.length}</b> ${score === L.quiz.length ? '🎉 Отлично! Вы знаете главное.' : '- прочитайте карточки ещё раз и попробуйте снова.'}</div>`;
    };
  },

  healthy() {
    setTab('');
    const H = window.HEALTHY, p = profile(), ok = filled(p), c = ok ? calc(p) : null, w = ok ? waterInfo(p) : null;
    const chronic = p.conds.map(id => cond[id]).filter(x => x && x.g !== 'Общее');
    const card = x => `<div class="lcard"><b>${esc(x[0])}</b><p>${esc(x[1])}</p><div class="src">${srcTag(x[2])}</div></div>`;
    app.innerHTML = `<h1>🥗 Здоровое питание</h1>
      <p class="muted">Простые правила для всех, у кого нет хронических болезней: как питаться, чтобы дольше оставаться здоровым. По рекомендациям ВОЗ и других авторитетных организаций.</p>
      ${chronic.length ? `<div class="tip">У вас отмечены болезни (${esc(chronic.map(x => x.n).join(', '))}). Общие правила при них могут меняться - меню и советы приложения уже учитывают ваши болезни.</div>` : ''}
      <section class="glass"><div class="sec-h"><b>📊 Мои нормы на день</b></div>${ok ? `<div class="kpis"><div><b>${c.kcal}</b><span>ккал</span></div><div><b>${r0(c.prot)} г</b><span>белка</span></div><div><b>${c.fiber} г</b><span>клетчатки</span></div><div><b>до ${c.salt.toFixed(1).replace('.', ',')} г</b><span>соли</span></div></div><p class="small muted">${esc(bmiText(p))}${w ? '. ' + esc(w.t) : ''}</p>${c.warns.map(x => `<div class="warn">${esc(x)}</div>`).join('')}` : '<p class="small">Заполните <a href="#/profile">анкету</a> - покажем ваши калории, белок, воду и ИМТ.</p>'}
        <div class="row"><a class="btn" href="#/menu">📅 Меню здорового питания</a><a class="btn gray" href="#/school/base">🎓 Пройти тест</a></div></section>
      ${H.topics.map((t, i) => `<details class="hsec" ${i === 0 ? 'open' : ''}><summary><span>${t.e}</span> ${esc(t.n)}</summary>${t.cards.map(card).join('')}</details>`).join('')}
      <details class="hsec"><summary><span>👨‍👩‍👧</span> Питание в разном возрасте</summary>${H.ages.map(a => card([a.e + ' ' + a.n, a.t, a.s])).join('')}</details>
      <details class="hsec"><summary><span>❓</span> Мифы о питании</summary>${H.myths.map(m => `<div class="lcard"><b>❌ ${esc(m[0])}</b><p>✅ ${esc(m[1])}</p><div class="src">${srcTag(m[2])}</div></div>`).join('')}</details>
      <div class="links"><a href="#/check"><span>✅</span><div><b>Можно или нельзя?</b><small>проверьте любой продукт</small></div></a><a href="#/ai"><span>🤖</span><div><b>Спросить ИИ-помощника</b><small>ответ со ссылками на источники</small></div></a></div>
      <p class="small muted">Метки у советов: ${Object.keys(LV).filter(k => k !== 'mine').map(lvSpan).join(' ')}</p>${DISCLAIMER}`;
  },

  mine() {
    setTab('');
    const ms = mineAll();
    app.innerHTML = `<h1>📂 Мои материалы</h1>
      <p class="muted">Добавьте статьи, методички, клинические рекомендации или советы вашего врача. ИИ-помощник будет учитывать их в ответах и пометит, что сведения взяты из вашего материала.</p>
      <div class="hint small">Материалы хранятся только на этом телефоне. Когда вы задаёте вопрос ИИ, подходящие отрывки (до 6000 знаков) отправляются вместе с вопросом. Не добавляйте документы с именами и личными данными. ИИ сверяет ваши материалы с клиническими рекомендациями и скажет, если они противоречат друг другу.</div>
      <section class="glass"><b>➕ Добавить материал</b>
        <label>Название<input type="text" id="mt" placeholder="Например: Клинические рекомендации по диабету 2025"></label>
        <label>Что это<select id="mk">${Object.entries(MINE_KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>Ссылка на источник (если есть)<input type="url" id="mu" placeholder="https://..."></label>
        <label>Текст<textarea id="mx" rows="7" placeholder="Вставьте текст или загрузите файл ниже"></textarea></label>
        <label class="btn gray block">📄 Загрузить файл (PDF, TXT)<input type="file" id="mf" accept=".pdf,.txt,.md,text/plain,application/pdf" hidden></label>
        <div id="mmsg"></div><button class="btn block" id="msave">💾 Сохранить</button></section>
      ${ms.length ? `<h2>Сохранено (${ms.length})</h2>${ms.map(m => `<div class="card"><div class="t">${esc(m.t)}</div><div class="s">${esc(MINE_KIND[m.kind])} · ${dateRu(m.d)} · ${m.txt.length.toLocaleString('ru-RU')} знаков${m.u ? ` · <a href="${esc(m.u)}" target="_blank" rel="noopener">ссылка</a>` : ''}</div>
        <label class="opt"><input type="checkbox" data-mon="${m.id}" ${m.on !== false ? 'checked' : ''}><span>Учитывать в ответах ИИ</span></label>
        <details><summary>Показать текст</summary><p class="small pre">${esc(m.txt.slice(0, 3000))}${m.txt.length > 3000 ? '…' : ''}</p></details>
        <button class="btn gray sm" data-mdel="${m.id}">🗑 Удалить</button></div>`).join('')}` : ''}
      <div class="tip">Хотите, чтобы материал вошёл в приложение для всех пользователей? Пришлите его разработчику: его проверят и добавят в базу знаний со ссылкой на источник.</div>`;
    $('#mf').onchange = async () => {
      const f = $('#mf').files[0]; if (!f) return;
      if (!$('#mt').value.trim()) $('#mt').value = f.name.replace(/\.[^.]+$/, '');
      $('#mmsg').innerHTML = '<div class="spinner"></div><p class="small muted center" id="mpr">Читаю файл...</p>';
      try {
        const t = /pdf$/i.test(f.name) || f.type === 'application/pdf' ? await pdfText(f, n => { const e = $('#mpr'); if (e) e.textContent = 'Читаю PDF: ' + n + '%'; }) : await f.text();
        $('#mx').value = t; $('#mmsg').innerHTML = t.length > 50 ? `<div class="okbox">Прочитано ${t.length.toLocaleString('ru-RU')} знаков. Проверьте текст и нажмите «Сохранить».</div>${/\[Прочитаны первые \d+ страниц/.test(t) ? '<div class="tip">PDF больше 200 страниц: прочитаны только первые 200. Остальное добавьте отдельным материалом.</div>' : ''}${t.length > MINE_MAX ? `<div class="tip">Текст длиннее ${MINE_MAX.toLocaleString('ru-RU')} знаков: сохранится только начало. Разделите документ на несколько материалов.</div>` : ''}` : '<div class="tip">В файле почти нет текста. Если это скан, скопируйте текст вручную.</div>';
      } catch (e) { $('#mmsg').innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
    };
    $('#msave').onclick = () => {
      const t = $('#mt').value.trim(), txt = $('#mx').value.trim(), u = $('#mu').value.trim();
      if (!t || txt.length < 20) { $('#mmsg').innerHTML = '<div class="tip">Укажите название и вставьте текст (хотя бы пару предложений).</div>'; return; }
      if (txt.length > MINE_MAX && !confirm(`Текст длиннее ${MINE_MAX.toLocaleString('ru-RU')} знаков. Сохранить только начало? Остальное можно добавить отдельным материалом.`)) return;
      if (u && !/^https?:\/\//i.test(u)) { $('#mmsg').innerHTML = '<div class="tip">Ссылка должна начинаться с https://</div>'; return; }
      const list = mineAll(); list.push({id: Date.now().toString(36), t, kind: $('#mk').value, u, txt: txt.slice(0, MINE_MAX), on: true, d: isoDay()});
      try { store.set('mine', list); } catch (e) { $('#mmsg').innerHTML = '<div class="warn">Не хватает места в памяти телефона. Удалите старые материалы или сократите текст.</div>'; return; }
      syncMine(); views.mine();
    };
    $$('[data-mon]').forEach(c => c.onchange = () => { store.set('mine', mineAll().map(m => m.id === c.dataset.mon ? Object.assign(m, {on: c.checked}) : m)); });
    $$('[data-mdel]').forEach(b => b.onclick = () => { if (!confirm('Удалить материал?')) return; store.set('mine', mineAll().filter(m => m.id !== b.dataset.mdel)); syncMine(); views.mine(); });
  },

  label() {
    setTab('');
    const p = profile();
    app.innerHTML = `<h1>📷 Проверка этикетки</h1>
      <p class="muted">Сфотографируйте состав и таблицу «Пищевая ценность» или вставьте их текстом. Приложение проверит аллергены из анкеты, соль, сахар и жиры на 100 г${p.conds.some(c => ['ckd35', 'dialysis'].includes(c)) ? ', фосфаты и хлорид калия' : ''}.</p>
      <label class="btn block">📷 Сфотографировать или выбрать фото<input type="file" id="lph" accept="image/*" capture="environment" hidden></label>
      <div class="muted small" id="lst"></div>
      <textarea id="ltx" rows="6" aria-label="Текст этикетки" placeholder="Например: Состав: мука пшеничная, сахар, масло растительное, соль... Пищевая ценность на 100 г: жиры 18 г, в т.ч. насыщенные 7 г, сахара 25 г, соль 1,2 г"></textarea>
      <button class="btn block" id="lgo">Проверить</button><div id="lres"></div>
      <p class="small muted">Если текст распознался с ошибками, исправьте его перед проверкой. Нормы «много / мало» на 100 г - по правилам NHS. Решение о продукте при болезни принимайте вместе с врачом.</p>${DISCLAIMER}`;
    const ic = {no: '⛔', lim: '⚠️', ok: '✅'};
    const go = () => {
      const tx = $('#ltx').value.trim();
      if (!tx) { $('#lres').innerHTML = '<div class="warn">Вставьте текст состава или сфотографируйте этикетку.</div>'; return; }
      const r = labelCheck(tx, p);
      $('#lres').innerHTML = (r.length ? r.map(([l, s, k]) => `<div class="vf ${l}"><b>${ic[l]} ${esc(s)}</b>${k ? `<div class="s src">${srcTag(k)}</div>` : ''}</div>`).join('') : '')
        + (r.some(x => x[0] !== 'ok') ? '' : `<div class="okbox">${r.length ? 'Опасного по вашей анкете не нашёл.' : 'Не нашёл ни аллергенов из анкеты, ни цифр соли, сахара и жиров. Проверьте, что в тексте есть состав и таблица «Пищевая ценность».'}</div>`);
    };
    $('#lgo').onclick = go;
    $('#lph').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const tx = await ocr(f, n => { $('#lst').textContent = `📷 Распознаю текст: ${n}%`; }); $('#ltx').value = tx.trim(); $('#lst').textContent = 'Текст распознан. Проверьте его и исправьте ошибки, если есть.'; go(); }
      catch (err) { $('#lst').textContent = 'Не удалось распознать фото. Вставьте текст вручную.'; }
    };
  },

  mst() {
    setTab('');
    const m = mstGet(), radio = (n, opts) => opts.map(([v, t]) => `<label><input type="radio" name="${n}" value="${v}"><span>${t}</span></label>`).join('');
    const res = m => m.score >= 2 ? `<div class="warn"><b>Есть риск недоедания</b> (баллов: ${m.score} из 5, проверка от ${dateRu(m.date)}). Покажите результат врачу или диетологу: он оценит питание подробнее и при необходимости назначит лечебное питание.</div>
      <ul class="plain"><li>Ешьте чаще: 3 основных приёма и 2-3 перекуса.</li><li>Делайте еду сытнее: добавляйте в каши и супы масло, молоко, сыр, яйцо - если нет аллергии на них и врач не ограничил.</li><li>В каждый приём пищи - белковый продукт, который вам подходит по анкете: мясо, рыба, яйца, творог или бобовые.</li><li>Взвешивайтесь раз в неделю и записывайте вес в <a href="#/diary">дневник</a>.</li></ul><p class="src">— ${srcTag('geri_espen')}</p>`
      : `<div class="okbox"><b>Риска недоедания нет</b> (баллов: ${m.score} из 5, проверка от ${dateRu(m.date)}). Повторите проверку, если начнёте худеть без причины или пропадёт аппетит.</div>`;
    app.innerHTML = `<h1>⚖️ Проверка на недоедание</h1>
      <p class="muted">2 вопроса из теста MST, около минуты. Особенно важно после 65 лет, при онкологии, после операции или тяжёлой болезни.</p>
      <div class="card"><div class="t">1. Вы похудели за последнее время, хотя не старались похудеть?</div><div class="seg">${radio('q1', [['0', 'Нет'], ['2', 'Не уверен(а)'], ['y', 'Да']])}</div>
        <div id="q1b" hidden><p class="small">На сколько килограммов?</p><div class="seg">${radio('q1b', [['1', '1-5'], ['2', '6-10'], ['3', '11-15'], ['4', 'больше 15'], ['2u', 'не знаю']])}</div></div></div>
      <div class="card"><div class="t">2. Вы стали меньше есть из-за плохого аппетита?</div><div class="seg">${radio('q2', [['0', 'Нет'], ['1', 'Да']])}</div></div>
      <button class="btn block" id="mgo">Узнать результат</button><div id="mres">${m ? res(m) : ''}</div>
      <p class="small muted">Это проверка риска, а не диагноз. — ${srcTag('mst')}</p>${DISCLAIMER}`;
    const val = n => ($(`input[name=${n}]:checked`) || {}).value;
    $$('input[name=q1]').forEach(r => r.onchange = () => { $('#q1b').hidden = val('q1') !== 'y'; });
    $('#mgo').onclick = () => {
      const a = val('q1'), b = val('q1b'), c = val('q2');
      if (a == null || c == null || (a === 'y' && b == null)) { $('#mres').innerHTML = '<div class="warn">Ответьте на оба вопроса.</div>'; return; }
      const r = {date: isoDay(), score: (a === 'y' ? parseInt(b) : +a) + +c};
      store.set('mst', r); $('#mres').innerHTML = res(r);
    };
  },

  settings() {
    setTab('');
    const pr = store.get('prices', {});
    app.innerHTML = `<h1>Настройки</h1>
      <h2>ИИ</h2><p class="muted small">ИИ работает бесплатно, ничего настраивать не нужно. Если хотите - можно указать свой ключ GigaChat (Authorization key из личного кабинета developers.sber.ru), тогда не будет общих ограничений.</p>
      <input type="password" id="gkey" aria-label="Свой ключ GigaChat" placeholder="Свой ключ GigaChat (необязательно)" value="${esc(aiKey())}">
      <select id="gmodel" aria-label="Модель GigaChat">${['GigaChat-2-Max', 'GigaChat-2-Pro', 'GigaChat-2'].map(m => `<option ${m === store.get('giga_model', 'GigaChat-2-Max') ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <button class="btn block" id="save">Сохранить</button><div id="msg"></div>
      <h2>Свои цены (₽ за кг)</h2><p class="muted small">Если в вашем магазине цена другая - впишите её (для Москвы, город пересчитается автоматически). Пусто - по умолчанию.</p>
      <details><summary>Изменить цены продуктов</summary><table>${FOODS.map(f => `<tr><td>${esc(f.n)}</td><td class="r"><input type="number" class="price" data-id="${f.id}" aria-label="${esc(f.n)}, ₽ за кг" placeholder="${f.price}" value="${pr[f.id] ?? ''}"></td></tr>`).join('')}</table><button class="btn block" id="savep">Сохранить цены</button></details>
      <h2>Убранные блюда</h2>${(() => { const nl = store.get('nolike', []).map(id => DISHES.find(d => d.id === id)).filter(Boolean); return nl.length ? `<p class="muted small">Этих блюд нет в меню: ${nl.map(d => esc(d.n)).join(', ')}.</p><button class="btn gray block" id="unlike">Вернуть все блюда в меню</button>` : '<p class="muted small">Пока нет. В меню нажмите 👎 рядом с блюдом, которое не нравится.</p>'; })()}
      <h2>Анализы и меню</h2><label class="chk"><input type="checkbox" id="labsOn" ${store.get('labsOff', false) ? '' : 'checked'}> Учитывать анализы за последний год в меню и в «Можно или нельзя?»</label>
      <h2>Данные</h2><p class="muted small">Сохраните копию анкеты, дневника, анализов и материалов в файл - пригодится, если смените телефон или очистите браузер. Ключ GigaChat в копию не попадает.</p>
      <button class="btn block" id="bsave">💾 Сохранить копию в файл</button><label class="btn gray block">📂 Восстановить из файла<input type="file" id="bload" accept=".json,application/json" hidden></label>
      <button class="btn gray block" id="wipe">Удалить все мои данные</button>
      <p class="muted small">Все данные хранятся только на вашем телефоне. В ИИ (GigaChat) отправляются вопрос, анкета и ваш рассказ - не пишите в них имя, фамилию и другие личные данные.</p>`;
    $('#save').onclick = () => { store.set('giga_key', $('#gkey').value.trim()); store.set('giga_model', $('#gmodel').value); $('#msg').innerHTML = '<div class="okbox">Сохранено ✔</div>'; };
    $('#savep').onclick = () => { const o = {}; $$('.price').forEach(i => { if (i.value) o[i.dataset.id] = +i.value; }); store.set('prices', o); $('#msg').innerHTML = '<div class="okbox">Цены сохранены ✔</div>'; window.scrollTo(0, 0); };
    $('#bsave').onclick = () => {
      const data = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== 'giga_key') data[k] = localStorage.getItem(k); }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({app: 'edalechit', v: 1, date: isoDay(), data})], {type: 'application/json'}));
      a.download = `edalechit-${isoDay()}.json`; document.body.appendChild(a); a.click(); a.remove();
      $('#msg').innerHTML = '<div class="okbox">Копия сохранена в «Загрузки» ✔</div>';
    };
    $('#bload').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      let o; try { o = JSON.parse(await f.text()); } catch { o = null; }
      if (!o || o.app !== 'edalechit' || !o.data || typeof o.data !== 'object') { $('#msg').innerHTML = '<div class="warn">Это не файл копии ЕдаЛечит.</div>'; return; }
      if (!confirm(`Восстановить копию от ${dateRu(o.date)}? Текущие данные на этом устройстве заменятся.`)) return;
      const old = Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]));
      const put = d => { localStorage.clear(); Object.entries(d).forEach(([k, v]) => typeof v === 'string' && localStorage.setItem(k, v)); };
      const nd = Object.fromEntries(Object.entries(o.data).filter(([k]) => k !== 'giga_key')); if (old.giga_key) nd.giga_key = old.giga_key;
      try { put(nd); } catch (err) { put(old); $('#msg').innerHTML = '<div class="warn">Не хватило места в браузере: копия не восстановлена, ваши данные остались как были.</div>'; return; }
      syncMine(); location.hash = '#/'; location.reload();
    };
    $('#labsOn').onchange = e => store.set('labsOff', !e.target.checked);
    if ($('#unlike')) $('#unlike').onclick = () => { store.set('nolike', []); views.settings(); };
    $('#wipe').onclick = () => { if (confirm('Удалить анкету, историю ИИ и настройки?')) { localStorage.clear(); syncMine(); location.hash = '#/'; } };
  }
};

function readyFor(p) {
  const R = rules(p), ck = cityK(p.city);
  return READY.map(x => Object.assign({}, x, {block: dishBlock(Object.assign({r: ''}, x), R), cost: x.ing.reduce((a, [i, g]) => a + priceOf(i, ck) * g / 1000, 0) * x.mk}));
}
function labelTips(p) {
  const has = (...ids) => ids.some(id => p.conds.includes(id)), t = [];
  t.push('Читайте состав и таблицу «на 100 г». Первым в составе стоит то, чего больше всего [src:nhs_labels].');
  t.push(has('hypertension', 'hf', 'ckd12', 'ckd35', 'dialysis', 'ihd', 'cirrhosis') ? '<b>Соль - главное для вас:</b> берите продукты, где соли меньше 0,3 г на 100 г; больше 1,5 г на 100 г - много. Колбасы, сосиски, копчёности, соленья, сыр, хлеб и готовые супы - основные источники соли [src:nhs_labels] [src:who_salt].' : 'Соль: меньше 0,3 г на 100 г - мало, больше 1,5 г - много [src:nhs_labels].');
  if (has('t2dm', 'prediabetes', 't1dm', 'pcos', 'weight_loss', 'masld')) t.push('<b>Сахар:</b> больше 22,5 г на 100 г - много. Избегайте сладких йогуртов, соков, готовых каш с сахаром, выпечки [src:nhs_labels] [src:who_sugar].');
  if (has('dyslipidemia', 'ihd', 'hypertg', 'masld', 'gallstones', 'pancreatitis')) t.push('<b>Жиры:</b> насыщенных жиров больше 5 г на 100 г - много. Выбирайте отварное, паровое, запечённое вместо жареного, без майонеза [src:nhs_labels] [src:co_satfat].');
  if (has('gerd', 'gastritis', 'gastritis_acute', 'ulcer', 'pancreatitis', 'post_chole', 'ibd_flare')) t.push('<b>Для желудка:</b> берите варёное, паровое, тушёное. Не берите жареное, острое, копчёное, маринады и фастфуд.');
  if (has('celiac')) t.push('<b>Целиакия:</b> только с надписью «без глютена» - в готовой еде часто есть мука, панировка, соусы с пшеницей.');
  if (p.allergies.length) t.push('<b>Аллергия:</b> проверяйте строчку «может содержать следы...». В кулинарии спрашивайте состав - если его нет, лучше не брать.');
  t.push('Мясо и птица - только с маркировкой «халяль». Колбасы, пельмени и котлеты из кулинарии часто бывают со свининой - проверяйте состав.');
  return t;
}
function strategyHtml(p) {
  if (!STYLE[p.style]) return '<div class="tip">Выберите в вопросе 1, как вам удобнее питаться - и здесь появится ваш план.</div>';
  const st = p.style, quick = +p.cookTime <= 15, people = Math.max(1, +p.people || 1);
  let week = 0;
  if (filled(p)) { const pl = buildPlan(p, 7, store.get('seed', 1)); if (!pl.error) week = pl.dayCost * 7 * people; }
  const k = {cook: 1, mix: 1.35, ready: 2}[st], cost = week * k;
  const budgetW = +p.budget ? +p.budget / PER[p.per][1] * 7 : 0;
  const rf = readyFor(p), okR = rf.filter(x => !x.block), noR = rf.filter(x => x.block), R = rules(p);
  const low1 = t => t.charAt(0).toLowerCase() + t.slice(1), short = x => low1(x.n.split(',')[0].trim());
  const fok = (ids, c = 'boil') => ids.filter(id => !dishBlock({ing: [[id, 100]], c, soft: true, r: ''}, R)).map(id => low1(food[id].n));
  const list = (ids, alt, c) => fok(ids, c).join(', ') || alt;
  const egg = fok(['egg']).length ? ', яйца' : '', grains = list(['buckwheat', 'rice', 'millet', 'bulgur'], 'подходящая вам');
  const noCook = okR.filter(x => x.c === 'none' || x.c === 'raw').map(short).join('; ') || 'фрукты и овощи, которые вам подходят';
  const cooked = okR.filter(x => x.mk > 1.5).map(short).join('; ') || 'блюда из списка ниже';
  const used = [];
  const cite = t => t.replace(/\s*\[src:(\w+)\]/g, (m, k) => { if (!SRC[k]) return ''; if (!used.includes(k)) used.push(k); return `<sup class="ref">[${used.indexOf(k) + 1}]</sup>`; });
  const S = (title, items) => `<div class="card"><div class="t">${title}</div><ul class="plain">${items.map(i => `<li>${cite(i)}</li>`).join('')}</ul></div>`;
  const blocks = [];
  const head = `<div class="okbox"><b>${STYLE[st][0]} Ваша стратегия: ${{cook: '«Готовлю сам - экономно и под контролем»', mix: '«Простая база дома + полезное готовое»', ready: '«Готовое с умом»'}[st]}</b><br>${STYLE[st][2]}</div>`;
  if (week) blocks.push(`<div class="card"><div class="t">💰 Сколько примерно выйдет (${esc(p.city)})</div><div class="nums"><div><b>${rub(cost)}</b><span>в неделю</span></div><div><b>${rub(cost / 7 * 30)}</b><span>в месяц</span></div></div><div class="s">${st === 'cook' ? 'Это цена продуктов по вашему меню.' : `Готовая еда дороже домашней: примерно в ${String(k).replace('.', ',')} раза больше, чем готовить самому (${rub(week)} в неделю).`} На ${people} чел.</div>
    ${budgetW && cost > budgetW * 1.02 ? `<div class="warn">Не укладываемся в ваш бюджет (${rub(budgetW)} в неделю). ${st === 'ready' ? 'Попробуйте смешанный вариант: самое дешёвое (крупы, яйца, овощи) готовить дома - это 10-15 минут.' : st === 'mix' ? 'Готовьте дома больше: крупы, супы, яйца, тушёные овощи - это самое дешёвое.' : 'Выбирайте в меню самые дешёвые блюда и кнопку «Другое меню».'}</div>` : budgetW ? '<div class="okbox">✅ Укладываемся в бюджет.</div>' : ''}</div>`);
  else blocks.push('<div class="tip">Заполните анкету (пол, возраст, рост, вес) - посчитаем, сколько это будет стоить.</div>');

  if (st === 'cook') {
    blocks.push(S('📅 План на неделю', [
      'В выходной откройте <b>Меню → На неделю</b> и купите продукты по <b>списку покупок</b> - так дешевле и без лишнего.',
      p.batch ? `<b>Воскресенье, 1,5-2 часа:</b> сварите крупу (${grains}) на 2-3 дня, суп на 3 дня, запеките ${list(['chicken', 'turkey', 'hake', 'pollock'], 'мясо или птицу')}, нарежьте овощи в контейнеры. <b>Среда, 1 час:</b> вторая заготовка.` : `Готовьте каждый день 1-2 блюда. Завтраки и перекусы почти не требуют готовки: ${list(['oats', 'cottage', 'kefir', 'yogurt', 'egg', 'apple', 'banana'], 'каши', 'none')}.`,
      quick ? `Мало времени: выбирайте рецепты с ⏱ до 20 минут, держите дома замороженные овощи${egg}, крупы в пакетах.` : `Начните с простых блюд: каша, суп, ${fok(['hake']).length ? 'запечённая рыба' : 'запечённая курица'}. Сложные рецепты оставьте на выходные.`,
      'Лучшие способы для здоровья: варить, тушить, запекать, готовить на пару. Масло добавляйте ложкой, а не «на глаз».'
    ]));
  } else if (st === 'mix') {
    blocks.push(S('📅 План на неделю', [
      `<b>Дома готовим простую базу (20-30 минут):</b> крупа (${grains})${egg}, тушёные или замороженные овощи, суп раз в 2-3 дня.`,
      `<b>Покупаем готовым</b> только то, что вам подходит (полный список ниже): ${cooked}.`,
      p.batch ? '<b>Воскресенье, 40-60 минут:</b> сварите крупу и суп на 2-3 дня. В среду повторите.' : 'Каждый вечер 15-20 минут: крупа или овощи на гарнир, белок - готовый.',
      'В меню отмечены простые блюда - быстрые рецепты подбираются чаще.'
    ]));
  } else {
    blocks.push(S('📅 План на неделю', [
      `Собирайте тарелку из готового по правилу: <b>½ тарелки - овощи</b>, <b>¼ - белок</b> (${list(['hake', 'chicken', 'egg', 'cottage', 'chickpea'], 'подходящий вам')}), <b>¼ - крупа${fok(['bread_wg']).length ? ' или цельнозерновой хлеб' : ''}</b> [src:hsph_plate] [src:who_diet].`,
      `Раз в 2-3 дня покупайте в кулинарии или на заморозке: ${cooked}. Храните в холодильнике.`,
      `Без плиты тоже можно: ${noCook}.`,
      'Фастфуд, пельмени, колбасы, сосиски, лапшу быстрого приготовления, сладкие напитки - только изредка: в них много соли, жира и сахара [src:who_diet].'
    ]));
  }
  if (p.lunch === 'box') blocks.push(S('🥡 Обед с собой', ['Берите в контейнере вчерашний ужин или крупу + белок + овощи.', 'Храните в холодильнике на работе, разогревайте до горячего. Без холодильника - не дольше 2 часов [src:who_5keys].', `Перекус с собой: ${list(['apple', 'kefir', 'walnut'], 'небольшая порция перекуса из вашего меню (раздел «Меню»)', 'none')}.`]));
  if (p.lunch === 'cafe') blocks.push(S('🍲 Обед в столовой или кафе', ['Суп на овощном или нежирном бульоне + гарнир из крупы или овощей + отварное, тушёное или запечённое мясо, птица или рыба.', 'Не берите: жареное во фритюре, блюда в майонезе, сосиски, копчёности, сладкую выпечку и сладкие напитки.', 'Соус и заправку просите отдельно, хлеб - 1-2 куска, лучше серый или цельнозерновой.']));
  if (st !== 'cook') {
    blocks.push(`<div class="card"><div class="t">🛒 Что из готового вам подходит</div><table>${okR.map(x => `<tr><td>${esc(x.n)}<br><span class="muted small">${esc(x.w)}</span></td><td class="r">~${rub(x.cost)}</td></tr>`).join('')}</table><div class="s">Цена примерная, за порцию.</div>
      ${noR.length ? `<details><summary>Не подходит вам (${noR.length})</summary><table>${noR.map(x => `<tr><td>${esc(x.n)}</td><td class="muted small">${esc(x.block)}</td></tr>`).join('')}</table></details>` : ''}</div>`);
    blocks.push(S('🔍 Как выбирать готовую еду', labelTips(p)));
  }
  if (p.batch || st !== 'cook') blocks.push(S('🧊 Хранение (чтобы не отравиться)', ['Готовую еду убирайте в холодильник в течение 2 часов [src:who_5keys].', 'В холодильнике: супы и крупы - до 2-3 дней, мясо, птица и рыба - 1-2 дня. В морозилке - до 1-3 месяцев.', 'Разогревайте до горячего, по одной порции. Повторно не замораживайте.']));
  blocks.push(`<div class="row"><a class="btn" href="#/menu">📅 Меню под эту стратегию</a><button class="btn gray" id="askst">💬 Спросить ИИ</button></div>`);
  return head + blocks.join('') + (used.length ? sourcesHtml(used) : '');
}

const dayTitle = (i, n) => n === 1 ? 'Меню на день' : (n > 7 ? `Неделя ${Math.floor(i / 7) + 1}, ` : '') + ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'][i % 7] + (n > 7 ? ` (день ${i + 1})` : '');
function dayHtml(day, i, n) {
  const sum = day.reduce((a, x) => (['kcal', 'p', 'f', 'c', 'cost'].forEach(k => a[k] += x.n[k]), a), {kcal: 0, p: 0, f: 0, c: 0, cost: 0});
  const title = dayTitle(i, n);
  return `<details class="day" ${i === 0 ? 'open' : ''}><summary><b>${title}</b><span class="muted small"> ${r0(sum.kcal)} ккал · Б${r0(sum.p)} Ж${r0(sum.f)} У${r0(sum.c)} · ${rub(sum.cost)}</span></summary>
    ${day.map(x => `<div class="mealrow"><a class="meal" href="#/r/${x.d.id}"><span class="sl">${x.slot}</span><span class="dn">${esc(x.d.n)}</span><span class="muted small">${x.k !== 1 ? 'порция ×' + String(x.k).replace('.', ',') + ' · ' : ''}${r0(x.n.kcal)} ккал · ${rub(x.n.cost)}</span></a><button class="nolike" data-id="${x.d.id}" title="Не нравится - заменить" aria-label="Не нравится - заменить">👎</button></div>`).join('')}</details>`;
}
// ---------- Самопроверка ответов ИИ ----------
const REVIEW = `ПРОВЕРКА ОТВЕТА. Сейчас ты - строгий врач-рецензент. Перечитай последний ответ ассистента и придирчиво найди в нём минусы (в черновиках обычно есть хотя бы одна неточность, утверждение без источника или пропуск важного - но не выдумывай проблем, которых нет):
1. Есть ли утверждения, цифры или советы, которых НЕТ в базе знаний, справочнике и найденных исследованиях ниже? Есть ли неверные ключи источников? Такое удали или исправь по источникам. Ничего не добавляй от себя.
2. Противоречит ли ответ анкете: болезням, аллергиям, халяль, бюджету, тому, как человеку удобно питаться?
3. Есть ли опасное: диагноз, назначение или отмена лекарств, дозы добавок без врача, пропущенные тревожные симптомы или опасные значения?
4. Совпадают ли цифры (граммы, калории, нормы) с источниками?
5. Понятно ли простому человеку и не пропущено ли важное, о чём спросили?
Затем перепроверь ещё раз и напиши исправленный полный итоговый ответ в том же формате и по тем же правилам (Markdown, ключи источников в квадратных скобках, простой язык).
Верни ТОЛЬКО JSON: {"issues": ["коротко: какой минус нашёл и что исправил", ...], "answer": "исправленный полный ответ"}. Если минусов нет - "issues": [] и тот же ответ.

`;
function looseJSON(out) {
  const t = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
  for (const f of [x => x, x => x.replace(/\\'/g, "'"), x => x.replace(/\\'/g, "'").replace(/[\u0000-\u001f]/g, c => c === '\n' ? '\\n' : ' ')]) { try { return JSON.parse(f(t)); } catch (e) { /* следующий вариант */ } }
  throw new Error('bad json');
}
async function selfCheck(system, hist, draft) {
  try {
    const out = await askAI(REVIEW + system, hist.concat([{role: 'assistant', content: draft}, {role: 'user', content: 'Проверь свой ответ выше по правилам ПРОВЕРКИ ОТВЕТА и верни JSON.'}]), true);
    const j = looseJSON(out);
    const answer = String(j.answer || '').trim();
    if (answer.length > Math.min(200, draft.length / 3)) return {text: answer, issues: (Array.isArray(j.issues) ? j.issues : []).map(String).filter(Boolean).slice(0, 8), checked: true};
  } catch (e) { /* черновик остаётся */ }
  return {text: draft, issues: [], checked: false};
}
function checkHtml(m) {
  if (m.checked === undefined) return '';
  if (!m.checked) return '<div class="srcs muted">⚠️ Автопроверку ответа выполнить не удалось - это черновик, перепроверьте у врача.</div>';
  return m.issues?.length ? `<details class="srcs"><summary>🔍 Проверка ответа: найдено и исправлено ${m.issues.length}</summary><ul class="plain">${m.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul></details>` : '<div class="srcs muted">🔍 Ответ проверен по источникам - ошибок не найдено.</div>';
}

// ---------- Анализы ----------
const LABS = window.LABS || [], LAB = Object.fromEntries(LABS.map(l => [l.id, l]));
const LAB_SETS = {'Общий анализ крови': ['hb', 'rbc', 'mcv', 'wbc', 'plt', 'esr'], 'Биохимия': ['glu', 'chol', 'alt', 'ast', 'bil', 'cre', 'urea', 'ua'], 'Холестерин': ['chol', 'ldl', 'hdl', 'tg'], 'Железо и витамины': ['ferr', 'fe', 'b12', 'vitd']};
const ST = {ok: ['✅', 'норма', 'ok'], lo: ['⬇️', 'ниже нормы', 'lo'], hi: ['⬆️', 'выше нормы', 'hi'], unk: ['❔', 'не оценить', 'unk']};
const num = x => x === '' || x == null ? null : (n => isFinite(n) ? n : null)(+String(x).replace(',', '.').replace(/\s/g, ''));
const fmt = n => n == null ? '' : (+n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)).toLocaleString('ru-RU');
const fmtR = (a, b) => a != null && a > 0 && b != null ? `${fmt(a)} - ${fmt(b)}` : b != null ? `до ${fmt(b)}` : a != null ? `от ${fmt(a)}` : '';
const labRecs = () => store.get('labs', []).sort((a, b) => a.date < b.date ? 1 : -1);
const labKey = it => it.t || String(it.n || '').toLowerCase().trim();
const labName = it => LAB[it.t]?.n || it.n || 'Показатель';
const dateRu = d => d ? d.split('-').reverse().join('.') : '';

function labEval(it, p) {
  const d = LAB[it.t], v = num(it.v), age = +p.age, out = {d, v, st: 'unk', note: [], crit: false, range: ''};
  if (v == null) { out.note.push('Нет значения.'); return out; }
  const u = it.u || d?.u || '';
  const f = !d ? null : u === d.u ? 1 : (d.u2 || []).find(x => x[0] === u)?.[1] ?? null;
  const base = f == null ? null : v * f, lo = num(it.lo), hi = num(it.hi);
  out.x = base ?? v;
  if (lo != null || hi != null) {
    out.L = [lo == null ? null : lo * (f ?? 1), hi == null ? null : hi * (f ?? 1)];
    out.range = `норма вашей лаборатории: ${fmtR(lo, hi)} ${u}`;
  } else if (d && base != null && !(age && age < 18)) {
    const [a, b] = d.ref(p.sex, age);
    out.L = [a, b]; out.range = `обычная норма для взрослых: ${fmtR(a, b)} ${d.u}`;
    if (!p.sex && String(d.ref('m', 40)) !== String(d.ref('f', 40))) out.note.push('Укажите пол в анкете: у мужчин и женщин нормы разные (сейчас взята женская).');
    if (p.conds.includes('pregnancy')) out.note.push('При беременности нормы другие - лучше впишите норму с бланка и обсудите с врачом.');
  } else if (d && base == null) out.note.push(`Единицы «${u}» не совпадают с привычными (${[d.u, ...(d.u2 || []).map(x => x[0])].join(', ')}). Впишите норму с бланка - тогда сравню.`);
  else if (d) out.note.push('Для детей и подростков нормы другие. Впишите норму с бланка.');
  else out.note.push('Этого показателя нет в справочнике приложения. Впишите норму с бланка - тогда сравню.');
  if (out.L) {
    const [a, b] = out.L;
    out.st = a != null && out.x < a ? 'lo' : b != null && out.x > b ? 'hi' : 'ok';
    if (out.st === 'lo' && a > 0) out.pct = r0((a - out.x) / a * 100);
    if (out.st === 'hi' && b > 0) out.pct = r0((out.x - b) / b * 100);
  }
  if (d && base != null) {
    const tg = d.target?.(p);
    if (tg && base > tg[0]) { out.note.push(tg[1] + ' - у вас выше цели.'); if (out.st === 'ok') { out.st = 'hi'; out.target = true; } }
    const bd = d.band?.(base); if (bd) out.note.push(bd);
    const [c0, c1] = d.crit || [];
    if ((c0 != null && base <= c0) || (c1 != null && base >= c1)) out.crit = true;
  }
  out.mean = out.st === 'ok' ? 'Показатель в пределах нормы.' : out.st === 'unk' ? '' : (out.st === 'lo' ? d?.lo : d?.hi) || `Значение ${ST[out.st][1]}. Покажите результат врачу - он скажет, важно ли это именно для вас.`;
  out.todo = out.st === 'lo' ? d?.doLo || '' : out.st === 'hi' ? d?.doHi || '' : '';
  const alg = (p.allergies || []).filter(a => LAB_ALG[a] && LAB_ALG[a].test(out.todo));
  if (alg.length) out.note.push(`У вас аллергия: ${alg.map(a => (window.ALLERGENS.find(x => x[0] === a) || [])[1]).join('; ')}. Такие продукты из совета ниже вам не подходят - выбирайте остальные.`);
  return out;
}
const LAB_ALG = {milk: /молок|молоч|творог|кефир|сыр|йогурт/i, lactose_a: /молок/i, egg: /яйц/i, fish: /рыб|скумбри|сельд|лосос|трески/i, gluten: /пшени|овс|овёс|хлеб|ячм|ржан|булгур|макарон/i, nuts: /орех|миндал/i, peanut: /арахис/i, citrus: /цитрус|апельсин|лимон|мандарин|грейпфрут/i, honey: /мёд|мед(?![а-яё])/i, cocoa: /какао|шоколад/i, tomato: /томат|помидор/i, celery: /зелень|петрушк|сельдере/i, birch: /яблок|груш|морков|миндал/i, soy: /(?<![а-яё])со[яюе](?![а-яё])|соев/i, sesame: /кунжут/i};
function labPrev(rec, it) {
  const k = labKey(it);
  for (const r of labRecs()) if (r.id !== rec.id && r.date < rec.date) { const x = r.items.find(i => labKey(i) === k && num(i.v) != null); if (x) return {r, it: x}; }
  return null;
}
function labTrend(rec, it, e, p) {
  const pr = labPrev(rec, it); if (!pr) return '';
  const pe = labEval(pr.it, p), dist = (x, L) => !L ? 0 : L[0] != null && x < L[0] ? L[0] - x : L[1] != null && x > L[1] ? x - L[1] : 0;
  const same = (pr.it.u || '') === (it.u || '') || (pe.x != null && e.d && pr.it.t === it.t);
  if (!same || e.x == null || pe.x == null) return `<div class="small muted">Раньше (${dateRu(pr.r.date)}): ${esc(pr.it.v)} ${esc(pr.it.u || '')}</div>`;
  const ch = pe.x ? r0((e.x - pe.x) / Math.abs(pe.x) * 100) : 0, d0 = dist(pe.x, e.L), d1 = dist(e.x, e.L);
  const verdict = !e.L ? '' : d1 === 0 && d0 > 0 ? ' - вернулся в норму 👍' : d1 === 0 ? ' - в норме, как и раньше' : d1 < d0 ? ' - стало лучше, ближе к норме 👍' : d1 > d0 ? ' - стало хуже, дальше от нормы' : '';
  return `<div class="small trend">Было ${dateRu(pr.r.date)}: <b>${esc(pr.it.v)}</b> → сейчас <b>${esc(it.v)}</b> ${esc(it.u || '')} ${ch > 0 ? '↑' : ch < 0 ? '↓' : '='} ${Math.abs(ch)}%${verdict}</div>`;
}
function labItemHtml(rec, it, e, p) {
  const s = ST[e.st], d = e.d;
  const cHint = e.st !== 'ok' && e.st !== 'unk' && d && (e.st === 'lo' ? d.cLo : d.cHi);
  return `<div class="lab ${s[2]}${e.crit ? ' crit' : ''}">
    <div class="lh"><span>${s[0]} <b>${esc(labName(it))}</b></span><span class="lv">${esc(it.v)} ${esc(it.u || '')}</span></div>
    <div class="small"><span class="badge ${s[2]}">${e.target ? 'выше цели при вашей болезни' : s[1] + (e.pct ? ' на ' + e.pct + '%' : '')}</span> ${e.range ? '<span class="muted">' + esc(e.range) + '</span>' : ''}</div>
    ${e.crit ? '<div class="warn small"><b>Опасное значение.</b> Свяжитесь с врачом сегодня. Если плохо себя чувствуете - звоните 103.</div>' : ''}
    ${e.mean ? `<p><b>Что это значит:</b> ${esc(e.mean)}</p>` : ''}${e.note.map(n => `<p class="small">ℹ️ ${esc(n)}</p>`).join('')}
    ${e.todo ? `<p><b>Что делать:</b> ${esc(e.todo)}</p>` : ''}
    ${cHint && cond[cHint] && !p.conds.includes(cHint) ? `<p class="small muted">Если врач подтвердит «${esc(cond[cHint].n)}», отметьте это в <a href="#/profile">анкете</a> - меню подстроится.</p>` : ''}
    ${labTrend(rec, it, e, p)}</div>`;
}
function labSummary(evs) {
  const c = k => evs.filter(e => e.st === k).length;
  return `✅ в норме: ${c('ok')} · ⬆️ выше: ${c('hi')} · ⬇️ ниже: ${c('lo')}${c('unk') ? ' · ❔ не оценить: ' + c('unk') : ''}`;
}
function systemLabExtract() {
  return `Ты извлекаешь результаты лабораторных анализов из текста бланка (текст может быть распознан с фото с ошибками). Верни ТОЛЬКО JSON:
{"date": "ГГГГ-ММ-ДД" или null, "lab": "название лаборатории" или null, "items": [{"test_id": "id из списка" или null, "name": "название как на бланке", "value": число, "unit": "единицы как на бланке", "ref_low": число или null, "ref_high": число или null}]}
Правила: бери ТОЛЬКО числа, которые есть в тексте, ничего не придумывай и не округляй. Норма (референсный интервал) - как на бланке: «4,0-9,0» → ref_low 4, ref_high 9; «<5» или «до 5» → ref_low null, ref_high 5. Если не уверен в показателе - пропусти его. Показатели мочи и других жидкостей (не крови) не сопоставляй с показателями крови - для них test_id null. Запятую в числах заменяй на точку.
Список известных показателей (test_id: название, единицы):
${LABS.map(l => `${l.id}: ${l.n}, ${[l.u, ...(l.u2 || []).map(x => x[0])].join(' / ')}`).join('\n')}`;
}
const unitKey = s => s.toLowerCase().replace(/\s|\.|\*|\^/g, '').replace('mmol/l', 'ммоль/л').replace('umol/l', 'мкмоль/л').replace('µ', 'мк').replace('g/l', 'г/л').replace('u/l', 'ед/л').replace('mg/dl', 'мг/дл').replace('ng/ml', 'нг/мл').replace('pg/ml', 'пг/мл').replace('nmol/l', 'нмоль/л').replace('fl', 'фл');
function normUnit(d, u) {
  if (!d || !u) return u || '';
  const n = unitKey;
  return [d.u, ...(d.u2 || []).map(x => x[0])].find(x => n(x) === n(u) || n(x).replace(/[×x]?10/, '') === n(u).replace(/[×x]?10/, '')) || u;
}
function localLabParse(text) {
  const items = [];
  const segs = [];
  const isTest = sg => LABS.some(l => new RegExp(l.al, 'i').test(sg));
  for (const ln of text.split(/\n|;/)) ln.split(/,(?=\s*[a-zа-яё])/i).forEach((sg, i) => { if (i && !isTest(sg) && (!/\d/.test(sg) || !/\d/.test(segs[segs.length - 1]) || /^\s*(норм|реф|ref|диапазон|%|(?:[a-zа-яёµ]+|10\S*)\s*\/)/i.test(sg))) segs[segs.length - 1] += ',' + sg; else segs.push(sg); });
  for (const line of segs) {
    if (/в моче|(?<![а-яё])моч[аеиу](?![а-яё])|urine|\bmchc?\b|\brdw|\bmpv\b|\bpdw\b|средн\S*\s+(содержани|концентраци)|ширин/i.test(line)) continue;
    const hits = LABS.map(l => [l, line.match(new RegExp(l.al, 'i'))]).filter(x => x[1]).sort((a, b) => a[1].index - b[1].index || b[1][0].length - a[1][0].length);
    if (!hits.length) continue;
    const [d, m] = hits[0]; if (items.some(i => i.t === d.id)) continue;
    const rest = line.slice(m.index + m[0].length).replace(/\(\s*[a-z0-9]{2,6}\s*\)/gi, ' ').replace(/[×x*]\s*10\s*[\^]?\s*[0-9¹²⁹]+/gi, ' ');
    const v = rest.match(/-?\d+(?:[.,]\d+)?/); if (!v) continue;
    const after = rest.slice(v.index + v[0].length), rg = after.match(/(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)/) || after.match(/от\s*(\d+(?:[.,]\d+)?)\s*до\s*(\d+(?:[.,]\d+)?)/i), up = after.match(/(?:<|до|менее)\s*(\d+(?:[.,]\d+)?)/i);
    const lk = unitKey(line), u = [d.u, ...(d.u2 || []).map(x => x[0])].sort((a, b) => b.length - a.length).find(x => lk.includes(unitKey(x))) || d.u;
    items.push({t: d.id, n: d.n, v: v[0].replace(',', '.'), u, lo: rg ? rg[1].replace(',', '.') : '', hi: rg ? rg[2].replace(',', '.') : up ? up[1].replace(',', '.') : ''});
  }
  return {items};
}
async function extractLabs(text) {
  try {
    const out = await askAI(systemLabExtract(), [{role: 'user', content: text.slice(0, 5500)}], true);
    const j = looseJSON(out);
    const items = (j.items || []).filter(i => num(i.value) != null && (text.includes(String(i.value)) || text.includes(String(i.value).replace('.', ',')))).map(i => {
      const d = LAB[i.test_id];
      return {t: d ? d.id : '', n: d ? d.n : String(i.name || ''), v: String(i.value), u: normUnit(d, String(i.unit || '')) || d?.u || '', lo: num(i.ref_low) ?? '', hi: num(i.ref_high) ?? ''};
    });
    if (items.length) return {items, date: /^\d{4}-\d\d-\d\d$/.test(j.date || '') ? j.date : '', lab: j.lab || '', ai: true};
  } catch (e) { /* локальный разбор */ }
  return Object.assign(localLabParse(text), {ai: false});
}
let tessP = null;
function ocr(file, onp) {
  tessP = tessP || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { tessP = null; no(new Error('Не удалось загрузить распознавание текста. Проверьте интернет.')); }; document.head.appendChild(s); });
  return tessP.then(() => window.Tesseract.recognize(file, 'rus+eng', {logger: m => m.status === 'recognizing text' && onp(r0(m.progress * 100))})).then(r => r.data.text);
}
function systemLabs(p, rec, evs, refs) {
  const bad = evs.filter(e => e.st === 'lo' || e.st === 'hi'), rel = new Set(p.conds.concat(bad.map(e => e.st === 'lo' ? e.d?.cLo : e.d?.cHi).filter(Boolean)));
  const keys = new Set(bad.flatMap(e => e.d?.src || []).concat(['medline_labs']));
  const kn = CONDS.filter(c => rel.has(c.id)).map(c => `### ${c.n} - ${c.diet}\n` + (c.tips || []).map(t => `- ${t[0]} [src:${t[1]}]`).join('\n') + `\n- Избегать: ${c.avoid}`).join('\n\n');
  return `Ты - врач приложения «${APP_NAME}». Объясни результаты анализов так, чтобы понял даже школьник 12 лет: короткие предложения, простые слова, сравнения из жизни. Сложный термин - объясни в скобках. Обращайся на «вы». По-русски, Markdown.

ПРАВИЛА:
1. Статус каждого показателя (норма / выше / ниже / не оценить) уже посчитан программой по норме лаборатории или обычной норме для взрослых. НЕ меняй статусы и НЕ придумывай свои нормы. «Не оценить» - честно скажи, что для оценки нужна норма с бланка.
2. Формат ответа:
## Главное
2-3 предложения: в целом что видно.
## ⚠️ Срочно
Только если есть показатели с пометкой ОПАСНО: что сделать сегодня (врач, 103 при плохом самочувствии).
## Что в норме
Коротко списком.
## Что отличается от нормы и что это значит
Для каждого: что это за показатель (одно простое сравнение), что значит отклонение, частые причины словами «так бывает при...» - без диагноза.
## Что изменилось с прошлого раза
Только если есть динамика.
## Что делать
Питание с учётом анкеты (болезни, аллергии, халяль, бюджет), к какому врачу обратиться, когда пересдать, какие анализы обсудить с врачом.
3. Одно отклонение - ещё не болезнь: анализ может быть неточным, на него влияют еда, нагрузки, лекарства, болезни. Диагноз ставит только врач.
4. Не назначай и не отменяй лекарства, не называй дозы витаминов и добавок - только «обсудите с врачом».
5. Каждое медицинское утверждение помечай ключом источника [src:ключ] или [pmНОМЕР] ТОЛЬКО из списков ниже. Ничего не придумывай от себя: если в справочнике и источниках этого нет - не пиши.
6. Питание только халяль.
7. Учитывай ИМТ из анкеты как ориентир, а не диагноз: при избыточном весе советуй плавное снижение, при дефиците массы - не худеть, после 65 лет оптимум ИМТ 22-27, при беременности и до 18 лет вес оценивает врач.
8. В конце: «Это не диагноз и не замена консультации врача.»

АНКЕТА:
${profileText(p)}

АНАЛИЗЫ от ${dateRu(rec.date)}${rec.lab ? ', лаборатория: ' + rec.lab : ''}${rec.note ? '\nПримечание человека: ' + rec.note : ''}:
${rec.items.map((it, i) => { const e = evs[i], pr = labPrev(rec, it); return `- ${labName(it)}: ${it.v} ${it.u || ''}; статус: ${e.target ? 'в пределах обычной нормы, но выше цели при болезни человека' : ST[e.st][1]}${e.pct ? ' на ' + e.pct + '%' : ''}${e.crit ? '; ОПАСНО' : ''}${e.range ? '; ' + e.range : ''}${e.note.length ? '; примечания: ' + e.note.join(' ') : ''}${pr ? `; раньше (${dateRu(pr.r.date)}): ${pr.it.v} ${pr.it.u || ''}` : ''}`; }).join('\n')}

СПРАВОЧНИК ПО ОТКЛОНЕНИЯМ:
${bad.filter(e => e.d).map(e => `${e.d.n}: ${e.st === 'lo' ? e.d.lo || '' : e.d.hi || ''} Что делать: ${e.st === 'lo' ? e.d.doLo || '' : e.d.doHi || ''} Источники: ${e.d.src.map(k => '[src:' + k + ']').join(' ')}`).join('\n') || 'Отклонений нет.'}

НАЙДЕННЫЕ ИССЛЕДОВАНИЯ:
${Object.values(refs).map(r => `[pm${r.pmid}] ${r.type}, ${r.y}. ${r.t}\nВыводы: ${r.abs || 'нет аннотации'}`).join('\n\n') || 'нет'}

БАЗА ЗНАНИЙ ПО БОЛЕЗНЯМ:
${kn || 'нет'}

СПИСОК ИСТОЧНИКОВ (ключ: название):
${[...keys].concat(CONDS.filter(c => rel.has(c.id)).flatMap(c => (c.tips || []).map(t => t[1]))).filter((k, i, a) => SRC[k] && a.indexOf(k) === i).map(k => k + ': ' + SRC[k].t).join('\n')}`;
}

views.labs = function (id, mode) {
  setTab('labs');
  const p = profile(), recs = labRecs();
  if (id === 'new' || mode === 'edit') return labForm(recs.find(r => r.id === id));
  if (id === 'trend') return labTrendView(recs, p);
  const rec = recs.find(r => r.id === id);
  if (rec) return labResult(rec, p);
  app.innerHTML = `<h1>🧪 Мои анализы</h1>
    <p class="muted">Добавьте результаты анализов - вручную, фото бланка или текстом. Приложение сравнит их с нормой, покажет, что изменилось с прошлого раза, и простыми словами объяснит, что это значит и что делать.</p>
    <a class="btn block" href="#/labs/new">➕ Добавить анализы</a>
    ${recs.length > 1 ? '<a class="btn gray block" href="#/labs/trend">📈 Динамика: как менялись показатели</a>' : ''}
    ${recs.map(r => { const evs = r.items.map(it => labEval(it, p)); return `<a class="card" href="#/labs/${r.id}"><div class="t">📄 ${dateRu(r.date)}${r.lab ? ' · ' + esc(r.lab) : ''}${evs.some(e => e.crit) ? ' <span class="badge hi">⚠️ срочно</span>' : ''}</div><div class="s">${r.items.length} показ. · ${labSummary(evs)}</div></a>`; }).join('') || '<div class="hint">Пока анализов нет. Нажмите «Добавить анализы».</div>'}
    <div class="hint"><b>Как сдавать анализы правильно:</b><ul class="plain"><li>Кровь - утром натощак: 8-14 часов без еды, можно пить простую воду.</li><li>За 1-2 дня - без тяжёлых тренировок и жирной еды.</li><li>Лучше сдавать в одной лаборатории - так удобнее сравнивать.</li><li>Скажите врачу, какие лекарства и витамины принимаете.</li></ul></div>
    <p class="muted small">Анализы хранятся только на вашем телефоне. Текст анализов отправляется в GigaChat только когда вы нажимаете «Разобрать с ИИ» или распознаёте бланк.</p>${DISCLAIMER}`;
};
function labForm(old) {
  const rec = old ? JSON.parse(JSON.stringify(old)) : {id: Date.now().toString(36), date: new Date().toISOString().slice(0, 10), lab: '', note: '', items: []};
  const opts = cur => `<option value="">- другой показатель -</option>` + window.LAB_GROUPS.map(g => `<optgroup label="${g}">${LABS.filter(l => l.g === g).map(l => `<option value="${l.id}" ${cur === l.id ? 'selected' : ''}>${esc(l.n)}</option>`).join('')}</optgroup>`).join('');
  const units = it => { const d = LAB[it.t]; if (!d) return `<input class="u" value="${esc(it.u)}" placeholder="ед.">`; const us = [d.u, ...(d.u2 || []).map(x => x[0])]; if (it.u && !us.includes(it.u)) us.push(it.u); return `<select class="u">${us.map(u => `<option ${u === (it.u || d.u) ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>`; };
  const rowsHtml = () => rec.items.map((it, i) => `<div class="lrow" data-i="${i}"><div class="row"><select class="t">${opts(it.t)}</select><button class="btn gray sm del" title="Удалить">✕</button></div>
    ${it.t ? '' : `<input class="n" value="${esc(it.n)}" placeholder="Название, как на бланке">`}
    <div class="row"><input class="v" inputmode="decimal" value="${esc(it.v)}" placeholder="Результат">${units(it)}</div>
    <div class="row small"><span class="muted">Норма с бланка:</span><input class="lo" inputmode="decimal" value="${esc(it.lo)}" placeholder="от"><input class="hi" inputmode="decimal" value="${esc(it.hi)}" placeholder="до"></div></div>`).join('') || '<p class="muted">Показателей пока нет - распознайте бланк или добавьте вручную.</p>';
  app.innerHTML = `<h1>${old ? '✏️ Изменить анализы' : '➕ Новые анализы'}</h1>
    <div class="labform"><label>Дата сдачи<input type="date" id="ldate" value="${rec.date}"></label><label>Лаборатория<input id="llab" value="${esc(rec.lab)}" placeholder="необязательно"></label></div>
    <details class="card" ${old ? '' : 'open'}><summary class="t">📷 Быстро заполнить из бланка</summary>
      <label class="btn gray block">📷 Фото бланка<input type="file" id="lphoto" accept="image/*" hidden></label>
      <p class="muted small">Фото распознаётся прямо на телефоне. Снимайте ровно, при хорошем свете, чтобы цифры были чёткими.</p>
      <textarea id="ltext" rows="4" placeholder="Или вставьте текст анализов (из письма, PDF, приложения лаборатории), или надиктуйте: «гемоглобин 115, ферритин 9, норма от 15 до 150»"></textarea>
      <div class="row"><button class="btn gray" id="lmic">🎤</button><button class="btn" id="lparse">🔎 Найти показатели</button></div><div id="lst" class="muted small"></div></details>
    <h2>Показатели</h2><div class="muted small">Проверьте цифры и единицы! Если на бланке есть норма (референсный интервал) - впишите её: у каждой лаборатории нормы немного свои.</div>
    <div id="lrows"></div>
    <div class="row"><button class="btn gray" id="ladd">➕ Показатель</button>${Object.keys(LAB_SETS).map(k => `<button class="btn gray sm lset">${k}</button>`).join('')}</div>
    <label>Примечание (самочувствие, лекарства, беременность)<textarea id="lnote" rows="2">${esc(rec.note)}</textarea></label>
    <button class="btn block" id="lsave">💾 Сохранить и посмотреть результат</button>`;
  const sync = () => $$('.lrow').forEach(r => { const it = rec.items[+r.dataset.i]; it.v = r.querySelector('.v').value.trim(); it.u = r.querySelector('.u').value.trim(); it.lo = r.querySelector('.lo').value.trim(); it.hi = r.querySelector('.hi').value.trim(); const n = r.querySelector('.n'); if (n) it.n = n.value.trim(); });
  const draw = () => {
    $('#lrows').innerHTML = rowsHtml();
    $$('.lrow .t').forEach(s => s.onchange = () => { sync(); const it = rec.items[+s.closest('.lrow').dataset.i]; it.t = s.value; it.n = LAB[s.value]?.n || ''; it.u = LAB[s.value]?.u || ''; draw(); });
    $$('.lrow .del').forEach(b => b.onclick = () => { sync(); rec.items.splice(+b.closest('.lrow').dataset.i, 1); draw(); });
  };
  const addItems = list => { sync(); list.forEach(it => { const i = rec.items.findIndex(x => it.t && x.t === it.t); if (i >= 0 && !rec.items[i].v) rec.items[i] = it; else if (i < 0) rec.items.push(it); }); draw(); };
  draw();
  micButton($('#ltext'), $('#lmic'), $('#lst')); $('#lmic').innerHTML = '🎤';
  $('#ladd').onclick = () => addItems([{t: '', n: '', v: '', u: '', lo: '', hi: ''}]);
  $$('.lset').forEach(b => b.onclick = () => addItems(LAB_SETS[b.textContent].map(t => ({t, n: LAB[t].n, v: '', u: LAB[t].u, lo: '', hi: ''}))));
  const parse = async text => {
    if (!text.trim()) return;
    $('#lst').textContent = '🔎 Ищу показатели в тексте...'; $('#lparse').disabled = true;
    const r = await extractLabs(text); $('#lparse').disabled = false;
    if (r.date) $('#ldate').value = r.date; if (r.lab && !$('#llab').value) $('#llab').value = r.lab;
    addItems(r.items);
    $('#lst').textContent = r.items.length ? `Нашёл показателей: ${r.items.length}${r.ai ? '' : ' (ИИ недоступен - разобрал по ключевым словам)'}. Обязательно сверьте цифры с бланком.` : 'Не нашёл показателей. Попробуйте другое фото или добавьте вручную.';
  };
  $('#lparse').onclick = () => parse($('#ltext').value);
  $('#lphoto').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('#lst').textContent = '📷 Распознаю текст на фото (первый раз загрузка ~10-20 секунд)...';
    try { const t = await ocr(f, n => { $('#lst').textContent = `📷 Распознаю текст: ${n}%`; }); $('#ltext').value = t; await parse(t); }
    catch (err) { $('#lst').textContent = '❌ ' + err.message + ' Можно вставить текст или ввести показатели вручную.'; }
  };
  $('#lsave').onclick = () => {
    sync(); rec.items = rec.items.filter(it => it.v !== '' && (it.t || it.n));
    if (!rec.items.length) { $('#lst').textContent = ''; alert('Добавьте хотя бы один показатель с результатом.'); return; }
    rec.date = $('#ldate').value || rec.date; rec.lab = $('#llab').value.trim(); rec.note = $('#lnote').value.trim();
    if (old && (JSON.stringify(old.items) !== JSON.stringify(rec.items) || (old.note || '') !== rec.note)) rec.ai = null;
    store.set('labs', store.get('labs', []).filter(r => r.id !== rec.id).concat([rec])); location.hash = '#/labs/' + rec.id;
  };
}
function labResult(rec, p) {
  const evs = rec.items.map(it => labEval(it, p)), crit = rec.items.filter((it, i) => evs[i].crit);
  const order = i => evs[i].crit ? 0 : evs[i].st === 'ok' ? 3 : evs[i].st === 'unk' ? 2 : 1;
  const idx = rec.items.map((_, i) => i).sort((a, b) => order(a) - order(b));
  const srcs = [...new Set(evs.filter(e => e.st === 'lo' || e.st === 'hi').flatMap(e => e.d?.src || []))];
  app.innerHTML = `<h1>🧪 Анализы от ${dateRu(rec.date)}</h1>${rec.lab ? `<p class="muted">${esc(rec.lab)}</p>` : ''}
    ${crit.length ? `<div class="warn"><b>⚠️ Есть опасные значения:</b> ${crit.map(it => esc(labName(it))).join(', ')}. Свяжитесь с врачом сегодня. При плохом самочувствии (сильная слабость, боль в груди, спутанность сознания, обморок) - звоните 103.</div>` : ''}
    <div class="card"><div class="t">Итог</div><div>${labSummary(evs)}</div></div>
    <div id="lai">${rec.ai ? (rec.ai.ctx !== labCtx(p, rec) ? '<div class="hint small">После этого разбора изменилась анкета или примечание - нажмите «Разобрать заново», чтобы объяснение учло изменения.</div>' : '') + labAiHtml(rec.ai) : `<button class="btn block" id="laibtn">🤖 Разобрать с ИИ простыми словами</button><p class="muted small center">ИИ объяснит всё вместе, свяжет с вашей анкетой и проверит свой ответ по источникам.</p>`}</div>
    <h2>Каждый показатель</h2>${idx.map(i => labItemHtml(rec, rec.items[i], evs[i], p)).join('')}
    ${srcs.length ? sourcesHtml(srcs) : ''}
    <div class="row"><a class="btn gray" href="#/labs/${rec.id}/edit">✏️ Изменить</a><button class="btn gray" id="ldel">🗑 Удалить</button><a class="btn gray" href="#/labs">Все анализы</a></div>
    <p class="muted small">Нормы зависят от лаборатории, возраста, пола, беременности и лекарств. Если на бланке своя норма - она главнее. Одно отклонение - ещё не болезнь: диагноз ставит врач.</p>${DISCLAIMER}`;
  $('#ldel').onclick = () => { if (confirm('Удалить эти анализы?')) { store.set('labs', store.get('labs', []).filter(r => r.id !== rec.id)); location.hash = '#/labs'; } };
  const b = $('#laibtn'); if (!b) { const rb = $('#lredo'); if (rb) rb.onclick = () => { rec.ai = null; saveRec(rec); views.labs(rec.id); }; return; }
  b.onclick = async () => {
    $('#lai').innerHTML = '<div class="spinner"></div><p class="muted small center" id="aist">🔎 Ищу исследования по отклонениям...</p>';
    try {
      const bad = rec.items.filter((it, i) => evs[i].st === 'lo' || evs[i].st === 'hi').map((it, i) => labName(it) + ' ' + ST[evs[rec.items.indexOf(it)].st][1]);
      let refs = {}; if (bad.length) { try { refs = await findEvidence('Питание и образ жизни при отклонениях в анализах: ' + bad.join(', ')); } catch (e) { refs = {}; } }
      $('#aist').textContent = '✍️ Готовлю объяснение...';
      const sys = systemLabs(p, rec, evs, refs), hist = [{role: 'user', content: 'Объясни мои анализы простыми словами: что в норме, что изменено, что это значит и что мне делать.'}];
      const draft = await askAI(sys, hist, false);
      $('#aist').textContent = '🧐 Проверяю ответ: ищу ошибки и сверяю с источниками...';
      const chk = await selfCheck(sys, hist, draft);
      const used = withSources(chk.text, refs).used.filter(k => refs[k]);
      const cur = store.get('labs', []).find(r => r.id === rec.id);
      if (cur && JSON.stringify(cur.items) === JSON.stringify(rec.items) && cur.note === rec.note) { cur.ai = {content: chk.text, refs: Object.fromEntries(used.map(k => [k, refs[k]])), issues: chk.issues, checked: chk.checked, ctx: labCtx(p, rec)}; saveRec(cur); }
      views.labs(rec.id);
    } catch (e) { $('#lai').innerHTML = `<div class="warn">${esc(e.message)}</div><button class="btn block" id="laibtn2">Попробовать ещё раз</button>`; $('#laibtn2').onclick = () => views.labs(rec.id); }
  };
}
const labCtx = (p, rec) => JSON.stringify([p.sex, p.age, p.height, p.weight, p.conds, p.allergies, p.budget, p.per, p.people, p.city, p.style, rec.note || '']);
const saveRec = rec => store.set('labs', store.get('labs', []).map(r => r.id === rec.id ? rec : r));
function labAiHtml(m) {
  const {html, used} = withSources(m.content, m.refs || {});
  return `<div class="msg a"><div class="t">🤖 Объяснение простыми словами</div>${html}${checkHtml(m)}${sourcesHtml(used, m.refs || {})}</div><button class="btn gray sm" id="lredo">🔄 Разобрать заново</button>`;
}
function labTrendView(recs, p) {
  const asc = recs.slice().reverse(), keys = [...new Set(asc.flatMap(r => r.items.map(labKey)))];
  const rows = keys.map(k => { const pts = asc.map(r => [r, r.items.find(i => labKey(i) === k)]).filter(x => x[1] && num(x[1].v) != null); return [k, pts]; }).filter(x => x[1].length > 1);
  app.innerHTML = `<h1>📈 Динамика анализов</h1><p class="muted">Как менялись показатели от сдачи к сдаче. ✅ - норма, ⬆️ - выше, ⬇️ - ниже.</p>
    ${rows.map(([k, pts]) => `<div class="card"><div class="t">${esc(labName(pts[0][1]))}</div><div class="trendrow">${pts.map(([r, it]) => `<span>${ST[labEval(it, p).st][0]} <b>${esc(it.v)}</b><br><span class="muted small">${dateRu(r.date)}</span></span>`).join('<span class="muted">→</span>')}</div>${labTrend(pts[pts.length - 1][0], pts[pts.length - 1][1], labEval(pts[pts.length - 1][1], p), p)}</div>`).join('') || '<div class="hint">Пока нет показателей, сданных больше одного раза.</div>'}
    <a class="btn gray block" href="#/labs">← Все анализы</a>`;
}

function msgHtml(m) {
  if (m.role === 'user') return `<div class="msg u">${esc(m.content)}</div>`;
  if (m.role === 'error') return `<div class="warn">${esc(m.content)}</div>`;
  const {html, used} = withSources(m.content, m.refs || {});
  return `<div class="msg a">${html}${checkHtml(m)}${sourcesHtml(used, m.refs || {})}<div class="flagrow">${flagBtn} <span class="small muted">ответ неточный?</span></div></div>`;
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
  if (STYLE[o.style]) set('style', o.style, 'Как удобно питаться', STYLE[o.style][1]);
  if (TIMES.some(t => t[0] == o.cook_time)) set('cookTime', +o.cook_time, 'Время на готовку', TIMES.find(t => t[0] == o.cook_time)[1]);
  p.story = text; if (o.want) p.want = String(o.want);
  const missing = [!p.sex && 'пол', !+p.age && 'возраст', !+p.height && 'рост', !+p.weight && 'вес'].filter(Boolean);
  $('#res').innerHTML = `${(o.red_flags || []).length ? `<div class="warn"><b>⚠️ Важно:</b> ${o.red_flags.map(esc).join(' ')} При сильной боли, кровотечении, потере сознания - звоните 103.</div>` : ''}
    ${!ai ? `<div class="tip">ИИ сейчас недоступен (${esc(err)}). Анкета заполнена автоматически по ключевым словам - проверьте её.</div>` : ''}
    ${o.summary ? `<div class="why"><b>Как я понял:</b> ${esc(o.summary)}${o.want ? '<br><b>Ваша цель:</b> ' + esc(o.want) : ''}</div>` : ''}
    <div class="card"><div class="t">Заполнено в анкете</div>${ch.length ? `<table>${ch.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : '<p class="muted">Не удалось ничего извлечь. Расскажите подробнее.</p>'}</div>
    ${missing.length ? `<div class="tip">Не хватает: ${missing.join(', ')}. Допишите в рассказ или поправьте в анкете.</div>` : ''}
    ${(o.questions || []).length ? `<div class="hint"><b>Уточните, чтобы меню было точнее:</b><ul>${o.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
    ${!STYLE[p.style] ? '<div class="tip">Ещё один вопрос: как вам удобнее питаться - готовить самому или покупать готовое? Ответьте в «Стратегии питания» после применения.</div>' : ''}
    <button class="btn block" id="apply">✅ Применить и составить меню</button>
    <div class="row"><a class="btn gray" href="#/profile" id="edit">✏️ Проверить анкету</a><a class="btn gray" href="#/style" id="stl">🍽 Стратегия питания</a><button class="btn gray" id="ask">💬 Советы ИИ</button></div>`;
  const apply = () => saveProfile(Object.assign(profile(), p));
  $('#apply').onclick = () => { apply(); location.hash = filled(p) ? '#/menu' : '#/profile'; };
  $('#edit').onclick = apply; $('#stl').onclick = apply;
  $('#ask').onclick = () => { apply(); sessionStorage.setItem('ask', 'Дай мне персональные рекомендации по питанию с учётом моего рассказа и анкеты: что можно, что ограничить, примерный рацион в мой бюджет.' + (p.want ? ' Моя цель: ' + p.want : '')); location.hash = '#/ai'; };
}

function route() {
  app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); window.scrollTo(0, 0);
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  app.onclick = app.oninput = app.onchange = null; $$('dialog.dlg').forEach(d => d.remove());
  (views[parts[0]] || views.home)(parts[1], parts[2]);
  window.scrollTo(0, 0);
}
$('#back').onclick = () => history.length > 1 ? history.back() : (location.hash = '#/');
syncMine();
window.addEventListener('hashchange', route);
route();
setInterval(remTick, 20000); remTick();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

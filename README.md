# pitanie - «ЕдаЛечит»
Лечебное и здоровое питание: расчёт рациона по болезням, аллергиям и бюджету (PWA).

- Статическое PWA (HTML/CSS/JS без сборщика), публикуется через GitHub Pages.
- Данные: `data/foods.js` (состав и цены, руб/кг Москва), `data/dishes.js` (блюда, халяль), `data/cities.js` (коэффициенты цен по городам России),
  `data/conditions.js` (болезни и правила питания со ссылками), `data/sources.js` (клинические рекомендации, ВОЗ, ESPEN, ADA, KDIGO и др.).
- База знаний для ИИ и разработчиков: `knowledge/SKILL.md`.
- ИИ: GigaChat через прокси `proxy/` на Vercel (`https://pitanie-ai.vercel.app/api/chat`). Ключ - в переменной окружения Vercel `GIGACHAT_AUTH_KEY`;
  пользователь может указать свой ключ в настройках (хранится только в `localStorage`).
- Деплой прокси: `VERCEL_TOKEN=... python3 proxy/deploy.py`.
- Проверка: `node --check app.js` и открыть `index.html` через любой статический сервер.

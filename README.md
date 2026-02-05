# MELL FAMILY — Telegram Mini App (главная страница)

Это стартовый каркас главной страницы «тапалки» под Telegram Mini Apps:

- Тап по главному персонажу → начисляет `rewardPerTap`
- Пассивный доход `profitPerHour` начисляется по времени (каждую секунду в UI, а по факту по `deltaMs` — чтобы корректно учитывалось время, когда миниапп закрыт)
- Состояние хранится в `localStorage` (позже подключим бекенд)

## Структура

- `index.html` — разметка
- `styles.css` — стили
- `app.js` — логика тап/доход/таймер/энергия + сохранение
- `assets/` — ваши картинки

## Быстрый запуск локально

Любой статический сервер:

### Вариант 1: Python
```bash
cd mell-family-miniapp
python -m http.server 5173
```

Открыть: `http://localhost:5173`

### Вариант 2: Node (http-server)
```bash
npx http-server -p 5173
```

## Под Telegram

1. Загрузите файлы на https домен (или используйте ngrok/Cloudflare tunnel).
2. В BotFather настройте Mini App / Web App URL на `index.html`.
3. Откройте миниапп из Telegram — WebApp API будет доступен автоматически.

## Где менять цифры

В `app.js` → `defaultState`:
- `profitPerHour` (BigInt)
- `rewardPerTap` (BigInt)
- `energy`, `maxEnergy`, `energyRegenPerSec`

---

Дальше можем вместе:
- сделать страницу «Улучшай» (апгрейды, множители, скины)
- добавить серверную синхронизацию (чтобы баланс нельзя было накрутить)
- сделать отдельные экраны: Турниры/Боксы/Слоты/Друзья/Бонусы
- добавить анимации монет/частиц и звук

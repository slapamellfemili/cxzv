/* ===== Mell Family Mini App — Main Screen =====
   - Тап по персонажу: +rewardPerTap
   - Пассивный доход: profitPerHour начисляется каждую секунду (по факту — по deltaMs, чтобы не терять офлайн-время)
   - Состояние хранится в localStorage (позже можно заменить на бекенд)
*/

(() => {
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      // tg.disableVerticalSwipes(); // можно включить, если нужно (не всем нравится)
    } catch (_) {}
  }

  const STORAGE_KEY = "mell_family_state_v1";

  /** @type {{
    schemaVersion: number,
    fa: bigint,
    t: number,
    profitPerHour: bigint,
    rewardPerTap: bigint,
    energy: number,
    maxEnergy: number,
    energyRegenPerSec: number,
    lastUpdateMs: number,
    passiveCarry: bigint,
    eventEndsAtMs: number,
    level: number,
    rank: number,
    xp: number,
    userName: string
  }} */
  let state = loadState();

  // ===== DOM =====
  const $ = (id) => document.getElementById(id);

  const faBalanceEl = $("faBalance");
  const tBalanceEl = $("tBalance");
  const profitPerHourEl = $("profitPerHour");
  const rewardPerTapEl = $("rewardPerTap");
  const energyValEl = $("energyVal");
  const energyMaxEl = $("energyMax");
  const energyFillEl = $("energyFill");
  const eventTimerEl = $("eventTimer");
  const levelBadgeEl = $("levelBadge");
  const rankBadgeEl = $("rankBadge");
  const userNameEl = $("userName");
  const xpFillEl = $("xpFill");
  const tapArea = $("tapArea");
  const floatLayer = $("floatLayer");
  const toastEl = $("toast");

  // Avatar / user init from Telegram
  initUserFromTelegram();

  // ===== Events =====
  // Tap by click / touch / keyboard
  tapArea.addEventListener("pointerdown", (e) => {
    tapArea.classList.add("pressed");
    handleTap(e);
  });

  window.addEventListener("pointerup", () => tapArea.classList.remove("pressed"));
  window.addEventListener("pointercancel", () => tapArea.classList.remove("pressed"));

  tapArea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleTap(null);
    }
  });

  // Menu buttons
  document.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-action");
      if (!action) return;
      onAction(action);
    });
  });

  $("upgradeBtn").addEventListener("click", () => {
    toast("Скоро: улучшения (доход/тап/энергия).");
    if (tg?.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
  });

  document.addEventListener("visibilitychange", () => {
    // при возвращении на вкладку — сразу дотикаем доход
    if (!document.hidden) {
      tick(Date.now());
      render();
    }
  });

  // ===== Main Loop =====
  // Один раз сразу, чтобы начислить офлайн-доход
  tick(Date.now());
  render();

  setInterval(() => {
    tick(Date.now());
    render();
  }, 1000);

  // ===== Logic =====
  function handleTap(pointerEvent) {
    if (state.energy < 1) {
      toast("Нет энергии ⚡");
      if (tg?.HapticFeedback) tg.HapticFeedback.notificationOccurred("error");
      return;
    }

    // reward
    state.fa += state.rewardPerTap;
    state.energy -= 1;

    // feedback
    if (tg?.HapticFeedback) tg.HapticFeedback.impactOccurred("light");

    // Visual feedback
    const pos = getTapPosition(pointerEvent);
    spawnRipple(pos.x, pos.y);
    spawnCoins(pos.x, pos.y);
    spawnFloat(`+${formatCompactBigInt(state.rewardPerTap)}`, pos.x, pos.y);

    saveStateThrottled();
    render();
  }

  function tick(nowMs) {
    const deltaMsNum = nowMs - state.lastUpdateMs;
    if (deltaMsNum <= 0) return;

    // 1) Passive income: profitPerHour * deltaMs / 3_600_000
    const deltaMs = BigInt(deltaMsNum);
    const numerator = state.profitPerHour * deltaMs + state.passiveCarry;
    const add = numerator / 3600000n;
    state.passiveCarry = numerator % 3600000n;
    state.fa += add;

    // 2) Energy regen
    const deltaSec = deltaMsNum / 1000;
    if (deltaSec > 0 && state.energy < state.maxEnergy) {
      state.energy = Math.min(state.maxEnergy, state.energy + deltaSec * state.energyRegenPerSec);
    }

    // 3) Event timer (demo)
    if (state.eventEndsAtMs < nowMs) {
      // перезапуск события (демо)
      state.eventEndsAtMs = nowMs + 3 * 60 * 60 * 1000; // +3 часа
    }

    state.lastUpdateMs = nowMs;
    saveStateThrottled();
  }

  function onAction(action) {
    // Пока без роутинга — просто заглушки.
    const map = {
      tournaments: "Турниры — скоро",
      boxes: "Боксы — скоро",
      gift: "Подарок — скоро",
      slots: "Слоты — скоро",
      aviator: "Авиатор — скоро",
      beton: "BETON — скоро",
      shop: "Магазин — скоро",
      casino: "Casino — скоро",
      home: "Главная",
      friends: "Друзья — скоро",
      bonus: "Бонусы — скоро",
    };
    toast(map[action] || action);
    if (tg?.HapticFeedback) tg.HapticFeedback.impactOccurred("soft");
  }

  // ===== Render =====
  function render() {
    faBalanceEl.textContent = formatWithSpacesBigInt(state.fa);
    tBalanceEl.textContent = formatT(state.t);

    profitPerHourEl.textContent = formatCompactBigInt(state.profitPerHour);
    rewardPerTapEl.textContent = formatCompactBigInt(state.rewardPerTap);

    energyValEl.textContent = String(Math.floor(state.energy));
    energyMaxEl.textContent = String(state.maxEnergy);
    const ratio = state.maxEnergy > 0 ? state.energy / state.maxEnergy : 0;
    energyFillEl.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;

    eventTimerEl.textContent = formatCountdown(state.eventEndsAtMs - Date.now());

    // У ромбиков (badge) текст внутри <span>, чтобы компенсировать поворот.
    const lvlSpan = levelBadgeEl?.querySelector?.("span") || levelBadgeEl;
    if (lvlSpan) lvlSpan.textContent = String(state.level);
    const rankSpan = rankBadgeEl?.querySelector?.("span") || rankBadgeEl;
    if (rankSpan) rankSpan.textContent = String(state.rank);
    userNameEl.textContent = state.userName;
    const xpClamped = Math.max(0, Math.min(1, state.xp));
    // В референсе подсвечен "хвост" справа. Делаем его видимым всегда (минимум ~6%),
    // и при этом слегка завязываем на xp (чем выше xp, тем меньше зелёный хвост).
    const tail = Math.max(0.06, 1 - xpClamped);
    xpFillEl.style.width = `${tail * 100}%`;
  }

  // ===== UI Helpers =====

  function spawnRipple(x, y) {
    const el = document.createElement("div");
    el.className = "ripple";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 650);
  }


  function spawnFloat(text, x, y) {
    const el = document.createElement("div");
    el.className = "float";
    el.innerHTML = `<img src="./assets/coin_fa.png" alt="" /> <span>${escapeHtml(text)}</span>`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  function spawnCoins(x, y) {
    // "Вылет" монеток при тапе
    const count = 8;
    for (let i = 0; i < count; i++) {
      const el = document.createElement("img");
      el.className = "coin-particle";
      el.src = "./assets/coin_fa.png";
      el.alt = "";
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;

      const dx = Math.round((Math.random() - 0.5) * 140); // -70..70
      const dy = -Math.round(80 + Math.random() * 140);  // вверх
      const rot = Math.round((Math.random() - 0.5) * 160);
      const dur = Math.round(520 + Math.random() * 260);

      el.style.setProperty("--dx", `${dx}px`);
      el.style.setProperty("--dy", `${dy}px`);
      el.style.setProperty("--rot", `${rot}deg`);
      el.style.animationDuration = `${dur}ms`;

      floatLayer.appendChild(el);
      setTimeout(() => el.remove(), dur + 60);
    }
  }

  function getTapPosition(pointerEvent) {
    // координаты относительно floatLayer (оно = arena)
    const rect = floatLayer.getBoundingClientRect();
    if (!pointerEvent) {
      return { x: rect.width / 2, y: rect.height / 2 };
    }
    const clientX = pointerEvent.clientX ?? rect.left + rect.width / 2;
    const clientY = pointerEvent.clientY ?? rect.top + rect.height / 2;
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove("show"), 1400);
  }

  // ===== Formatting =====
  function formatT(v) {
    // 2 знака после запятой, но без лишних нулей
    const s = (Math.round(v * 100) / 100).toFixed(2);
    return s.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
  }

  function formatWithSpacesBigInt(n) {
    const s = n.toString();
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }

  function formatCompactBigInt(n) {
    const abs = n < 0n ? -n : n;
    const units = [
      { v: 1000000000000n, s: "T" },
      { v: 1000000000n, s: "B" },
      { v: 1000000n, s: "M" },
      { v: 1000n, s: "K" },
    ];

    for (const u of units) {
      if (abs >= u.v) {
        const intPart = abs / u.v;
        const rem = abs % u.v;
        const dec = (rem * 10n) / u.v; // 1 знак после запятой
        const sign = n < 0n ? "-" : "";
        if (dec === 0n) return `${sign}${intPart.toString()}${u.s}`;
        return `${sign}${intPart.toString()}.${dec.toString()}${u.s}`;
      }
    }
    return n.toString();
  }

  function formatCountdown(msLeft) {
    const ms = Math.max(0, msLeft);
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }

  function pad2(n) {
    return n < 10 ? `0${n}` : String(n);
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  // ===== State persistence =====
  function loadState() {
    const now = Date.now();

    /** @type {any} */
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch (_) {}

    const defaultState = {
      schemaVersion: 2,
      fa: 548353539459n,
      t: 32.24,
      profitPerHour: 101700000000n, // 101.7B/час
      rewardPerTap: 12300000n,      // 12.3M/тап
      energy: 1000,
      maxEnergy: 1000,
      energyRegenPerSec: 1,
      lastUpdateMs: now,
      passiveCarry: 0n,
      eventEndsAtMs: now + (2 * 60 * 60 + 19 * 60 + 54) * 1000, // 02:19:54 (как на рефе)
      level: 9,
      rank: 10,
      xp: 0.90,
      userName: "Игрок",
    };

    if (!raw) return defaultState;

    const rawVersion = typeof raw.schemaVersion === "number" ? raw.schemaVersion : 0;

    const rawFa = toBigInt(raw.fa, defaultState.fa);
    let rawProfit = toBigInt(raw.profitPerHour, defaultState.profitPerHour);
    let rawTap = toBigInt(raw.rewardPerTap, defaultState.rewardPerTap);
    let rawCarry = toBigInt(raw.passiveCarry, defaultState.passiveCarry);

    // Миграция со старых версий (в ранних прототипах доход/тап могли сохраняться как 0)
    if (rawVersion < 2) {
      if (rawProfit === 0n) rawProfit = defaultState.profitPerHour;
      if (rawTap === 0n) rawTap = defaultState.rewardPerTap;
    }

    return {
      ...defaultState,
      ...raw,
      // BigInt fields:
      fa: rawFa,
      profitPerHour: rawProfit,
      rewardPerTap: rawTap,
      passiveCarry: rawCarry,
      // numbers:
      t: typeof raw.t === "number" ? raw.t : defaultState.t,
      energy: typeof raw.energy === "number" ? raw.energy : defaultState.energy,
      maxEnergy: typeof raw.maxEnergy === "number" ? raw.maxEnergy : defaultState.maxEnergy,
      energyRegenPerSec: typeof raw.energyRegenPerSec === "number" ? raw.energyRegenPerSec : defaultState.energyRegenPerSec,
      lastUpdateMs: typeof raw.lastUpdateMs === "number" ? raw.lastUpdateMs : defaultState.lastUpdateMs,
      eventEndsAtMs: typeof raw.eventEndsAtMs === "number" ? raw.eventEndsAtMs : defaultState.eventEndsAtMs,
      level: typeof raw.level === "number" ? raw.level : defaultState.level,
      rank: typeof raw.rank === "number" ? raw.rank : defaultState.rank,
      xp: typeof raw.xp === "number" ? raw.xp : defaultState.xp,
      userName: typeof raw.userName === "string" ? raw.userName : defaultState.userName,
      schemaVersion: defaultState.schemaVersion,
    };
  }

  function toBigInt(v, fallback) {
    try {
      if (typeof v === "bigint") return v;
      if (typeof v === "number") return BigInt(Math.floor(v));
      if (typeof v === "string") return BigInt(v);
      return fallback;
    } catch (_) {
      return fallback;
    }
  }

  let saveTimer = null;
  function saveStateThrottled() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveState();
    }, 250);
  }

  function saveState() {
    const out = {
      ...state,
      fa: state.fa.toString(),
      profitPerHour: state.profitPerHour.toString(),
      rewardPerTap: state.rewardPerTap.toString(),
      passiveCarry: state.passiveCarry.toString(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
    } catch (_) {}
  }

  function initUserFromTelegram() {
    if (!tg) return;

    const u = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    if (!u) return;

    const name = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
    if (name) state.userName = name;

    // Если у пользователя есть фото — можем попробовать поставить в avatarImg
    // Важно: photo_url бывает не всегда; плюс CORS зависит от окружения.
    const avatarImg = document.getElementById("avatarImg");
    if (avatarImg && u.photo_url) {
      avatarImg.src = u.photo_url;
      const characterImg = document.getElementById("characterImg");
      if (characterImg) characterImg.src = u.photo_url;
    }

    saveStateThrottled();
  }
})();

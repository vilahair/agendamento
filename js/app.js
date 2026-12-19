const REPO_LOGO_PATH = "./assets/logo-vilahair.png";
const FALLBACK_LOGO_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
    <circle cx="80" cy="80" r="76" fill="#09090b" stroke="#d4af37" stroke-width="4"/>
    <circle cx="80" cy="80" r="66" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>
    <text x="80" y="64" text-anchor="middle" fill="#d4af37" font-family="Georgia,serif" font-size="18" font-weight="700">VN</text>
    <text x="80" y="92" text-anchor="middle" fill="#f5f5f7" font-family="Arial,sans-serif" font-size="22" font-weight="800">VILAHAIR</text>
    <text x="80" y="114" text-anchor="middle" fill="#cbd5e1" font-family="Arial,sans-serif" font-size="11" letter-spacing="2">BARBEARIA</text>
  </svg>
`);

const TIMEZONE = "America/Sao_Paulo";
const STORAGE_KEY = "vilahair_state_v15_full_ui";
const LEGACY_KEYS = [
  "vilahair_state_v14_ui_pack",
  "vilahair_state_v13_split_files",
  "vilahair_state_v12_github_ready",
];
const channel =
  "BroadcastChannel" in window ? new BroadcastChannel("vilahair_sync") : null;

function getNowPartsTZ() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(
    parts.filter((p) => p.type !== "literal").map((p) => [p.type, p.value]),
  );
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    minutes: (Number(map.hour) % 24) * 60 + Number(map.minute),
  };
}
function todayISO() {
  return getNowPartsTZ().date;
}
function shiftISO(baseISO, deltaDays) {
  const d = new Date(baseISO + "T12:00:00");
  d.setDate(d.getDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}
function toMin(hhmm) {
  const [h, m] = String(hhmm || "00:00")
    .split(":")
    .map(Number);
  return (h || 0) * 60 + (m || 0);
}
function fromMin(min) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}
function fmtBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
function isPastSlotForDate(dateStr, startHHMM) {
  const now = getNowPartsTZ();
  if (dateStr < now.date) return true;
  if (dateStr > now.date) return false;
  return toMin(startHHMM) < now.minutes;
}

const DEFAULT_STATE = {
  logoUrl: REPO_LOGO_PATH,
  rules: {
    openHour: "09:00",
    closeHour: "19:00",
    stepMinutes: 15,
    defaultPauses: [{ start: "13:00", end: "14:00" }],
    dayOverrides: {},
    cancelMinHours: 6,
    urgentAlertHours: 2,
  },
  pricing: {
    globalAdjustment: {
      active: false,
      mode: "percent",
      value: 0,
      serviceIds: [],
    },
    dateRules: [
      {
        id: "adj-fim-ano",
        name: "Fim de ano",
        startDate: "2026-12-20",
        endDate: "2026-12-31",
        mode: "percent",
        value: 15,
        serviceIds: [],
        active: true,
      },
    ],
  },
  services: [
    {
      id: "srv-corte",
      name: "Corte",
      price: 45,
      step1: 30,
      pause: 0,
      step2: 0,
      incompatibleWith: [],
    },
    {
      id: "srv-barba",
      name: "Barba",
      price: 35,
      step1: 30,
      pause: 0,
      step2: 0,
      incompatibleWith: [],
    },
    {
      id: "srv-prog",
      name: "Progressiva",
      price: 160,
      step1: 30,
      pause: 60,
      step2: 30,
      incompatibleWith: ["srv-botox"],
    },
    {
      id: "srv-botox",
      name: "Botox Capilar",
      price: 130,
      step1: 30,
      pause: 45,
      step2: 15,
      incompatibleWith: ["srv-prog"],
    },
  ],
  barbers: [
    {
      id: "barb-1",
      name: "Rafael",
      email: "rafael@vilahair.local",
      active: true,
      schedule: {
        closed: false,
        openHour: "09:00",
        closeHour: "19:00",
        pauses: [{ start: "13:00", end: "14:00" }],
        dayOverrides: {},
      },
    },
    {
      id: "barb-2",
      name: "Bruno",
      email: "bruno@vilahair.local",
      active: true,
      schedule: {
        closed: false,
        openHour: "09:00",
        closeHour: "19:00",
        pauses: [{ start: "13:00", end: "14:00" }],
        dayOverrides: {},
      },
    },
  ],
  clients: [
    {
      id: "cli-1",
      name: "Tiago Mendes",
      email: "tiago@gmail.com",
      whatsapp: "+5511999991111",
      dependents: [{ id: "dep-1", name: "Lucas (filho)" }],
    },
    {
      id: "cli-2",
      name: "André Rocha",
      email: "andre@gmail.com",
      whatsapp: "+5511999992222",
      dependents: [],
    },
  ],
  appointments: [],
  logs: [],
  session: {
    role: "cliente",
    clientId: "cli-1",
    barberId: "barb-1",
    clienteTab: "agendar",
    barbeiroTab: "agenda",
    adminTab: "agenda_admin",
  },
  filters: {
    logType: "todos",
    logActor: "todos",
    showMoreLogs: false,
    finPreset: "custom",
    finStart: "",
    finEnd: "",
    finClientId: "",
    finService: "",
    finBarber: "",
  },
  simulateErrorRate: 0,
};

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}
function resolveLogoSrc(saved) {
  return !saved || String(saved).startsWith("data:image/")
    ? REPO_LOGO_PATH
    : saved;
}

function loadState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw)
      for (const k of LEGACY_KEYS) {
        const old = localStorage.getItem(k);
        if (old) {
          raw = old;
          break;
        }
      }
    const parsed = raw ? JSON.parse(raw) : {};
    const base = cloneDefault();
    const logs = Array.isArray(parsed.logs)
      ? parsed.logs.filter((l) => l.type !== "sistema")
      : [];
    return {
      ...base,
      ...parsed,
      logoUrl: resolveLogoSrc(parsed.logoUrl),
      pricing: {
        ...base.pricing,
        ...(parsed.pricing || {}),
        globalAdjustment: {
          ...base.pricing.globalAdjustment,
          ...((parsed.pricing && parsed.pricing.globalAdjustment) || {}),
        },
        dateRules: Array.isArray(parsed.pricing && parsed.pricing.dateRules)
          ? parsed.pricing.dateRules
          : base.pricing.dateRules,
      },
      logs,
      session: { ...base.session, ...(parsed.session || {}) },
      filters: { ...base.filters, ...(parsed.filters || {}) },
      rules: { ...base.rules, ...(parsed.rules || {}) },
    };
  } catch {
    return cloneDefault();
  }
}

let state = loadState();
let draft = {
  date: todayISO(),
  items: [
    {
      personKey: "owner",
      personName: getClient(state.session.clientId)?.name || "Tiago Mendes",
      serviceId: "srv-corte",
      barberId: "barb-1",
      start: "",
    },
  ],
};

// Deep link
(function applyDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, ""),
  );
  const role = params.get("role") || hashParams.get("role");
  const tab = params.get("tab") || hashParams.get("tab");
  const date = params.get("date") || hashParams.get("date");
  if (["cliente", "barbeiro", "admin"].includes(role))
    state.session.role = role;
  if (tab) state.session[state.session.role + "Tab"] = tab;
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) draft.date = date;
})();

function buildDeepLink() {
  const role = state.session.role;
  const tab = state.session[role + "Tab"] || "";
  const url = new URL(window.location.href.split("?")[0].split("#")[0]);
  url.searchParams.set("role", role);
  if (tab) url.searchParams.set("tab", tab);
  if (draft.date) url.searchParams.set("date", draft.date);
  return url.toString();
}

const logoImg = document.getElementById("logoImg");
logoImg.addEventListener("error", () => {
  if (logoImg.src !== FALLBACK_LOGO_SVG) logoImg.src = FALLBACK_LOGO_SVG;
});

function persistOnly() {
  try {
    if (state.simulateErrorRate && Math.random() < state.simulateErrorRate)
      throw new Error("Falha simulada.");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function mutateOptimistic(
  mutator,
  {
    toastOk = "",
    toastErr = "Falha ao salvar. Alteração revertida.",
    broadcast = true,
  } = {},
) {
  const snapshot = JSON.stringify(state);
  mutator();
  render();
  if (!persistOnly()) {
    state = JSON.parse(snapshot);
    render();
    toast(toastErr);
    return false;
  }
  if (broadcast && channel)
    channel.postMessage({ type: "sync", ts: Date.now() });
  if (toastOk) toast(toastOk);
  return true;
}

function saveState(broadcast = true) {
  persistOnly();
  if (broadcast && channel)
    channel.postMessage({ type: "sync", ts: Date.now() });
  render();
}
if (channel)
  channel.onmessage = () => {
    state = loadState();
    render();
    toast("Agenda e registros sincronizados.");
  };

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.style.display = "none";
  }, 3400);
}

function getService(id) {
  return state.services.find((s) => s.id === id);
}
function getBarber(id) {
  return state.barbers.find((b) => b.id === id);
}
function getClient(id) {
  return state.clients.find((c) => c.id === id);
}

function addLog(entry) {
  if (!entry || entry.type === "sistema") return null;
  const item = {
    id: "log-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    at: new Date().toISOString(),
    barberIds: [],
    clientId: null,
    appointmentId: null,
    ...entry,
  };
  state.logs.unshift(item);
  return item;
}

// ==================== PREÇOS ====================
function ruleAppliesToService(rule, sid) {
  return (
    rule &&
    rule.active !== false &&
    (!rule.serviceIds?.length || rule.serviceIds.includes(sid))
  );
}
function applyRuleAmount(basePrice, rule) {
  const val = Number(rule.value || 0);
  return rule.mode === "fixed" ? val : basePrice * (val / 100);
}
function computeServicePrice(sid, dateStr) {
  const srv = getService(sid);
  if (!srv) return { base: 0, final: 0, delta: 0, applied: [] };
  const base = Number(srv.price || 0);
  let delta = 0;
  const applied = [];
  const g = state.pricing?.globalAdjustment;
  if (g?.active && ruleAppliesToService(g, sid)) {
    const d = applyRuleAmount(base, g);
    delta += d;
    applied.push({
      name: "Reajuste geral",
      mode: g.mode,
      value: Number(g.value || 0),
      delta: d,
    });
  }
  for (const r of state.pricing?.dateRules || []) {
    if (
      !r.active ||
      (r.startDate && dateStr < r.startDate) ||
      (r.endDate && dateStr > r.endDate) ||
      !ruleAppliesToService(r, sid)
    )
      continue;
    const d = applyRuleAmount(base, r);
    delta += d;
    applied.push({
      name: r.name || "Data especial",
      mode: r.mode,
      value: Number(r.value || 0),
      delta: d,
    });
  }
  const final = Math.max(0, Math.round((base + delta) * 100) / 100);
  return { base, final, delta: final - base, applied };
}

// ==================== AGENDA ====================
function getBarberDayConfig(barber, dateStr) {
  const base = barber.schedule || state.rules;
  const ov = base.dayOverrides?.[dateStr];
  const src = ov || base;
  return {
    closed: !!src.closed,
    openHour: src.openHour || "09:00",
    closeHour: src.closeHour || "19:00",
    pauses: Array.isArray(src.pauses) ? src.pauses : [],
  };
}
function getServiceIntervals(startMin, srv) {
  const s1End = startMin + Number(srv.step1 || 0);
  const out = [[startMin, s1End]];
  if (Number(srv.step2 || 0) > 0) {
    const s2 = s1End + Number(srv.pause || 0);
    out.push([s2, s2 + Number(srv.step2)]);
  }
  return out;
}
function overlaps(a, b) {
  return a.some(([s1, e1]) => b.some(([s2, e2]) => s1 < e2 && e1 > s2));
}

function getBarberBusyIntervals(barberId, dateStr, extra = [], skipIdx = -1) {
  const barber = getBarber(barberId);
  if (!barber) return [];
  const cfg = getBarberDayConfig(barber, dateStr);
  if (cfg.closed) return [[0, 24 * 60]];
  const busy = (cfg.pauses || []).map((p) => [toMin(p.start), toMin(p.end)]);
  for (const a of state.appointments) {
    if (a.date !== dateStr || ["cancelado", "frustrado"].includes(a.status))
      continue;
    for (const it of a.items) {
      if (it.barberId === barberId) {
        const s = getService(it.serviceId);
        if (s) busy.push(...getServiceIntervals(toMin(it.start), s));
      }
    }
  }
  extra.forEach((it, i) => {
    if (i !== skipIdx && it.barberId === barberId && it.start) {
      const s = getService(it.serviceId);
      if (s) busy.push(...getServiceIntervals(toMin(it.start), s));
    }
  });
  return busy;
}

function getFree15MinStarts(
  barberId,
  dateStr,
  serviceId,
  extra = [],
  skipIdx = -1,
) {
  const barber = getBarber(barberId),
    srv = getService(serviceId);
  if (!barber || !srv) return [];
  const now = getNowPartsTZ();
  if (dateStr < now.date) return [];
  const cfg = getBarberDayConfig(barber, dateStr);
  if (cfg.closed) return [];
  const openM = toMin(cfg.openHour),
    closeM = toMin(cfg.closeHour);
  const busy = getBarberBusyIntervals(barberId, dateStr, extra, skipIdx);
  const out = [];
  for (let t = openM; t < closeM; t += 15) {
    if (dateStr === now.date && t < now.minutes) continue;
    const segs = getServiceIntervals(t, srv);
    if (segs[segs.length - 1][1] <= closeM && !overlaps(segs, busy))
      out.push(fromMin(t));
  }
  return out;
}

function validateDraftItems(items) {
  const now = getNowPartsTZ();
  if (draft.date < now.date) return "Não é possível agendar em datas passadas.";
  const seen = new Map();
  for (const it of items) {
    const key = `${it.personKey}::${it.serviceId}`;
    if (seen.has(key) && seen.get(key) !== it.barberId)
      return "A mesma pessoa não pode marcar o mesmo serviço com barbeiros diferentes.";
    seen.set(key, it.barberId);
  }
  const byPerson = new Map();
  for (const it of items) {
    if (!byPerson.has(it.personKey)) byPerson.set(it.personKey, []);
    byPerson.get(it.personKey).push(it.serviceId);
  }
  for (const [, srvs] of byPerson.entries()) {
    for (const sid of srvs) {
      const s = getService(sid);
      if (!s) continue;
      for (const other of srvs) {
        if (s.incompatibleWith.includes(other))
          return `Serviços incompatíveis para a mesma pessoa: ${s.name} e ${getService(other)?.name || other}.`;
      }
    }
  }
  for (let i = 0; i < items.length; i++) {
    const a = items[i],
      sa = getService(a.serviceId);
    if (!sa || !a.start)
      return "Escolha um horário futuro disponível para cada pessoa.";
    if (isPastSlotForDate(draft.date, a.start))
      return `O horário ${a.start} já passou para hoje.`;
    const ia = getServiceIntervals(toMin(a.start), sa);
    const free = getFree15MinStarts(
      a.barberId,
      draft.date,
      a.serviceId,
      items,
      i,
    );
    if (!free.includes(a.start))
      return `Conflito de horário para ${a.personName} com ${getBarber(a.barberId)?.name} às ${a.start}.`;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j],
        sb = getService(b.serviceId);
      if (a.barberId !== b.barberId || !sb || !b.start) continue;
      if (overlaps(ia, getServiceIntervals(toMin(b.start), sb)))
        return `Mesmo barbeiro (${getBarber(a.barberId)?.name}) não pode atender ${a.personName} e ${b.personName} no mesmo horário.`;
    }
  }
  return null;
}

function hoursUntilAppointment(dateStr, startHHMM) {
  return (
    (new Date(`${dateStr}T${startHHMM}:00`).getTime() - Date.now()) / 3600000
  );
}
function whatsappLink(phone, text) {
  return `https://wa.me/${String(phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

function openModal(html) {
  document.getElementById("modalBox").innerHTML =
    `<div class="sheet-handle"></div>${html}`;
  document.getElementById("modalBackdrop").style.display = "flex";
}
function closeModal() {
  document.getElementById("modalBackdrop").style.display = "none";
}
document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});

function elasticToggleHTML(id, checked, labelText) {
  return `<div class="elastic-field"><button type="button" class="elastic-btn ${checked ? "is-on" : ""}" id="${id}" aria-pressed="${checked ? "true" : "false"}"><span class="elastic-core"></span></button><span class="elastic-label" data-target="${id}">${labelText}</span></div>`;
}
function bindElasticToggles(root) {
  const trigger = (btn) => {
    const next = btn.getAttribute("aria-pressed") !== "true";
    btn.setAttribute("aria-pressed", String(next));
    btn.classList.toggle("is-on", next);
  };
  root.querySelectorAll(".elastic-btn").forEach((btn) => {
    btn.onclick = () => trigger(btn);
  });
  root.querySelectorAll(".elastic-label").forEach((lbl) => {
    lbl.onclick = () => {
      const btn = root.querySelector("#" + lbl.dataset.target);
      if (btn) trigger(btn);
    };
  });
}

function bindHoldButtons(root = document) {
  root.querySelectorAll(".hold-btn").forEach((btn) => {
    const ms = Number(btn.dataset.holdMs || 700),
      fill = btn.querySelector(".hold-fill");
    let timer = null,
      start = 0;
    const stop = () => {
      clearInterval(timer);
      timer = null;
      if (fill) fill.style.width = "0%";
    };
    const startHold = (e) => {
      if (btn.disabled) return;
      if (e.cancelable) e.preventDefault();
      stop();
      start = performance.now();
      timer = setInterval(() => {
        const pct = Math.min(100, ((performance.now() - start) / ms) * 100);
        if (fill) fill.style.width = pct + "%";
        if (pct >= 100) {
          stop();
          const fn = window[btn.dataset.holdAction];
          if (typeof fn === "function") fn(btn.dataset.arg1, btn.dataset.arg2);
        }
      }, 25);
    };
    btn.addEventListener("pointerdown", startHold);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    btn.addEventListener("selectstart", (e) => e.preventDefault());
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
      btn.addEventListener(ev, stop),
    );
  });
}

function syncSegmentedThumb(seg) {
  const active = seg.querySelector(".seg-btn.active"),
    thumb = seg.querySelector(".seg-thumb");
  if (!active || !thumb) return;
  thumb.style.width = active.offsetWidth + "px";
  thumb.style.transform = `translateX(${active.offsetLeft - 3}px)`;
}

function renderSkeleton(view) {
  view.innerHTML = `
    <div class="grid-3">
      <div class="card"><div class="skel" style="height:84px;"></div></div>
      <div class="card"><div class="skel" style="height:84px;"></div></div>
      <div class="card"><div class="skel" style="height:84px;"></div></div>
    </div>
    <div class="card"><div class="skel" style="height:240px;"></div></div>
  `;
}

function renderTopbar() {
  logoImg.src = resolveLogoSrc(state.logoUrl);
  document.getElementById("roleSelect").value = state.session.role;
  const cliEl = document.getElementById("clientSelect"),
    barbEl = document.getElementById("barberSelect");
  cliEl.innerHTML = state.clients
    .map(
      (c) =>
        `<option value="${c.id}">${c.name} (${c.whatsapp || "sem WhatsApp"})</option>`,
    )
    .join("");
  cliEl.value = state.session.clientId;
  barbEl.innerHTML = state.barbers
    .map((b) => `<option value="${b.id}">${b.name} (${b.email})</option>`)
    .join("");
  barbEl.value = state.session.barberId;
  cliEl.classList.toggle("hidden", state.session.role !== "cliente");
  barbEl.classList.toggle("hidden", state.session.role !== "barbeiro");
  const cli = getClient(state.session.clientId);
  document
    .getElementById("clientOnboarding")
    .classList.toggle(
      "hidden",
      !(state.session.role === "cliente" && cli && !cli.whatsapp),
    );
}

function renderTabs() {
  const nav = document.getElementById("tabsNav"),
    role = state.session.role;
  let tabs = [];
  if (role === "cliente") {
    const cCount = state.logs.filter(
      (l) => l.clientId === state.session.clientId,
    ).length;
    tabs = [
      ["agendar", "Agendar"],
      ["meus", "Meus horários"],
      ["perfil", "Meu cadastro"],
      ["logs", `Avisos (${cCount})`],
    ];
  } else if (role === "barbeiro") {
    const bCount = state.logs.filter(
      (l) =>
        l.barberIds.includes(state.session.barberId) || l.actor === "admin",
    ).length;
    tabs = [
      ["agenda", "Agenda"],
      ["encaixe", "Encaixe"],
      ["faturamento", "Faturamento"],
      ["horarios", "Horários e pausas"],
      ["logs", `Registros (${bCount})`],
    ];
  } else {
    tabs = [
      ["agenda_admin", "Agenda"],
      ["faturamento_admin", "Faturamento"],
      ["servicos", "Serviços e reajustes"],
      ["equipe", "Equipe e horários"],
      ["agendar_admin", "Marcar atendimento"],
      ["registos", `Registros (${state.logs.length})`],
    ];
  }
  const key = role + "Tab",
    active = state.session[key] || tabs[0][0];
  nav.innerHTML = tabs
    .map(
      ([k, l]) =>
        `<button class="tab-btn ${k === active ? "active" : ""}" data-tab="${k}">${l}</button>`,
    )
    .join("");
  nav.querySelectorAll("button").forEach(
    (b) =>
      (b.onclick = () => {
        state.session[key] = b.dataset.tab;
        saveState(false);
      }),
  );
}

// ==================== FINANCEIRO ====================
function applyFinancePreset(preset) {
  const today = todayISO();
  state.filters.finPreset = preset;
  if (preset === "dia") {
    state.filters.finStart = today;
    state.filters.finEnd = today;
  } else if (preset === "semana") {
    state.filters.finStart = shiftISO(today, -6);
    state.filters.finEnd = today;
  } else if (preset === "mes") {
    state.filters.finStart = today.slice(0, 8) + "01";
    state.filters.finEnd = today;
  } else if (preset === "ano") {
    state.filters.finStart = today.slice(0, 5) + "01-01";
    state.filters.finEnd = today;
  }
}

function buildFinanceRows(fixedBarberId = null) {
  const f = state.filters,
    rows = [];
  for (const a of state.appointments) {
    if (f.finStart && a.date < f.finStart) continue;
    if (f.finEnd && a.date > f.finEnd) continue;
    if (f.finClientId && a.clientId !== f.finClientId) continue;
    for (const it of a.items) {
      if (fixedBarberId && it.barberId !== fixedBarberId) continue;
      if (!fixedBarberId && f.finBarber && it.barberId !== f.finBarber)
        continue;
      if (f.finService && it.serviceId !== f.finService) continue;
      const srv = getService(it.serviceId),
        barb = getBarber(it.barberId);
      const price = Number(
        it.price != null
          ? it.price
          : computeServicePrice(it.serviceId, a.date).final,
      );
      rows.push({
        date: a.date,
        start: it.start || a.start,
        end: it.end || a.end,
        barberName: barb ? barb.name : "—",
        clientName: a.clientName || "Avulso",
        personName: it.personName || a.clientName || "—",
        serviceName: srv ? srv.name : "Serviço",
        status: a.status,
        price,
      });
    }
  }
  return rows.sort((x, y) =>
    `${y.date}T${y.start}`.localeCompare(`${x.date}T${x.start}`),
  );
}

function renderFinanceSection(container, fixedBarberId = null) {
  const f = state.filters,
    rows = buildFinanceRows(fixedBarberId);
  const doneRows = rows.filter((r) => r.status === "concluido"),
    projRows = rows.filter((r) => r.status === "agendado");
  const doneSum = doneRows.reduce((s, r) => s + r.price, 0),
    projSum = projRows.reduce((s, r) => s + r.price, 0);
  const avgTicket = doneRows.length ? doneSum / doneRows.length : 0;
  const presets = [
    ["dia", "Dia"],
    ["semana", "Semana"],
    ["mes", "Mês"],
    ["ano", "Ano"],
    ["custom", "Tudo"],
  ];
  container.innerHTML = `
    <div class="card">
      <h2>
        <span>${fixedBarberId ? `Faturamento — ${getBarber(fixedBarberId)?.name || ""}` : "Faturamento geral da barbearia"}</span>
        <div class="seg-control" id="finSeg">
          <div class="seg-thumb"></div>
          ${presets.map(([k, l]) => `<button class="seg-btn ${f.finPreset === k ? "active" : ""}" data-preset="${k}">${l}</button>`).join("")}
        </div>
      </h2>
      <div class="grid-3">
        <div class="field"><label>Data inicial</label><input type="date" id="finStart" value="${f.finStart}" /></div>
        <div class="field"><label>Data final</label><input type="date" id="finEnd" value="${f.finEnd}" /></div>
        ${!fixedBarberId ? `<div class="field"><label>Barbeiro</label><select id="finBarber"><option value="">Todos</option>${state.barbers.map((b) => `<option value="${b.id}" ${f.finBarber === b.id ? "selected" : ""}>${b.name}</option>`).join("")}</select></div>` : ""}
        <div class="field"><label>Serviço</label><select id="finService"><option value="">Todos</option>${state.services.map((s) => `<option value="${s.id}" ${f.finService === s.id ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>
        <div class="field" style="${fixedBarberId ? "grid-column: span 2;" : ""}"><label>Cliente</label><select id="finClientId"><option value="">Todos</option>${state.clients.map((c) => `<option value="${c.id}" ${f.finClientId === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select></div>
      </div>
      <div class="grid-3" style="margin-top:6px;">
        <div class="kpi"><div class="label">Faturado (concluído)</div><div class="value tabular">${fmtBRL(doneSum)}</div><div class="muted tabular">${doneRows.length} serviço(s)</div></div>
        <div class="kpi"><div class="label">Projeção (agendado)</div><div class="value tabular">${fmtBRL(projSum)}</div><div class="muted tabular">${projRows.length} serviço(s)</div></div>
        <div class="kpi"><div class="label">Média por serviço concluído</div><div class="value tabular">${fmtBRL(avgTicket)}</div></div>
      </div>
      <div class="table-wrap">
        ${rows.length ? `<table><thead><tr><th>Data / Horário</th><th>Barbeiro</th><th>Cliente / Pessoa</th><th>Serviço</th><th>Status</th><th class="num">Valor</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="tabular"><strong>${r.date}</strong><div class="muted">${r.start}–${r.end}</div></td><td>${r.barberName}</td><td>${r.clientName}${r.personName !== r.clientName ? `<div class="muted">Para: ${r.personName}</div>` : ""}</td><td>${r.serviceName}</td><td><span class="badge ${r.status === "concluido" ? "ok" : r.status === "frustrado" || r.status === "cancelado" ? "danger" : "gold"}">${r.status}</span></td><td class="num tabular"><strong>${fmtBRL(r.price)}</strong></td></tr>`).join("")}</tbody></table>` : `<p class="muted" style="margin-top:12px;">Nenhum atendimento encontrado.</p>`}
      </div>
    </div>
  `;
  const seg = container.querySelector("#finSeg");
  requestAnimationFrame(() => syncSegmentedThumb(seg));
  seg.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.onclick = () => {
      applyFinancePreset(btn.dataset.preset);
      saveState(false);
    };
  });
  ["finStart", "finEnd", "finService", "finClientId", "finBarber"].forEach(
    (id) => {
      const el = container.querySelector("#" + id);
      if (el)
        el.onchange = (e) => {
          if (id === "finStart" || id === "finEnd")
            state.filters.finPreset = "custom";
          state.filters[id] = e.target.value;
          saveState(false);
        };
    },
  );
}

// ==================== LOGS ====================
function renderLogsFilterHTML(showActor) {
  const f = state.filters;
  return `
    <div class="row" style="margin-bottom:10px;">
      <select id="logTypeFilter">
        <option value="todos" ${f.logType === "todos" ? "selected" : ""}>Todos os tipos</option>
        <option value="agendamento" ${f.logType === "agendamento" ? "selected" : ""}>Agendamentos</option>
        <option value="alerta_2h" ${f.logType === "alerta_2h" ? "selected" : ""}>Alertas &lt; 2h</option>
        <option value="lembrete" ${f.logType === "lembrete" ? "selected" : ""}>Lembretes</option>
        <option value="cancelamento" ${f.logType === "cancelamento" ? "selected" : ""}>Cancelamentos</option>
        <option value="frustrado" ${f.logType === "frustrado" ? "selected" : ""}>Frustrados</option>
        <option value="transferencia" ${f.logType === "transferencia" ? "selected" : ""}>Transferências</option>
        <option value="vinculo" ${f.logType === "vinculo" ? "selected" : ""}>Vínculos</option>
        <option value="horario" ${f.logType === "horario" ? "selected" : ""}>Horários</option>
        <option value="preco" ${f.logType === "preco" ? "selected" : ""}>Preços / Reajustes</option>
        <option value="cadastro" ${f.logType === "cadastro" ? "selected" : ""}>Cadastros</option>
        <option value="servico" ${f.logType === "servico" ? "selected" : ""}>Serviços</option>
        <option value="equipe" ${f.logType === "equipe" ? "selected" : ""}>Equipe</option>
      </select>
      ${showActor ? `<button class="ghost" id="btnToggleMoreLogs">${f.showMoreLogs ? "Ocultar filtros" : "Mais filtros"}</button>` : ""}
    </div>
    ${
      showActor && f.showMoreLogs
        ? `
      <div class="row" style="margin-bottom:10px;">
        <select id="logActorFilter">
          <option value="todos" ${f.logActor === "todos" ? "selected" : ""}>Todos os perfis</option>
          <option value="cliente" ${f.logActor === "cliente" ? "selected" : ""}>Cliente</option>
          <option value="barbeiro" ${f.logActor === "barbeiro" ? "selected" : ""}>Barbeiro</option>
          <option value="admin" ${f.logActor === "admin" ? "selected" : ""}>Admin</option>
        </select>
        <button class="ghost" id="resetLogFilters">Limpar filtros</button>
      </div>
    `
        : ""
    }
  `;
}
function filterLogs(logs) {
  const f = state.filters;
  return logs.filter(
    (l) =>
      l.type !== "sistema" &&
      (f.logType === "todos" || l.type === f.logType) &&
      (f.logActor === "todos" || l.actor === f.logActor),
  );
}
function bindLogFilters(container) {
  container.querySelector("#logTypeFilter").onchange = (e) => {
    state.filters.logType = e.target.value;
    saveState(false);
  };
  container
    .querySelector("#btnToggleMoreLogs")
    ?.addEventListener("click", () => {
      state.filters.showMoreLogs = !state.filters.showMoreLogs;
      saveState(false);
    });
  container
    .querySelector("#logActorFilter")
    ?.addEventListener("change", (e) => {
      state.filters.logActor = e.target.value;
      saveState(false);
    });
  container.querySelector("#resetLogFilters")?.addEventListener("click", () => {
    state.filters.logType = "todos";
    state.filters.logActor = "todos";
    saveState(false);
  });
}
function renderLogsHTML(logs) {
  if (!logs.length)
    return `<p class="muted">Sem registros para o filtro selecionado.</p>`;
  return `<div class="logs-grid">${logs.map((l) => `<div class="item-box"><div class="row" style="justify-content:space-between;"><span class="badge ${l.type === "alerta_2h" ? "warn" : l.type === "cancelamento" || l.type === "frustrado" ? "danger" : "gold"}">${l.type} • ${l.actor}</span><span class="muted tabular">${new Date(l.at).toLocaleString("pt-BR")}</span></div><p style="margin-top:6px;">${l.message}</p></div>`).join("")}</div>`;
}

// ==================== CLIENTE ====================
function renderClientView(container) {
  const tab = state.session.clienteTab || "agendar";
  const client = getClient(state.session.clientId) || state.clients[0];

  if (tab === "agendar") {
    const activeFuture = state.appointments.find(
      (a) => a.clientId === client.id && a.status === "agendado",
    );
    draft.items.forEach((it, idx) => {
      const free = getFree15MinStarts(
        it.barberId,
        draft.date,
        it.serviceId,
        draft.items,
        idx,
      );
      if (!free.includes(it.start)) it.start = free[0] || "";
    });
    const err = validateDraftItems(draft.items);
    const placedItems = draft.items.map((it) => {
      const srv = getService(it.serviceId);
      const dur = srv
        ? Number(srv.step1) + Number(srv.pause) + Number(srv.step2)
        : 0;
      const end = it.start ? fromMin(toMin(it.start) + dur) : "";
      const pricing = computeServicePrice(it.serviceId, draft.date);
      return {
        ...it,
        basePrice: pricing.base,
        price: pricing.final,
        appliedRules: pricing.applied,
        end,
      };
    });
    const totalPrice = placedItems.reduce((acc, p) => acc + p.price, 0);
    const minStart =
      placedItems
        .map((p) => p.start)
        .filter(Boolean)
        .sort()[0] || "--:--";
    const maxEnd =
      placedItems
        .map((p) => p.end)
        .filter(Boolean)
        .sort()
        .slice(-1)[0] || "--:--";
    const activeDateRules = (state.pricing?.dateRules || []).filter(
      (r) =>
        r.active &&
        (!r.startDate || draft.date >= r.startDate) &&
        (!r.endDate || draft.date <= r.endDate),
    );
    const minDate = todayISO();

    container.innerHTML = `
      ${activeFuture ? `<div class="card" style="border-color:var(--accent);"><h2>Já existe um horário futuro ativo</h2><p class="muted">Cada conta mantém 1 agendamento futuro ativo. Cancelamento até ${state.rules.cancelMinHours}h antes.</p></div>` : ""}
      <div class="booking-grid">
        <div class="card">
          <h2>
            <span>1. Pessoas, serviços e horários</span>
            <div class="row">
              <button type="button" class="ghost" id="btnPrevDraftDate" ${draft.date <= minDate ? "disabled" : ""}>Dia anterior</button>
              <input type="date" id="draftDate" value="${draft.date}" min="${minDate}" />
              <button type="button" class="ghost" id="btnNextDraftDate">Próximo dia</button>
            </div>
          </h2>
          ${
            state.pricing?.globalAdjustment?.active || activeDateRules.length
              ? `
            <div class="row" style="margin-bottom:10px;">
              ${state.pricing?.globalAdjustment?.active ? `<span class="badge gold tip" data-tip="Somado ao preço base do serviço">Reajuste geral ativo</span>` : ""}
              ${activeDateRules.map((r) => `<span class="badge warn tip" data-tip="Válido de ${r.startDate} a ${r.endDate}">${r.name}: ${r.mode === "percent" ? `${r.value}%` : fmtBRL(r.value)}</span>`).join("")}
            </div>
          `
              : ""
          }
          <div class="row" style="margin-bottom:10px;">
            <button id="btnAddServiceItem">+ Adicionar serviço</button>
            <button id="btnAddDependentItem">+ Adicionar dependente</button>
          </div>
          ${draft.items
            .map((it, idx) => {
              const free = getFree15MinStarts(
                it.barberId,
                draft.date,
                it.serviceId,
                draft.items,
                idx,
              );
              const srv = getService(it.serviceId),
                pricing = computeServicePrice(it.serviceId, draft.date);
              const dur = srv
                ? Number(srv.step1) + Number(srv.pause) + Number(srv.step2)
                : 0;
              const end = it.start ? fromMin(toMin(it.start) + dur) : "--:--";
              const personOptions = [
                `<option value="owner|${client.name}" ${it.personKey === "owner" ? "selected" : ""}>${client.name} (Titular)</option>`,
                ...(client.dependents || []).map(
                  (d) =>
                    `<option value="${d.id}|${d.name}" ${it.personKey === d.id ? "selected" : ""}>${d.name}</option>`,
                ),
              ].join("");
              return `
              <div class="item-box">
                <div class="row" style="justify-content:space-between; margin-bottom:6px;">
                  <select class="draft-person" data-idx="${idx}">${personOptions}</select>
                  ${draft.items.length > 1 ? `<button class="danger draft-remove" data-idx="${idx}">Remover</button>` : ""}
                </div>
                <div class="row" style="margin-bottom:8px;">
                  <select class="draft-service" data-idx="${idx}" style="flex:1; min-width:190px;">
                    ${state.services.map((s) => `<option value="${s.id}" ${it.serviceId === s.id ? "selected" : ""}>${s.name} — ${fmtBRL(computeServicePrice(s.id, draft.date).final)}</option>`).join("")}
                  </select>
                  <select class="draft-barber" data-idx="${idx}">
                    ${state.barbers
                      .filter((b) => b.active)
                      .map(
                        (b) =>
                          `<option value="${b.id}" ${it.barberId === b.id ? "selected" : ""}>${b.name}</option>`,
                      )
                      .join("")}
                  </select>
                </div>
                <div class="muted tabular" style="margin-bottom:6px;">Fim: <strong>${end}</strong> • Valor: <strong>${fmtBRL(pricing.final)}</strong></div>
                <div class="slots">${free.length ? free.map((t) => `<button class="slot tabular ${it.start === t ? "selected" : ""}" data-idx="${idx}" data-time="${t}">${t}</button>`).join("") : `<span class="muted">Sem horários futuros livres.</span>`}</div>
              </div>
            `;
            })
            .join("")}
          ${err ? `<p style="color:#fca5a5; font-size:0.86rem;">${err}</p>` : ""}
        </div>
        <div class="card sticky-col">
          <h2>2. Resumo</h2>
          <div class="kpi" style="margin-bottom:12px;">
            <div class="label">Total previsto</div>
            <div class="value tabular">${fmtBRL(totalPrice)}</div>
            <div class="muted tabular" style="margin-top:4px;">${minStart} até ${maxEnd} em ${draft.date}</div>
          </div>
          <button class="primary" style="width:100%;" id="btnConfirmBooking" ${activeFuture || err || !client.whatsapp || placedItems.some((p) => !p.start) ? "disabled" : ""}>Confirmar agendamento</button>
        </div>
      </div>
    `;

    const dateInput = container.querySelector("#draftDate");
    dateInput.onchange = (e) => {
      const chosen = e.target.value || minDate;
      draft.date = chosen < minDate ? minDate : chosen;
      render();
    };
    container.querySelector("#btnPrevDraftDate").onclick = () => {
      const prev = shiftISO(draft.date || minDate, -1);
      draft.date = prev < minDate ? minDate : prev;
      render();
    };
    container.querySelector("#btnNextDraftDate").onclick = () => {
      draft.date = shiftISO(draft.date || minDate, 1);
      render();
    };

    container.querySelector("#btnAddServiceItem").onclick = () => {
      draft.items.push({
        personKey: "owner",
        personName: client.name,
        serviceId: state.services[0]?.id || "",
        barberId: state.barbers[0]?.id || "",
        start: "",
      });
      render();
    };
    container.querySelector("#btnAddDependentItem").onclick = () => {
      const dep = (client.dependents || [])[0];
      if (!dep) {
        state.session.clienteTab = "perfil";
        saveState(false);
        return toast("Cadastre um dependente em Meu cadastro.");
      }
      draft.items.push({
        personKey: dep.id,
        personName: dep.name,
        serviceId: state.services[0]?.id || "",
        barberId: state.barbers[0]?.id || "",
        start: "",
      });
      render();
    };
    container.querySelectorAll(".draft-remove").forEach(
      (b) =>
        (b.onclick = () => {
          draft.items.splice(Number(b.dataset.idx), 1);
          render();
        }),
    );
    container.querySelectorAll(".draft-person").forEach(
      (s) =>
        (s.onchange = () => {
          const [k, n] = s.value.split("|");
          draft.items[Number(s.dataset.idx)].personKey = k;
          draft.items[Number(s.dataset.idx)].personName = n;
          render();
        }),
    );
    container.querySelectorAll(".draft-service").forEach(
      (s) =>
        (s.onchange = () => {
          draft.items[Number(s.dataset.idx)].serviceId = s.value;
          render();
        }),
    );
    container.querySelectorAll(".draft-barber").forEach(
      (s) =>
        (s.onchange = () => {
          draft.items[Number(s.dataset.idx)].barberId = s.value;
          render();
        }),
    );
    container.querySelectorAll(".slot").forEach(
      (b) =>
        (b.onclick = () => {
          draft.items[Number(b.dataset.idx)].start = b.dataset.time;
          render();
        }),
    );
    container
      .querySelector("#btnConfirmBooking")
      ?.addEventListener("click", () => {
        const validationErr = validateDraftItems(draft.items);
        if (validationErr) return toast(validationErr);
        mutateOptimistic(
          () => {
            const appt = {
              id: "appt-" + Date.now(),
              clientId: client.id,
              clientName: client.name,
              whatsapp: client.whatsapp || "",
              date: draft.date,
              start: minStart,
              end: maxEnd,
              status: "agendado",
              total: totalPrice,
              createdBy: "cliente",
              items: placedItems,
            };
            state.appointments.push(appt);
            const hDiff = hoursUntilAppointment(appt.date, appt.start),
              barberIds = [...new Set(placedItems.map((i) => i.barberId))];
            addLog({
              type:
                hDiff < state.rules.urgentAlertHours
                  ? "alerta_2h"
                  : "agendamento",
              actor: "cliente",
              message: `${client.name} marcou ${appt.date} (${placedItems.map((i) => `${i.personName}: ${getService(i.serviceId)?.name} ${fmtBRL(i.price)} ${i.start}–${i.end} com ${getBarber(i.barberId)?.name}`).join(" | ")}) — Total ${fmtBRL(totalPrice)}.`,
              barberIds,
              clientId: client.id,
              appointmentId: appt.id,
            });
            state.session.clienteTab = "meus";
          },
          { toastOk: "Agendamento confirmado." },
        );
      });
  }

  if (tab === "meus") {
    const mine = state.appointments.filter((a) => a.clientId === client.id);
    const renderList = (list, emptyText, allowCancel) =>
      list.length
        ? list
            .map((a) => {
              const canCancel =
                allowCancel &&
                hoursUntilAppointment(a.date, a.start) >=
                  state.rules.cancelMinHours;
              return `<div class="item-box"><div class="row" style="justify-content:space-between;"><strong class="tabular">${a.date} • ${a.start}–${a.end} • ${fmtBRL(a.total)}</strong><span class="badge ${a.status === "concluido" ? "ok" : a.status === "frustrado" ? "danger" : "gold"}">${a.status}</span></div><div class="muted" style="margin:6px 0;">${a.items.map((it) => `${it.personName}: ${getService(it.serviceId)?.name} (${fmtBRL(it.price)}) com ${getBarber(it.barberId)?.name}`).join(" | ")}</div>${a.reason ? `<p style="font-size:0.84rem; color:#fca5a5;">Motivo: ${a.reason}</p>` : ""}${allowCancel ? `<div class="row" style="margin-top:8px;"><button class="danger hold-btn" data-hold-ms="700" data-hold-action="clientCancelAppt" data-arg1="${a.id}" ${canCancel ? "" : "disabled"}><div class="hold-fill"></div><span>${canCancel ? "Segure para cancelar" : `Até ${state.rules.cancelMinHours}h antes`}</span></button></div>` : ""}</div>`;
            })
            .join("")
        : `<p class="muted">${emptyText}</p>`;
    container.innerHTML = `<div class="grid-3"><div class="card"><h2>Futuros</h2>${renderList(
      mine.filter((a) => a.status === "agendado"),
      "Sem agendamentos futuros.",
      true,
    )}</div><div class="card"><h2>Concluídos</h2>${renderList(
      mine.filter((a) => a.status === "concluido"),
      "Sem atendimentos concluídos.",
      false,
    )}</div><div class="card"><h2>Cancelados / Frustrados</h2>${renderList(
      mine.filter((a) => a.status === "frustrado" || a.status === "cancelado"),
      "Sem registros.",
      false,
    )}</div></div>`;
    bindHoldButtons(container);
  }

  if (tab === "perfil") {
    client.dependents = client.dependents || [];
    container.innerHTML = `<div class="grid-2"><div class="card"><h2>Meu cadastro</h2><div class="field"><label>Nome</label><input id="pfName" value="${client.name}" /></div><div class="field"><label>E-mail Google</label><input id="pfEmail" value="${client.email || ""}" /></div><div class="field"><label>WhatsApp</label><input id="pfWhats" value="${client.whatsapp || ""}" /></div><button class="primary" id="savePfBtn">Salvar cadastro</button></div><div class="card"><h2>Dependentes</h2><div class="row" style="margin-bottom:10px;"><input id="newDepInput" placeholder="Nome do dependente" style="flex:1;" /><button class="primary" id="addDepBtn">+ Adicionar</button></div>${client.dependents.length ? client.dependents.map((d) => `<div class="item-box row" style="justify-content:space-between;"><input class="dep-name-input" data-dep-id="${d.id}" value="${d.name}" style="flex:1; min-width:160px;" /><button class="ok" onclick="saveDependentName('${d.id}')">Salvar</button><button class="danger hold-btn" data-hold-ms="650" data-hold-action="removeDependent" data-arg1="${d.id}"><div class="hold-fill"></div><span>Segure p/ remover</span></button></div>`).join("") : `<p class="muted">Nenhum dependente.</p>`}</div></div>`;
    bindHoldButtons(container);
    container.querySelector("#savePfBtn").onclick = () =>
      mutateOptimistic(
        () => {
          const oldName = client.name;
          client.name =
            container.querySelector("#pfName").value.trim() || client.name;
          client.email =
            container.querySelector("#pfEmail").value.trim() || client.email;
          client.whatsapp = container.querySelector("#pfWhats").value.trim();
          if (draft.items[0]?.personKey === "owner")
            draft.items[0].personName = client.name;
          addLog({
            type: "cadastro",
            actor: "cliente",
            message: `Cadastro atualizado: ${oldName} -> ${client.name}.`,
            clientId: client.id,
          });
        },
        { toastOk: "Cadastro salvo." },
      );
    container.querySelector("#addDepBtn").onclick = () => {
      const name = container.querySelector("#newDepInput").value.trim();
      if (!name) return;
      mutateOptimistic(
        () => {
          client.dependents.push({ id: "dep-" + Date.now(), name });
          addLog({
            type: "cadastro",
            actor: "cliente",
            message: `${client.name} adicionou dependente: ${name}.`,
            clientId: client.id,
          });
        },
        { toastOk: "Dependente adicionado." },
      );
    };
  }

  if (tab === "logs") {
    const logs = state.logs.filter(
      (l) => l.clientId === client.id && l.type !== "sistema",
    );
    container.innerHTML = `<div class="card"><h2>Avisos e histórico</h2>${renderLogsFilterHTML(false)}${renderLogsHTML(filterLogs(logs))}</div>`;
    bindLogFilters(container);
  }
}

window.saveDependentName = function (depId) {
  const client = getClient(state.session.clientId),
    input = document.querySelector(`.dep-name-input[data-dep-id="${depId}"]`);
  const dep = client?.dependents?.find((d) => d.id === depId);
  if (!dep || !input) return;
  mutateOptimistic(
    () => {
      const old = dep.name;
      dep.name = input.value.trim() || dep.name;
      draft.items.forEach((it) => {
        if (it.personKey === depId) it.personName = dep.name;
      });
      addLog({
        type: "cadastro",
        actor: "cliente",
        message: `Dependente atualizado: ${old} -> ${dep.name}.`,
        clientId: client.id,
      });
    },
    { toastOk: "Dependente atualizado." },
  );
};
window.removeDependent = function (depId) {
  const client = getClient(state.session.clientId);
  if (!client) return;
  mutateOptimistic(
    () => {
      const dep = client.dependents.find((d) => d.id === depId);
      client.dependents = client.dependents.filter((d) => d.id !== depId);
      draft.items = draft.items.filter((it) => it.personKey !== depId);
      if (!draft.items.length)
        draft.items.push({
          personKey: "owner",
          personName: client.name,
          serviceId: state.services[0]?.id || "",
          barberId: state.barbers[0]?.id || "",
          start: "",
        });
      addLog({
        type: "cadastro",
        actor: "cliente",
        message: `${client.name} removeu dependente: ${dep?.name || depId}.`,
        clientId: client.id,
      });
    },
    { toastOk: "Dependente removido." },
  );
};
window.clientCancelAppt = function (apptId) {
  mutateOptimistic(
    () => {
      const appt = state.appointments.find((a) => a.id === apptId);
      if (!appt) return;
      appt.status = "cancelado";
      addLog({
        type: "cancelamento",
        actor: "cliente",
        message: `${appt.clientName} cancelou ${appt.date} ${appt.start}.`,
        barberIds: [...new Set(appt.items.map((i) => i.barberId))],
        clientId: appt.clientId,
        appointmentId: appt.id,
      });
    },
    { toastOk: "Horário cancelado." },
  );
};

// ==================== BARBEIRO ====================
function renderBarberView(container) {
  const tab = state.session.barbeiroTab || "agenda",
    barber = getBarber(state.session.barberId) || state.barbers[0],
    day = draft.date || todayISO();
  if (tab === "agenda") {
    const dayAppts = state.appointments.filter(
      (a) => a.date === day && a.items.some((i) => i.barberId === barber.id),
    );
    const cfg = getBarberDayConfig(barber, day);
    container.innerHTML = `<div class="card"><h2><span>Agenda de ${barber.name}</span><div class="row"><button onclick="shiftDraftDate(-1)">Dia anterior</button><input type="date" id="barberDate" value="${day}" /><button onclick="shiftDraftDate(1)">Dia seguinte</button><button class="primary" onclick="openManualBookingModal('${barber.id}', '${day}')">+ Marcar cliente</button></div></h2><p class="muted" style="margin-bottom:10px;">Estado: ${cfg.closed ? `<span class="badge danger">Fechado</span>` : `<span class="badge ok tabular">Aberto ${cfg.openHour}–${cfg.closeHour}</span>`}</p><div class="grid-3">${dayAppts.length ? dayAppts.map((a) => renderBarberApptCard(a, barber.id, false)).join("") : `<p class="muted">Sem marcações.</p>`}</div></div>`;
    container.querySelector("#barberDate").onchange = (e) => {
      draft.date = e.target.value;
      render();
    };
  }
  if (tab === "encaixe") {
    container.innerHTML = `<div class="card"><h2>Encaixe rápido</h2><div class="grid-3"><div class="field"><label>Data</label><input type="date" id="encDate" value="${day}" min="${todayISO()}" /></div><div class="field"><label>Início</label><input type="time" id="encStart" value="10:00" step="900" /></div><div class="field"><label>Serviço</label><select id="encService">${state.services.map((s) => `<option value="${s.id}">${s.name}</option>`).join("")}</select></div></div><div class="field"><label>Nome avulso</label><input id="encName" placeholder="Cliente avulso" /></div><button class="primary" id="btnSaveEncaixe">Bloquear horário e registrar</button></div>`;
    container.querySelector("#btnSaveEncaixe").onclick = () => {
      const d = container.querySelector("#encDate").value,
        st = container.querySelector("#encStart").value;
      if (isPastSlotForDate(d, st)) return toast("Horário já passou.");
      const srv = getService(container.querySelector("#encService").value),
        name =
          container.querySelector("#encName").value.trim() || "Cliente avulso";
      const price = computeServicePrice(srv.id, d).final;
      const end = fromMin(
        toMin(st) +
          Number(srv.step1) +
          (Number(srv.step2) > 0 ? Number(srv.pause) + Number(srv.step2) : 0),
      );
      mutateOptimistic(
        () => {
          const appt = {
            id: "appt-" + Date.now(),
            clientId: null,
            clientName: name,
            whatsapp: "",
            date: d,
            start: st,
            end,
            status: "agendado",
            total: price,
            createdBy: `barbeiro:${barber.name}`,
            items: [
              {
                personKey: "avulso",
                personName: name,
                serviceId: srv.id,
                barberId: barber.id,
                start: st,
                end,
                price,
              },
            ],
          };
          state.appointments.push(appt);
          addLog({
            type: "agendamento",
            actor: "barbeiro",
            message: `${barber.name} fez encaixe para ${name} em ${d} ${st}–${end} (${fmtBRL(price)}).`,
            barberIds: [barber.id],
            appointmentId: appt.id,
          });
        },
        { toastOk: "Encaixe registrado." },
      );
    };
  }
  if (tab === "faturamento") renderFinanceSection(container, barber.id);
  if (tab === "horarios") renderScheduleEditor(container, barber, false);
  if (tab === "logs") {
    const logs = state.logs.filter(
      (l) =>
        l.type !== "sistema" &&
        (l.barberIds.includes(barber.id) || l.actor === "admin"),
    );
    container.innerHTML = `<div class="card"><h2>Registros</h2>${renderLogsFilterHTML(true)}${renderLogsHTML(filterLogs(logs))}</div>`;
    bindLogFilters(container);
  }
}

function renderBarberApptCard(a, barberId, isAdmin) {
  const client = a.clientId ? getClient(a.clientId) : null;
  return `<div class="item-box"><div class="row" style="justify-content:space-between;"><strong class="tabular">${a.date} • ${a.start}–${a.end} • ${a.clientName}</strong><span class="badge ${a.status === "concluido" ? "ok" : a.status === "frustrado" ? "danger" : "gold"}">${a.status}</span></div><div class="muted tabular" style="margin:6px 0;">${fmtBRL(a.total)} • ${a.items.map((it, idx) => `${it.personName}: ${getService(it.serviceId)?.name} <button class="ghost" style="padding:2px 7px; min-height:28px; font-size:0.75rem;" onclick="openTransferItemModal('${a.id}', ${idx}, ${isAdmin})">Transferir</button>`).join(" | ")}</div><div class="row" style="margin-top:8px;">${a.status === "agendado" ? `<button class="ok" onclick="markApptDone('${a.id}', ${isAdmin})">Concluir</button><button class="danger" onclick="openFrustrateModal('${a.id}', ${isAdmin})">Frustrar</button>` : ""}${!a.clientId ? `<button onclick="openLinkClientModal('${a.id}', ${isAdmin})">Vincular</button>` : ""}${client?.whatsapp ? `<a class="badge gold" target="_blank" href="${whatsappLink(client.whatsapp, `Olá ${client.name}, lembrete da VilaHair para ${a.date} às ${a.start}.`)}" onclick="logManualReminder('${a.id}')">WhatsApp</a>` : ""}</div></div>`;
}

window.logManualReminder = function (apptId) {
  const a = state.appointments.find((x) => x.id === apptId);
  if (a)
    mutateOptimistic(() =>
      addLog({
        type: "lembrete",
        actor: state.session.role,
        message: `Lembrete WhatsApp aberto para ${a.clientName} (${a.date} ${a.start}).`,
        barberIds: a.items.map((i) => i.barberId),
        clientId: a.clientId,
        appointmentId: a.id,
      }),
    );
};
window.shiftDraftDate = function (delta) {
  draft.date = shiftISO(draft.date || todayISO(), delta);
  render();
};
window.markApptDone = function (apptId, isAdmin) {
  mutateOptimistic(
    () => {
      const a = state.appointments.find((x) => x.id === apptId);
      if (!a) return;
      a.status = "concluido";
      addLog({
        type: "concluido",
        actor: isAdmin ? "admin" : "barbeiro",
        message: `${isAdmin ? "Admin" : "Barbeiro"} concluiu ${a.clientName} (${a.date} ${a.start}).`,
        barberIds: a.items.map((i) => i.barberId),
        clientId: a.clientId,
        appointmentId: a.id,
      });
    },
    { toastOk: "Atendimento concluído." },
  );
};
window.openFrustrateModal = function (apptId, isAdmin) {
  openModal(
    `<h2>Frustrar / Cancelar</h2><div class="field"><label>Motivo</label><select id="frustReason"><option value="Não compareceu">Não compareceu</option><option value="Imprevisto operacional">Imprevisto operacional</option><option value="Cancelamento pela barbearia">Cancelamento pela barbearia</option></select></div><div class="row"><button class="danger" id="confirmFrustBtn">Confirmar</button><button class="ghost" onclick="closeModal()">Fechar</button></div>`,
  );
  document.getElementById("confirmFrustBtn").onclick = () => {
    const reason = document.getElementById("frustReason").value;
    mutateOptimistic(
      () => {
        const a = state.appointments.find((x) => x.id === apptId);
        if (!a) return;
        a.status = "frustrado";
        a.reason = reason;
        addLog({
          type: "frustrado",
          actor: isAdmin ? "admin" : "barbeiro",
          message: `${isAdmin ? "Admin" : "Barbeiro"} marcou ${a.clientName} (${a.date} ${a.start}) como frustrado: ${reason}.`,
          barberIds: a.items.map((i) => i.barberId),
          clientId: a.clientId,
          appointmentId: a.id,
        });
      },
      { toastOk: "Registrado como frustrado." },
    );
    closeModal();
  };
};
window.openTransferItemModal = function (apptId, itemIdx, isAdmin) {
  const a = state.appointments.find((x) => x.id === apptId);
  if (!a) return;
  const it = a.items[itemIdx];
  openModal(
    `<h2>Transferir item</h2><div class="field"><label>Novo barbeiro</label><select id="newBarbSel">${state.barbers.map((b) => `<option value="${b.id}" ${b.id === it.barberId ? "selected" : ""}>${b.name}</option>`).join("")}</select></div><div class="row"><button class="primary" id="confirmTransBtn">Transferir</button><button class="ghost" onclick="closeModal()">Cancelar</button></div>`,
  );
  document.getElementById("confirmTransBtn").onclick = () => {
    const oldB = getBarber(it.barberId),
      newB = getBarber(document.getElementById("newBarbSel").value);
    if (newB && newB.id !== oldB.id) {
      mutateOptimistic(
        () => {
          it.barberId = newB.id;
          addLog({
            type: "transferencia",
            actor: isAdmin ? "admin" : "barbeiro",
            message: `Transferência: ${it.personName} de ${oldB.name} para ${newB.name}.`,
            barberIds: [oldB.id, newB.id],
            clientId: a.clientId,
            appointmentId: a.id,
          });
        },
        { toastOk: "Transferência concluída." },
      );
    }
    closeModal();
  };
};
window.openLinkClientModal = function (apptId, isAdmin) {
  openModal(
    `<h2>Vincular a perfil</h2><div class="field"><label>Cliente</label><select id="linkCliSel">${state.clients.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}</select></div><div class="row"><button class="primary" id="confirmLinkBtn">Vincular</button><button class="ghost" onclick="closeModal()">Cancelar</button></div>`,
  );
  document.getElementById("confirmLinkBtn").onclick = () => {
    const cli = getClient(document.getElementById("linkCliSel").value);
    mutateOptimistic(
      () => {
        const a = state.appointments.find((x) => x.id === apptId);
        if (!a || !cli) return;
        a.clientId = cli.id;
        a.clientName = cli.name;
        a.whatsapp = cli.whatsapp || "";
        addLog({
          type: "vinculo",
          actor: isAdmin ? "admin" : "barbeiro",
          message: `Atendimento ${a.date} ${a.start} vinculado a ${cli.name}.`,
          barberIds: a.items.map((i) => i.barberId),
          clientId: cli.id,
          appointmentId: a.id,
        });
      },
      { toastOk: "Perfil vinculado." },
    );
    closeModal();
  };
};
window.openManualBookingModal = function (defaultBarberId, defaultDate) {
  openModal(
    `<h2>Marcar atendimento</h2><div class="field"><label>Cliente</label><select id="manClient">${state.clients.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}</select></div><div class="field"><label>Barbeiro</label><select id="manBarber">${state.barbers.map((b) => `<option value="${b.id}" ${b.id === defaultBarberId ? "selected" : ""}>${b.name}</option>`).join("")}</select></div><div class="field"><label>Serviço</label><select id="manService">${state.services.map((s) => `<option value="${s.id}">${s.name}</option>`).join("")}</select></div><div class="grid-2"><div class="field"><label>Data</label><input type="date" id="manDate" value="${defaultDate || todayISO()}" min="${todayISO()}" /></div><div class="field"><label>Início</label><input type="time" id="manStart" value="11:00" step="900" /></div></div><div class="row"><button class="primary" id="saveManualBtn">Salvar</button><button class="ghost" onclick="closeModal()">Cancelar</button></div>`,
  );
  document.getElementById("saveManualBtn").onclick = () => {
    const cli = getClient(document.getElementById("manClient").value),
      barb = getBarber(document.getElementById("manBarber").value);
    const srv = getService(document.getElementById("manService").value),
      d = document.getElementById("manDate").value,
      st = document.getElementById("manStart").value;
    if (isPastSlotForDate(d, st)) return toast("Horário já passou.");
    const price = computeServicePrice(srv.id, d).final;
    const end = fromMin(
      toMin(st) +
        Number(srv.step1) +
        (Number(srv.step2) > 0 ? Number(srv.pause) + Number(srv.step2) : 0),
    );
    const isAdmin = state.session.role === "admin";
    mutateOptimistic(
      () => {
        const appt = {
          id: "appt-" + Date.now(),
          clientId: cli.id,
          clientName: cli.name,
          whatsapp: cli.whatsapp || "",
          date: d,
          start: st,
          end,
          status: "agendado",
          total: price,
          createdBy: isAdmin ? "admin" : `barbeiro:${barb.name}`,
          items: [
            {
              personKey: "owner",
              personName: cli.name,
              serviceId: srv.id,
              barberId: barb.id,
              start: st,
              end,
              price,
            },
          ],
        };
        state.appointments.push(appt);
        addLog({
          type: "agendamento",
          actor: isAdmin ? "admin" : "barbeiro",
          message: `${isAdmin ? "Admin" : barb.name} marcou ${cli.name} (${srv.name} ${fmtBRL(price)}) em ${d} ${st}–${end} com ${barb.name}.`,
          barberIds: [barb.id],
          clientId: cli.id,
          appointmentId: appt.id,
        });
      },
      { toastOk: "Atendimento marcado." },
    );
    closeModal();
  };
};

function renderScheduleEditor(container, barber, isAdmin) {
  const sch = barber.schedule,
    ovDate = draft.date || todayISO();
  const ov = sch.dayOverrides[ovDate] || {
    closed: false,
    openHour: sch.openHour,
    closeHour: sch.closeHour,
    pauses: [],
  };
  container.innerHTML = `<div class="grid-2"><div class="card"><h2>Horário padrão — ${barber.name}</h2>${elasticToggleHTML("schClosedBtn", !!sch.closed, "Fechar agenda por completo")}<div class="grid-2"><div class="field"><label>Início</label><input type="time" id="schOpen" value="${sch.openHour}" step="900" /></div><div class="field"><label>Fim</label><input type="time" id="schClose" value="${sch.closeHour}" step="900" /></div></div><h3>Pausas</h3>${(sch.pauses || []).map((p, i) => `<div class="row" style="margin-bottom:6px;"><span class="badge tabular">${p.start}–${p.end}</span><button class="danger" onclick="removePause('${barber.id}', null, ${i}, ${isAdmin})">Remover</button></div>`).join("")}<div class="row"><input type="time" id="pStart" value="13:00" step="900" /><input type="time" id="pEnd" value="14:00" step="900" /><button id="addPauseBtn">+ Pausa</button></div><button class="primary" style="margin-top:12px;" id="saveSchBtn">Salvar padrão</button></div><div class="card"><h2>Ajuste pontual por dia</h2><div class="field"><label>Dia</label><input type="date" id="ovDateInput" value="${ovDate}" /></div>${elasticToggleHTML("ovClosedBtn", !!ov.closed, "Fechar este dia")}<div class="grid-2"><div class="field"><label>Início</label><input type="time" id="ovOpen" value="${ov.openHour}" step="900" /></div><div class="field"><label>Fim</label><input type="time" id="ovClose" value="${ov.closeHour}" step="900" /></div></div><h3>Pausas deste dia</h3>${(ov.pauses || []).map((p, i) => `<div class="row" style="margin-bottom:6px;"><span class="badge tabular">${p.start}–${p.end}</span><button class="danger" onclick="removePause('${barber.id}', '${ovDate}', ${i}, ${isAdmin})">Remover</button></div>`).join("")}<div class="row"><input type="time" id="ovPStart" value="15:00" step="900" /><input type="time" id="ovPEnd" value="15:30" step="900" /><button id="addOvPauseBtn">+ Pausa</button></div><button class="primary" style="margin-top:12px;" id="saveOvBtn">Salvar dia</button></div></div>`;
  bindElasticToggles(container);
  container.querySelector("#addPauseBtn").onclick = () =>
    mutateOptimistic(() => {
      const p = {
        start: container.querySelector("#pStart").value,
        end: container.querySelector("#pEnd").value,
      };
      sch.pauses.push(p);
      addLog({
        type: "horario",
        actor: isAdmin ? "admin" : "barbeiro",
        message: `Pausa padrão ${p.start}–${p.end} adicionada para ${barber.name}.`,
        barberIds: [barber.id],
      });
    });
  container.querySelector("#saveSchBtn").onclick = () =>
    mutateOptimistic(
      () => {
        sch.closed =
          container
            .querySelector("#schClosedBtn")
            .getAttribute("aria-pressed") === "true";
        sch.openHour = container.querySelector("#schOpen").value;
        sch.closeHour = container.querySelector("#schClose").value;
        addLog({
          type: "horario",
          actor: isAdmin ? "admin" : "barbeiro",
          message: `Horário padrão de ${barber.name} atualizado.`,
          barberIds: [barber.id],
        });
      },
      { toastOk: "Horário padrão salvo." },
    );
  container.querySelector("#ovDateInput").onchange = (e) => {
    draft.date = e.target.value;
    render();
  };
  container.querySelector("#addOvPauseBtn").onclick = () =>
    mutateOptimistic(() => {
      if (!sch.dayOverrides[ovDate])
        sch.dayOverrides[ovDate] = {
          closed: false,
          openHour: sch.openHour,
          closeHour: sch.closeHour,
          pauses: [],
        };
      const p = {
        start: container.querySelector("#ovPStart").value,
        end: container.querySelector("#ovPEnd").value,
      };
      sch.dayOverrides[ovDate].pauses.push(p);
      addLog({
        type: "horario",
        actor: isAdmin ? "admin" : "barbeiro",
        message: `Pausa em ${ovDate} (${p.start}–${p.end}) adicionada para ${barber.name}.`,
        barberIds: [barber.id],
      });
    });
  container.querySelector("#saveOvBtn").onclick = () =>
    mutateOptimistic(
      () => {
        const prev = sch.dayOverrides[ovDate] || { pauses: [] };
        sch.dayOverrides[ovDate] = {
          closed:
            container
              .querySelector("#ovClosedBtn")
              .getAttribute("aria-pressed") === "true",
          openHour: container.querySelector("#ovOpen").value,
          closeHour: container.querySelector("#ovClose").value,
          pauses: prev.pauses || [],
        };
        addLog({
          type: "horario",
          actor: isAdmin ? "admin" : "barbeiro",
          message: `Dia ${ovDate} atualizado para ${barber.name}.`,
          barberIds: [barber.id],
        });
      },
      { toastOk: "Ajuste do dia salvo." },
    );
}
window.removePause = function (barberId, dateStr, idx, isAdmin) {
  mutateOptimistic(() => {
    const b = getBarber(barberId);
    if (!b) return;
    if (dateStr) b.schedule.dayOverrides[dateStr]?.pauses.splice(idx, 1);
    else b.schedule.pauses.splice(idx, 1);
    addLog({
      type: "horario",
      actor: isAdmin ? "admin" : "barbeiro",
      message: `Pausa removida de ${b.name}${dateStr ? ` em ${dateStr}` : ""}.`,
      barberIds: [b.id],
    });
  });
};

// ==================== ADMIN ====================
function renderAdminView(container) {
  const tab = state.session.adminTab || "agenda_admin",
    day = draft.date || todayISO();
  if (tab === "agenda_admin") {
    container.innerHTML = `<div class="card"><h2><span>Agenda dos barbeiros</span><div class="row"><button onclick="shiftDraftDate(-1)">Dia anterior</button><input type="date" id="admDay" value="${day}" /><button onclick="shiftDraftDate(1)">Dia seguinte</button></div></h2><div class="grid-2 admin-agenda-grid">${state.barbers
      .map((b) => {
        const list = state.appointments.filter(
          (a) => a.date === day && a.items.some((i) => i.barberId === b.id),
        );
        const cfg = getBarberDayConfig(b, day);
        return `<div class="item-box"><div class="row" style="justify-content:space-between; margin-bottom:8px;"><strong>${b.name}</strong><span class="badge tabular ${cfg.closed ? "danger" : "ok"}">${cfg.closed ? "Fechado" : `${cfg.openHour}–${cfg.closeHour}`}</span></div>${list.length ? list.map((a) => renderBarberApptCard(a, b.id, true)).join("") : `<p class="muted">Sem marcações.</p>`}</div>`;
      })
      .join("")}</div></div>`;
    container.querySelector("#admDay").onchange = (e) => {
      draft.date = e.target.value;
      render();
    };
  }
  if (tab === "faturamento_admin") renderFinanceSection(container, null);
  if (tab === "servicos") {
    const g = state.pricing.globalAdjustment,
      dateRules = state.pricing.dateRules || [];
    container.innerHTML = `<div class="grid-2"><div class="card"><h2>Reajuste geral de preços</h2>${elasticToggleHTML("globActiveBtn", !!g.active, "Ativar reajuste geral")}<div class="grid-2"><div class="field"><label>Tipo</label><select id="globMode"><option value="percent" ${g.mode === "percent" ? "selected" : ""}>Percentual (%)</option><option value="fixed" ${g.mode === "fixed" ? "selected" : ""}>Valor fixo (R$)</option></select></div><div class="field"><label>Valor</label><input type="number" step="0.5" id="globValue" value="${g.value}" /></div></div><div class="field"><label>Serviços afetados (vazio = todos)</label><select id="globServices" multiple style="min-height:76px;">${state.services.map((s) => `<option value="${s.id}" ${(g.serviceIds || []).includes(s.id) ? "selected" : ""}>${s.name}</option>`).join("")}</select></div><button class="primary" id="saveGlobAdjBtn">Salvar reajuste geral</button></div><div class="card"><h2>Reajuste por datas específicas</h2><div class="field"><label>Nome</label><input id="drName" placeholder="Ex.: Natal e Ano Novo" /></div><div class="grid-2"><div class="field"><label>Início</label><input type="date" id="drStart" value="${todayISO()}" /></div><div class="field"><label>Fim</label><input type="date" id="drEnd" value="${shiftISO(todayISO(), 7)}" /></div></div><div class="grid-2"><div class="field"><label>Tipo</label><select id="drMode"><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option></select></div><div class="field"><label>Valor</label><input type="number" step="0.5" id="drValue" value="15" /></div></div><div class="field"><label>Serviços afetados</label><select id="drServices" multiple style="min-height:70px;">${state.services.map((s) => `<option value="${s.id}">${s.name}</option>`).join("")}</select></div><button class="primary" id="addDateRuleBtn">+ Adicionar regra</button></div></div><div class="card"><h2>Regras por data</h2>${dateRules.length ? `<div class="grid-3">${dateRules.map((r) => `<div class="item-box"><div class="row" style="justify-content:space-between;"><strong>${r.name}</strong><span class="badge ${r.active ? "gold" : ""}">${r.active ? "Ativa" : "Pausada"}</span></div><div class="muted tabular" style="margin:6px 0;">${r.startDate} até ${r.endDate} • ${r.mode === "percent" ? `${r.value}%` : fmtBRL(r.value)}</div><div class="row"><button onclick="toggleDateRule('${r.id}')">${r.active ? "Pausar" : "Ativar"}</button><button class="danger" onclick="deleteDateRule('${r.id}')">Excluir</button></div></div>`).join("")}</div>` : `<p class="muted">Nenhuma regra.</p>`}</div><div class="grid-2"><div class="card"><h2>Novo serviço</h2><div class="field"><label>Nome</label><input id="srvName" /></div><div class="grid-2"><div class="field"><label>Preço base</label><input type="number" id="srvPrice" value="60" /></div><div class="field"><label>Etapa 1 (min)</label><input type="number" id="srvStep1" value="30" /></div></div><div class="grid-2"><div class="field"><label>Pausa (min)</label><input type="number" id="srvPause" value="0" /></div><div class="field"><label>Etapa 2 (min)</label><input type="number" id="srvStep2" value="0" /></div></div><div class="field"><label>Incompatível com</label><select id="srvIncompat" multiple style="min-height:70px;">${state.services.map((s) => `<option value="${s.id}">${s.name}</option>`).join("")}</select></div><button class="primary" id="btnAddSrv">Adicionar serviço</button></div><div class="card"><h2>Serviços ativos (prévia em ${day})</h2>${state.services
      .map((s) => {
        const pr = computeServicePrice(s.id, day);
        return `<div class="item-box row" style="justify-content:space-between;"><div><strong>${s.name}</strong> — Base <span class="tabular">${fmtBRL(s.price)}</span> → <strong class="tabular">${fmtBRL(pr.final)}</strong><div class="muted tabular">Etapa 1: ${s.step1}m • Pausa: ${s.pause}m • Etapa 2: ${s.step2}m</div></div><button class="danger hold-btn" data-hold-ms="650" data-hold-action="deleteService" data-arg1="${s.id}"><div class="hold-fill"></div><span>Segure p/ excluir</span></button></div>`;
      })
      .join("")}</div></div>`;
    bindElasticToggles(container);
    bindHoldButtons(container);
    container.querySelector("#saveGlobAdjBtn").onclick = () =>
      mutateOptimistic(
        () => {
          g.active =
            container
              .querySelector("#globActiveBtn")
              .getAttribute("aria-pressed") === "true";
          g.mode = container.querySelector("#globMode").value;
          g.value = Number(container.querySelector("#globValue").value || 0);
          g.serviceIds = [
            ...container.querySelector("#globServices").selectedOptions,
          ].map((o) => o.value);
          addLog({
            type: "preco",
            actor: "admin",
            message: `Reajuste geral ${g.active ? "ativado" : "desativado"}: ${g.mode === "percent" ? `${g.value}%` : fmtBRL(g.value)}.`,
          });
        },
        { toastOk: "Reajuste geral salvo." },
      );
    container.querySelector("#addDateRuleBtn").onclick = () => {
      const name = container.querySelector("#drName").value.trim(),
        startDate = container.querySelector("#drStart").value,
        endDate = container.querySelector("#drEnd").value;
      const mode = container.querySelector("#drMode").value,
        value = Number(container.querySelector("#drValue").value || 0),
        serviceIds = [
          ...container.querySelector("#drServices").selectedOptions,
        ].map((o) => o.value);
      if (!name || !startDate || !endDate)
        return toast("Preencha nome e datas.");
      mutateOptimistic(
        () => {
          state.pricing.dateRules.push({
            id: "dr-" + Date.now(),
            name,
            startDate,
            endDate,
            mode,
            value,
            serviceIds,
            active: true,
          });
          addLog({
            type: "preco",
            actor: "admin",
            message: `Regra por data criada: "${name}" (${startDate} a ${endDate}).`,
          });
        },
        { toastOk: "Regra adicionada." },
      );
    };
    container.querySelector("#btnAddSrv").onclick = () => {
      const name = container.querySelector("#srvName").value.trim();
      if (!name) return;
      const price = Number(container.querySelector("#srvPrice").value || 0);
      mutateOptimistic(
        () => {
          state.services.push({
            id: "srv-" + Date.now(),
            name,
            price,
            step1: Number(container.querySelector("#srvStep1").value || 15),
            pause: Number(container.querySelector("#srvPause").value || 0),
            step2: Number(container.querySelector("#srvStep2").value || 0),
            incompatibleWith: [
              ...container.querySelector("#srvIncompat").selectedOptions,
            ].map((o) => o.value),
          });
          addLog({
            type: "servico",
            actor: "admin",
            message: `Admin criou ${name} (${fmtBRL(price)}).`,
          });
        },
        { toastOk: "Serviço criado." },
      );
    };
  }
  if (tab === "equipe") {
    const targetBarber = getBarber(state.session.barberId) || state.barbers[0];
    container.innerHTML = `<div class="card"><h2>Equipe</h2><div class="grid-2"><div class="row"><input id="newBarbName" placeholder="Nome" style="flex:1;" /><input id="newBarbEmail" placeholder="E-mail Google" style="flex:1;" /><button class="primary" id="btnAddBarb">Adicionar</button></div><div class="row"><label class="muted">Editar horários de:</label><select id="admBarbPick" style="flex:1;">${state.barbers.map((b) => `<option value="${b.id}" ${b.id === targetBarber.id ? "selected" : ""}>${b.name}</option>`).join("")}</select></div></div></div><div id="admScheduleHost"></div>`;
    container.querySelector("#btnAddBarb").onclick = () => {
      const name = container.querySelector("#newBarbName").value.trim(),
        email = container.querySelector("#newBarbEmail").value.trim();
      if (!name || !email) return;
      mutateOptimistic(
        () => {
          const id = "barb-" + Date.now();
          state.barbers.push({
            id,
            name,
            email,
            active: true,
            schedule: {
              closed: false,
              openHour: "09:00",
              closeHour: "19:00",
              pauses: [],
              dayOverrides: {},
            },
          });
          state.session.barberId = id;
          addLog({
            type: "equipe",
            actor: "admin",
            message: `Admin adicionou ${name}.`,
            barberIds: [id],
          });
        },
        { toastOk: "Barbeiro adicionado." },
      );
    };
    container.querySelector("#admBarbPick").onchange = (e) => {
      state.session.barberId = e.target.value;
      render();
    };
    renderScheduleEditor(
      container.querySelector("#admScheduleHost"),
      targetBarber,
      true,
    );
  }
  if (tab === "agendar_admin")
    container.innerHTML = `<div class="card"><h2>Marcar atendimento</h2><button class="primary" onclick="openManualBookingModal('${state.barbers[0]?.id || ""}', '${day}')">Abrir formulário</button></div>`;
  if (tab === "registos") {
    container.innerHTML = `<div class="card"><h2>Registros globais (${state.logs.length})</h2>${renderLogsFilterHTML(true)}${renderLogsHTML(filterLogs(state.logs))}</div>`;
    bindLogFilters(container);
  }
}

window.toggleDateRule = (id) =>
  mutateOptimistic(() => {
    const r = state.pricing.dateRules.find((x) => x.id === id);
    if (!r) return;
    r.active = !r.active;
    addLog({
      type: "preco",
      actor: "admin",
      message: `Regra "${r.name}" ${r.active ? "ativada" : "pausada"}.`,
    });
  });
window.deleteDateRule = (id) =>
  mutateOptimistic(() => {
    const r = state.pricing.dateRules.find((x) => x.id === id);
    state.pricing.dateRules = state.pricing.dateRules.filter(
      (x) => x.id !== id,
    );
    addLog({
      type: "preco",
      actor: "admin",
      message: `Regra "${r?.name || id}" excluída.`,
    });
  });
window.deleteService = (id) =>
  mutateOptimistic(
    () => {
      const srv = getService(id);
      state.services = state.services.filter((s) => s.id !== id);
      addLog({
        type: "servico",
        actor: "admin",
        message: `Admin excluiu ${srv?.name || id}.`,
      });
    },
    { toastOk: "Serviço excluído." },
  );

let firstLoad = true;
function render() {
  renderTopbar();
  renderTabs();
  const view = document.getElementById("appView");
  if (firstLoad) {
    firstLoad = false;
    renderSkeleton(view);
    setTimeout(() => renderContent(view), 160);
    return;
  }
  renderContent(view);
}
function renderContent(view) {
  if (state.session.role === "cliente") renderClientView(view);
  else if (state.session.role === "barbeiro") renderBarberView(view);
  else renderAdminView(view);
}

document.getElementById("roleSelect").onchange = (e) => {
  state.session.role = e.target.value;
  saveState(false);
};
document.getElementById("clientSelect").onchange = (e) => {
  state.session.clientId = e.target.value;
  const cli = getClient(e.target.value);
  if (cli && draft.items[0]?.personKey === "owner")
    draft.items[0].personName = cli.name;
  saveState(false);
};
document.getElementById("barberSelect").onchange = (e) => {
  state.session.barberId = e.target.value;
  saveState(false);
};
document.getElementById("btnCopyDeepLink").onclick = async () => {
  const link = buildDeepLink();
  try {
    await navigator.clipboard.writeText(link);
    toast("Link direto copiado.");
  } catch {
    toast(link);
  }
};
document.getElementById("btnNewClientModal").onclick = () => {
  openModal(
    `<h2>Novo cadastro de cliente</h2><div class="field"><label>Nome</label><input id="ncName" /></div><div class="field"><label>E-mail Google</label><input id="ncEmail" /></div><div class="field"><label>WhatsApp</label><input id="ncWhats" placeholder="+55 11 99999-9999" /></div><div class="row"><button class="primary" id="saveNcBtn">Cadastrar</button><button class="ghost" onclick="closeModal()">Cancelar</button></div>`,
  );
  document.getElementById("saveNcBtn").onclick = () => {
    const name = document.getElementById("ncName").value.trim(),
      email = document.getElementById("ncEmail").value.trim(),
      whatsapp = document.getElementById("ncWhats").value.trim();
    if (!name || !whatsapp) return toast("Informe nome e WhatsApp.");
    const id = "cli-" + Date.now();
    mutateOptimistic(
      () => {
        state.clients.push({ id, name, email, whatsapp, dependents: [] });
        state.session.role = "cliente";
        state.session.clientId = id;
        draft.items = [
          {
            personKey: "owner",
            personName: name,
            serviceId: state.services[0]?.id || "",
            barberId: state.barbers[0]?.id || "",
            start: "",
          },
        ];
        addLog({
          type: "cadastro",
          actor: "cliente",
          message: `Novo cliente cadastrado: ${name} (${whatsapp}).`,
          clientId: id,
        });
      },
      { toastOk: "Cliente cadastrado." },
    );
    closeModal();
  };
};
document.getElementById("btnResetDemo").onclick = () => {
  localStorage.removeItem(STORAGE_KEY);
  state = cloneDefault();
  draft = {
    date: todayISO(),
    items: [
      {
        personKey: "owner",
        personName: state.clients[0].name,
        serviceId: "srv-corte",
        barberId: "barb-1",
        start: "",
      },
    ],
  };
  persistOnly();
  render();
  toast("Dados resetados.");
};
document.getElementById("saveOnboardPhone").onclick = () => {
  const cli = getClient(state.session.clientId);
  if (!cli) return;
  mutateOptimistic(
    () => {
      cli.whatsapp = document.getElementById("onboardPhone").value.trim();
      addLog({
        type: "cadastro",
        actor: "cliente",
        message: `${cli.name} informou WhatsApp: ${cli.whatsapp}.`,
        clientId: cli.id,
      });
    },
    { toastOk: "WhatsApp salvo." },
  );
};

render();

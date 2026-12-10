import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

// Cards。ひな形(app-template)をもとに、Wardrobe の作りにそろえたもの。決めごとは CLAUDE.md にある。
const cfg = window.APP_CONFIG || {};
const TABLE = "cards";
const APP_NAME = "Cards";
const TYPES = ["Event", "DON"];
const STATUSES = ["Owned", "Wanted"];
const PRIORITIES = ["High", "Medium", "Low"];
// レアリティの並び(Sort: Rarity)。高いほうが先。ここにないものは最後
const RARITY_ORDER = ["SEC", "SP", "L", "SR-P", "SR", "R-P", "R", "UC", "C", "DON(金枠)", "DON(特殊)", "DON"];
const FIELDS = ["name", "card_no", "set_name", "type", "rarity", "status", "priority", "memo"];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }); // 日本時間の YYYY-MM-DD
const key = (t) => String(t || "").trim().toLowerCase();

// Filter の中の絞り込み
const F = [
  { k: "set_name", l: "Set", get: (v) => [v.set_name] },
  { k: "type", l: "Type", get: (v) => [v.type] },
  { k: "rarity", l: "Rarity", get: (v) => [v.rarity] },
  { k: "priority", l: "Priority", get: (v) => [v.priority] },
];

let sb = null;
let items = [];
let editId = null;
let openId = null;
let confirmDelete = null;
let loggedIn = false;
let query = "";
let status = "";
let sortBy = "set";
let expanded = false;
const sel = Object.fromEntries(F.map((f) => [f.k, ""]));

/* ---------- お知らせ ---------- */
const msg = (kind, title, body = "") =>
  `<div class="msg ${kind}"><i></i><div><b>${esc(title)}</b>${body ? `<span>${esc(body)}</span>` : ""}</div></div>`;
let bannerTimer;
const banner = (html) => {
  clearTimeout(bannerTimer);
  $("banner").innerHTML = html;
  // 成功のお知らせだけ、数秒で消す。エラーとオフラインは出したままにする
  if (html.includes('class="msg ok"')) bannerTimer = setTimeout(() => { $("banner").innerHTML = ""; }, 4000);
};
const offlineMsg = () => msg("warn", "You're offline.", `Check your connection. ${APP_NAME} reloads when it's back.`);

function view(name) {
  $("auth").hidden = name !== "auth";
  $("app").hidden = name !== "app";
  $("bAdd").hidden = name !== "app";
  $("barNote").textContent = name === "app" ? `${items.length} Cards` : "";
}

/* ---------- 起動 ---------- */
init();

function init() {
  registerSW();
  wireEvents();
  if (!cfg.url || !cfg.key) {
    view("auth");
    $("loginForm").querySelectorAll("input,button").forEach((e) => (e.disabled = true));
    banner(msg("warn", "Not connected.", "Add the Supabase Project URL and publishable key to config.js."));
    return;
  }
  sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_event, session) => {
    // コールバックの中で Supabase を直接 await しない(待ちが固まることがあるため)
    setTimeout(() => (session ? enter() : leave()), 0);
  });
  sb.auth.getSession().then(({ data }) => { if (!data.session) leave(); });
}

function enter() {
  if (loggedIn) return;
  loggedIn = true;
  view("app");
  load();
}
function leave() {
  loggedIn = false;
  items = [];
  $("iPass").value = "";
  view("auth");
}

/* ---------- 読み込み ---------- */
function normalize(r) {
  return {
    id: String(r.id), name: String(r.name || ""), card_no: String(r.card_no || ""), set_name: String(r.set_name || ""),
    type: TYPES.includes(r.type) ? r.type : "Event", rarity: String(r.rarity || ""),
    status: STATUSES.includes(r.status) ? r.status : "Wanted", priority: PRIORITIES.includes(r.priority) ? r.priority : "Medium",
    memo: String(r.memo || ""),
  };
}

async function load() {
  if (!navigator.onLine) { banner(offlineMsg()); render(); return; }
  const { data, error } = await sb.from(TABLE).select("*").limit(5000);
  if (error) {
    banner(msg("err", "Couldn't load your cards.", "Reload the page. If it keeps happening, sign in again."));
    return;
  }
  banner("");
  items = data.map(normalize);
  render();
}

/* ---------- 並び順 ---------- */
// セット名の【OP-18】【EB-03】から、種類と番号を取り出す。OP → EB → その他の順、番号は新しい順
function setKey(name) {
  const m = String(name).match(/【\s*([A-Za-z]+)\s*-?\s*(\d+)\s*】/);
  if (!m) return { rank: 9, n: 0 };
  const p = m[1].toUpperCase();
  return { rank: p === "OP" ? 0 : p === "EB" ? 1 : 2, n: +m[2] };
}
const bySet = (a, b) => {
  const x = setKey(a.set_name), y = setKey(b.set_name);
  return x.rank - y.rank || y.n - x.n || a.set_name.localeCompare(b.set_name, "ja");
};
const byNo = (a, b) => (a.card_no ? 0 : 1) - (b.card_no ? 0 : 1) || a.card_no.localeCompare(b.card_no, "ja", { numeric: true }) || a.name.localeCompare(b.name, "ja") || a.id.localeCompare(b.id);
const rarityRank = (r) => { const i = RARITY_ORDER.indexOf(r); return i < 0 ? 99 : i; };
const SORTS = {
  set: (a, b) => bySet(a, b) || byNo(a, b),
  name: (a, b) => a.name.localeCompare(b.name, "ja", { sensitivity: "base" }) || byNo(a, b),
  rarity: (a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || a.rarity.localeCompare(b.rarity, "ja") || bySet(a, b) || byNo(a, b),
};

/* ---------- 計算 ---------- */
// Completion = Owned ÷ (Owned + Wanted)。小数第1位までの %(四捨五入)
const pct = (o, t) => (t ? `${(Math.round((o / t) * 1000) / 10).toFixed(1)}%` : "-");

/* ---------- 描画 ---------- */
function render() {
  const own = items.filter((v) => v.status === "Owned").length;
  $("barNote").textContent = `${items.length} Cards`;
  $("figs").innerHTML =
    `<div><p class="cap">Targets</p><div class="num">${items.length}</div></div>` +
    `<div><p class="cap">Owned</p><div class="num">${own}</div><p class="sub">${pct(own, items.length)}</p></div>` +
    `<div><p class="cap">Wanted</p><div class="num">${items.length - own}</div></div>`;

  renderChips();
  renderFilters();
  renderList();
  renderInsights();

  const uniq = (f) => [...new Set(items.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")).map((a) => `<option value="${esc(a)}">`).join("");
  $("dlSet").innerHTML = uniq((v) => v.set_name);
  $("dlRarity").innerHTML = uniq((v) => v.rarity);
}

function renderChips() {
  $("chips").innerHTML = [["", "All", items.length], ...STATUSES.map((s) => [s, s, items.filter((v) => v.status === s).length])]
    .map(([v, l, n]) => `<button class="chip" type="button" data-status="${v}" aria-pressed="${status === v}">${l} ${n}</button>`).join("");
}

function renderFilters() {
  const p = items.filter((v) => !status || v.status === status);
  $("filters").innerHTML = F.map((f) => {
    const opts = [...new Set(p.flatMap(f.get))].filter((o) => o !== "" && o != null);
    if (f.k === "set_name") opts.sort((a, b) => bySet({ set_name: a }, { set_name: b }));
    else if (f.k === "rarity") opts.sort((a, b) => rarityRank(a) - rarityRank(b) || a.localeCompare(b, "ja"));
    else if (f.k === "priority") opts.sort((a, b) => PRIORITIES.indexOf(a) - PRIORITIES.indexOf(b));
    else opts.sort((a, b) => String(a).localeCompare(String(b), "ja"));
    if (sel[f.k] && !opts.includes(sel[f.k])) sel[f.k] = "";
    return `<select data-k="${f.k}" aria-label="${f.l}" class="${sel[f.k] ? "on" : ""}"><option value="">${f.l}</option>${opts.map((o) =>
      `<option value="${esc(o)}"${sel[f.k] === o ? " selected" : ""}>${esc(o)} (${p.filter((v) => f.get(v).includes(o)).length})</option>`).join("")}</select>`;
  }).join("");
  const n = Object.values(sel).filter(Boolean).length;
  $("bFilter").textContent = n ? `Filter (${n})` : "Filter";
  $("bFilter").classList.toggle("on", n > 0);
}

const SHOW = 10;
const kv = (pairs, cls = "") => `<div class="kv ${cls}">${pairs.map(([k, v]) => `<div><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("")}</div>`;
function detail(v) {
  const del = confirmDelete === v.id ? "Tap again to delete" : "Delete";
  const next = v.status === "Wanted" ? "Owned" : "Wanted";
  return `<div class="detail"><h4>Details</h4>${kv([
    ["Type", v.type], ["Priority", v.priority], ["Set", v.set_name], ["Card No.", v.card_no || "-"],
  ])}${v.memo ? `<h4>Memo</h4><p class="memo" style="margin:4px 0 0">${esc(v.memo)}</p>` : ""}
  <div class="acts"><button class="btn pri" type="button" data-mark="${esc(v.id)}">Mark as ${next}</button><button class="btn" type="button" data-edit="${esc(v.id)}">Edit</button><button class="btn danger" type="button" data-del="${esc(v.id)}">${del}</button></div><div class="dmsg" aria-live="polite"></div></div>`;
}

function renderList() {
  const q = key(query);
  const all = items.filter((v) => (!status || v.status === status) && F.every((f) => !sel[f.k] || f.get(v).includes(sel[f.k]))
    && (!q || [v.name, v.card_no, v.memo].some((t) => key(t).includes(q)))).sort(SORTS[sortBy]);
  // 検索語か Filter が入っているときは、当てはまる物をすべて出す。それ以外は10件
  const narrowed = !!q || Object.values(sel).some(Boolean);
  const rs = expanded || narrowed ? all : all.slice(0, SHOW);
  $("list").innerHTML = rs.length
    ? rs.map((v) => {
        const meta = [v.card_no, v.set_name, v.rarity].filter(Boolean).join(" · ");
        const isOpen = openId === v.id;
        return `<button class="row" type="button" data-id="${esc(v.id)}" aria-expanded="${isOpen}"><span><span class="t">${esc(v.name)}</span>${meta ? `<span class="m">${esc(meta)}</span>` : ""}</span><span class="r st">${esc(v.status)}</span></button>${isOpen ? detail(v) : ""}`;
      }).join("")
    : `<p class="empty">${items.length ? "No cards match." : "Nothing yet. Tap + Add Card."}</p>`;
  $("cnt").textContent = items.length ? `${all.length} of ${items.length} Cards` : "";
  $("more").hidden = narrowed || all.length <= SHOW;
  $("more").textContent = expanded ? "Show Less" : `Show All (${all.length})`;
}

/* ---------- Insights ---------- */
// Owned(白)と Wanted(グレー)の積み上げ横棒。右端は Completion か、Owned / Wanted の件数
function stacked(rows, right, empty) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const mx = Math.max(1, ...rows.map(([, o, w]) => o + w));
  return rows.map(([k, o, w]) =>
    `<div><span title="${esc(k)}">${esc(k)}</span><div class="tr stk"><div class="fo" style="width:${(o / mx) * 100}%"></div><div class="fw" style="width:${(w / mx) * 100}%"></div></div><span class="v">${right(o, w)}</span></div>`).join("");
}
function tally(f, sorter) {
  const m = new Map();
  for (const v of items) {
    const k = f(v);
    if (!k) continue;
    const e = m.get(k) || [k, 0, 0];
    e[v.status === "Owned" ? 1 : 2]++;
    m.set(k, e);
  }
  return [...m.values()].sort(sorter);
}
function renderInsights() {
  $("insights").hidden = items.length === 0;
  $("bySet").innerHTML = stacked(tally((v) => v.set_name, (a, b) => bySet({ set_name: a[0] }, { set_name: b[0] })), (o, w) => pct(o, o + w), "No cards yet.");
  $("byRarity").innerHTML = stacked(tally((v) => v.rarity, (a, b) => rarityRank(a[0]) - rarityRank(b[0]) || a[0].localeCompare(b[0], "ja")), (o, w) => `${o} / ${w}`, "No cards yet.");
  const pr = PRIORITIES.map((p) => [p, items.filter((v) => v.status === "Wanted" && v.priority === p).length]);
  const mx = Math.max(1, ...pr.map(([, n]) => n));
  const top = pr.findIndex(([, n]) => n === mx);
  $("byPriority").innerHTML = pr.every(([, n]) => !n) ? '<p class="empty">No wanted cards.</p>'
    : pr.map(([k, n], i) => `<div${i === top ? ' class="peak"' : ""}><span>${k}</span><div class="tr"><div class="fl" style="width:${(n / mx) * 100}%"></div></div><span class="v">${n}</span></div>`).join("");
}

/* ---------- フォーム ---------- */
function openForm(id) {
  const it = id ? items.find((x) => x.id === id) : null;
  editId = it ? it.id : null;
  const v = it || { status: status || "", priority: "Medium" };
  $("iName").value = v.name || "";
  $("iNo").value = v.card_no || "";
  $("iSet").value = v.set_name || "";
  $("iType").value = v.type || "";
  $("iRarity").value = v.rarity || "";
  $("iStatus").value = v.status || "";
  $("iPriority").value = v.priority || "Medium";
  $("iMemo").value = v.memo || "";
  $("fTitle").textContent = it ? "Edit Card" : "Add Card";
  $("bSave").textContent = it ? "Save" : "Add Card";
  $("formMsg").innerHTML = "";
  $("dlg").showModal();
  $("iName").focus();
}

// 全角の括弧は、半角に直す(【】と[]はカード名の一部なので、そのまま)
const clean = (s) => String(s ?? "").trim().replace(/（/g, "(").replace(/）/g, ")");

async function save(e) {
  e.preventDefault();
  if (!sb) return;
  const v = {
    name: clean($("iName").value), card_no: clean($("iNo").value), set_name: clean($("iSet").value), type: $("iType").value,
    rarity: clean($("iRarity").value), status: $("iStatus").value, priority: $("iPriority").value, memo: clean($("iMemo").value),
  };
  if (!v.name) { $("formMsg").innerHTML = msg("err", "Enter a Name.", "It is required."); return; }
  if (!v.set_name) { $("formMsg").innerHTML = msg("err", "Enter a Set.", "It is required."); return; }
  if (!TYPES.includes(v.type)) { $("formMsg").innerHTML = msg("err", "Choose a Type.", "It is required."); return; }
  if (!STATUSES.includes(v.status)) { $("formMsg").innerHTML = msg("err", "Choose a Status.", "It is required."); return; }
  if (!navigator.onLine) { $("formMsg").innerHTML = offlineMsg(); return; }
  $("bSave").disabled = true;
  v.updated_at = new Date().toISOString();
  const { error } = await (editId ? sb.from(TABLE).update(v).eq("id", editId) : sb.from(TABLE).insert(v));
  $("bSave").disabled = false;
  if (error) { $("formMsg").innerHTML = msg("err", "Couldn't save.", "Try again. If it keeps happening, reload the page."); return; }
  $("dlg").close();
  const wasEdit = !!editId;
  await load(); // 先に読み直してから、お知らせを出す(読み直しがお知らせを消すため)
  banner(msg("ok", wasEdit ? "Updated." : "Added.", v.name));
}

// Wanted ⇄ Owned の切り替え
async function mark(id, box) {
  if (!sb) return;
  const it = items.find((x) => x.id === id);
  if (!it) return;
  if (!navigator.onLine) { box.innerHTML = offlineMsg(); return; }
  const next = it.status === "Wanted" ? "Owned" : "Wanted";
  const { error } = await sb.from(TABLE).update({ status: next, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) { box.innerHTML = msg("err", "Couldn't update.", "Try again."); return; }
  await load();
  banner(msg("ok", `Marked as ${next}.`, it.name));
}

async function remove(id, box) {
  if (!sb) return;
  if (confirmDelete !== id) { confirmDelete = id; renderList(); return; }
  if (!navigator.onLine) { box.innerHTML = offlineMsg(); return; }
  const it = items.find((x) => x.id === id);
  const { error } = await sb.from(TABLE).delete().eq("id", id);
  if (error) { box.innerHTML = msg("err", "Couldn't delete.", "Try again."); return; }
  confirmDelete = null;
  openId = null;
  await load();
  banner(msg("ok", "Deleted.", it ? it.name : ""));
}

/* ---------- JSON の書き出しと取り込み ---------- */
function exportJson() {
  const d = today();
  const body = { exported_at: d, source: APP_NAME, items: items.map((v) => ({ id: v.id, ...Object.fromEntries(FIELDS.map((k) => [k, v[k]])) })) };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 1)], { type: "application/json" }));
  a.download = `Cards Export_${d.slice(2).replace(/-/g, "")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// 取り込み。同じ id がすでにある物は入れない(二重にしない)。全角の括弧は半角にする
function toRow(r) {
  const s = (x) => clean(x);
  return {
    id: s(r.id), name: s(r.name), card_no: s(r.card_no), set_name: s(r.set_name), type: s(r.type), rarity: s(r.rarity),
    status: s(r.status), priority: s(r.priority) || "Medium", memo: s(r.memo),
  };
}
async function importJson(file) {
  if (!file || !sb) return;
  let body;
  try { body = JSON.parse(await file.text()); } catch { banner(msg("err", "Couldn't read the file.", "Choose a JSON file exported from Cards.")); return; }
  const src = Array.isArray(body) ? body : body && Array.isArray(body.items) ? body.items : null;
  if (!src || !src.length) { banner(msg("err", "No cards found.", 'The file needs an "items" list.')); return; }
  const rows = src.map(toRow);
  const bad = rows.findIndex((r) => !r.id || !r.name || !r.set_name || !TYPES.includes(r.type) || !STATUSES.includes(r.status) || !PRIORITIES.includes(r.priority));
  if (bad >= 0) { banner(msg("err", `Card ${bad + 1} is incomplete.`, "Each card needs id, name, set_name, a valid type, status and priority.")); return; }
  if (!navigator.onLine) { banner(offlineMsg()); return; }
  const have = new Set(items.map((v) => v.id));
  const add = rows.filter((r) => !have.has(r.id));
  if (!add.length) { banner(msg("ok", "Nothing to import.", `All ${rows.length} cards are already here.`)); return; }
  // 100件ずつ入れる
  for (let i = 0; i < add.length; i += 100) {
    const { error } = await sb.from(TABLE).insert(add.slice(i, i + 100));
    if (error) { await load(); banner(msg("err", "Couldn't import.", "Some cards may have been added. Run the import again; cards already here are skipped.")); return; }
  }
  await load();
  banner(msg("ok", "Imported.", `${add.length} added, ${rows.length - add.length} skipped (already here).`));
}

/* ---------- イベント ---------- */
function wireEvents() {
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sb) return;
    const email = $("iEmail").value.trim();
    const password = $("iPass").value;
    if (!email || !password) { banner(msg("err", "Enter your email and password.")); return; }
    if (!navigator.onLine) { banner(offlineMsg()); return; }
    $("bLogin").disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    $("bLogin").disabled = false;
    if (error) { banner(msg("err", "Couldn't sign in.", "Email or password is wrong. Try again.")); return; }
    $("iPass").value = "";
    banner("");
  });

  $("bAdd").addEventListener("click", () => openForm(null));
  $("itemForm").addEventListener("submit", save);
  $("bCancel").addEventListener("click", () => $("dlg").close());

  $("q").addEventListener("input", () => { query = $("q").value; renderList(); });
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-status]");
    if (!b) return;
    status = b.dataset.status;
    expanded = false;
    renderChips();
    renderFilters();
    renderList();
  });
  $("bFilter").addEventListener("click", () => {
    const open = $("panel").hidden;
    $("panel").hidden = !open;
    $("bFilter").setAttribute("aria-expanded", String(open));
  });
  $("sort").addEventListener("change", () => { sortBy = $("sort").value; renderList(); });
  $("more").addEventListener("click", () => { expanded = !expanded; renderList(); if (!expanded) $("list").scrollIntoView({ block: "start" }); });
  $("filters").addEventListener("change", (e) => {
    const s = e.target.closest("select");
    if (!s) return;
    sel[s.dataset.k] = s.value;
    renderFilters();
    renderList();
  });
  $("bClear").addEventListener("click", () => {
    for (const k in sel) sel[k] = "";
    renderFilters();
    renderList();
  });
  $("list").addEventListener("click", (e) => {
    const box = (el) => el.closest(".detail").querySelector(".dmsg");
    const mk = e.target.closest("[data-mark]");
    if (mk) { mark(mk.dataset.mark, box(mk)); return; }
    const ed = e.target.closest("[data-edit]");
    if (ed) { openForm(ed.dataset.edit); return; }
    const del = e.target.closest("[data-del]");
    if (del) { remove(del.dataset.del, box(del)); return; }
    const row = e.target.closest(".row[data-id]");
    if (!row) return;
    openId = openId === row.dataset.id ? null : row.dataset.id;
    confirmDelete = null;
    renderList();
  });

  $("bExport").addEventListener("click", exportJson);
  $("bImport").addEventListener("click", () => $("iImport").click());
  $("iImport").addEventListener("change", async () => { await importJson($("iImport").files[0]); $("iImport").value = ""; });
  $("bOut").addEventListener("click", async () => { if (sb) await sb.auth.signOut(); });

  addEventListener("offline", () => { if (loggedIn) banner(offlineMsg()); });
  addEventListener("online", () => { if (loggedIn) load(); else banner(""); });
}

function registerSW() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

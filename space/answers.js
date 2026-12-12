// SPDX-License-Identifier: MIT
// What can be done with an answer: read its metrics in an overlay, copy it, keep it. Shared by the field's response
// windows and the plain composer. Numbers come from the engine that made the answer; a number it did not give is said
// to be missing, never worked out. Everything is written with textContent.

const KEY = "savante.metrics", KEPT = 50;
const norm = (t) => String(t).replace(/\s+/g, " ").trim();
let records = [];
try { records = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { /* storage blocked: this page's answers only */ }

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const has = (n) => typeof n === "number" && Number.isFinite(n);
const secs = (n) => (has(n) ? `${n.toFixed(n < 10 ? 2 : 1)} s` : null);
const rate = (n) => (has(n) && n > 0 ? `${n.toFixed(2)} tokens a second` : null);

/** Keep an answer's metrics until its window draws it. `text` is exactly what was shown. */
export function record(text, metrics) {
  records.push({ text: norm(text), at: Date.now(), used: false, ...metrics });
  records = records.slice(-KEPT);
  try { sessionStorage.setItem(KEY, JSON.stringify(records)); } catch { /* as above */ }
  document.querySelectorAll("#uif-root .uif-msg-row").forEach(dress);
}

/** The row under an answer. */
export function tools(text, m) {
  const bar = el("div", "atools");
  const show = el("button", "ametrics", `Metrics${has(m.out) ? ` · ${m.out} tokens` : ""}${has(m.rate) ? ` · ${m.rate.toFixed(1)}/s` : ""}`);
  show.type = "button"; show.title = "How this answer was made"; show.setAttribute("aria-haspopup", "dialog");
  show.onclick = () => overlay(text, m);
  bar.append(show, copier("Copy", () => text));
  return bar;
}
function copier(label, get) {
  const b = el("button", "", label); b.type = "button";
  b.onclick = async () => { try { await navigator.clipboard.writeText(get()); b.textContent = "Copied"; } catch { b.textContent = "Copy was blocked"; } setTimeout(() => { b.textContent = label; }, 1500); };
  return b;
}

function dress(row) {
  if (row.querySelector(".atools")) return;
  const text = row.querySelector(".uif-msg-assistant")?.textContent || "", key = norm(text);
  const r = records.find((x) => !x.used && x.text === key) || records.findLast?.((x) => x.text === key);
  if (r) r.used = true;
  row.append(r ? tools(text.trim(), r) : (() => { const bar = el("div", "atools"); bar.append(copier("Copy", () => text.trim())); return bar; })());
}
/** The field draws its windows itself (React); its finished answers get the row as they appear. */
export function watch(root) {
  records.forEach((r) => { r.used = false; });
  const all = () => root.querySelectorAll(".uif-msg-row").forEach(dress);
  new MutationObserver(all).observe(root, { subtree: true, childList: true });
  all();
}

function rows(title, pairs) {
  const box = el("section"), dl = el("dl");
  for (const [k, v, cls] of pairs) if (v !== undefined) dl.append(el("dt", "", k), el("dd", v === null ? "missing" : cls || "", v === null ? "not reported" : String(v)));
  box.append(el("h3", "", title), dl);
  return box;
}
function timeBar(m) {
  if (!has(m.first) || !has(m.seconds) || m.seconds <= 0 || m.first > m.seconds) return null;
  const fig = el("figure", "atime"), bar = el("div"), a = el("i"), b = el("i", "w");
  a.style.flexGrow = m.first; b.style.flexGrow = m.seconds - m.first;
  bar.append(a, b);
  fig.append(bar, el("figcaption", "", `${secs(m.first)} reading, then ${secs(m.seconds - m.first)} writing`));
  return fig;
}

/** The details of one answer, over the page. */
export function overlay(text, m) {
  const d = el("dialog", "aoverlay"), close = el("button", "primary", "Close");
  const title = el("h2", "", "How this answer was made"); title.id = "aoverlay-title"; d.setAttribute("aria-labelledby", title.id);
  const r = m.receipt;
  const body = el("div", "agrid");
  body.append(
    rows("Tokens", [["read", has(m.in) ? m.in : null], ["written", has(m.out) ? m.out : null], ["together", has(m.in) && has(m.out) ? m.in + m.out : null], ["counted by", m.counted]]),
    rows("Speed", [["first token", secs(m.first)], ["whole answer", secs(m.seconds)], ["reading", rate(m.promptRate)], ["writing", rate(m.rate)], ["processor time", has(m.cpu) ? secs(m.cpu) : undefined]]),
    rows("Made by", [["model", m.model], ["running on", m.where], ["stopped because", m.finish === "length" ? "it reached max tokens" : m.finish === "stop" ? "it was finished" : m.finish]]),
    rows("Settings", Object.entries(m.settings || {})),
    rows("Proof", r?.sha256 ? [["receipt", r.ok ? "matches this answer" : "does NOT match this answer", r.ok ? "good" : "bad"], ["answer sha256", r.sha256], ["model sha256", r.model]]
      : [["receipt", "none came with this answer"]]),
  );
  const row = el("div", "row"); close.type = "button"; close.onclick = () => d.close();
  row.append(close, copier("Copy metrics", () => { const { used, text: _, ...rest } = m; return JSON.stringify(rest, null, 2); }), copier("Copy answer", () => text));
  d.append(title, el("p", "aquote", text.length > 220 ? `${text.slice(0, 220)}…` : text), ...[timeBar(m)].filter(Boolean), body,
    el("p", "note", `${m.published ? `${m.published} ` : ""}This is a draft, not a finding.`));
  if (m.raw) { const raw = el("details"), s = el("summary", "", "As the engine reported it"); raw.append(s, el("pre", "", m.raw)); d.append(raw); }
  d.append(row);
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}

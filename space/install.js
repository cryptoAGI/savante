// SPDX-License-Identifier: MIT
// sAGI installed in the visitor's browser: the model (savanteML, kept in this browser's cache and verified by bankML) and
// the page itself as an app that opens without a connection (manifest.webmanifest, sw.js). Nothing is downloaded or
// installed until a button is pressed.
import * as browseml from "./browseml.js";
import * as sml from "./savanteml.js";

const $ = (id) => document.getElementById(id);
const framed = window.top !== window.self;                                   // on huggingface.co the page is inside a frame
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let prompt = null;

async function draw() {
  const there = sml.isReady() || await sml.isCached();
  $("im-state").textContent = sml.isReady() ? "is verified and ready." : there ? "is in this browser. It is verified again each time it starts." : "is not in this browser yet.";
  $("im-get").textContent = sml.isReady() ? "Ask with it" : there ? "Start it" : "Download and verify, 248 MB";
  $("im-drop").hidden = !there;
  $("ia-tab").hidden = !framed; $("ia-get").hidden = framed || !prompt || standalone();
  $("ia-state").textContent = standalone() ? "is installed. You are using it." : framed ? "installs from its own tab, not from inside Hugging Face. The model is kept separately there, so start in that tab if you want the app."
    : prompt ? "can be added to this device." : "cannot be added by a button in this browser. On a phone, use Share, then Add to Home Screen.";
}
// The engine's files are fetched by its own worker, which this page's list of loaded files does not show.
const ENGINE = ["browseml-worker.js", "browseml-wasi.js", "browseml-thread.js", "browseml.wasm", "browseml-mt.wasm", "browseml-mt-relaxed.wasm", browseml.MODEL.fork];
async function worker() {
  if (framed || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("sw.js");
  const reg = await navigator.serviceWorker.ready, done = new MessageChannel();
  const kept = new Promise((r) => { done.port1.onmessage = r; setTimeout(r, 30000); });
  // what this visit already loaded, so the app opens offline next time without having to be opened twice
  reg.active.postMessage({ keep: [location.pathname, ...ENGINE, ...performance.getEntriesByType("resource").map((e) => e.name)] }, [done.port2]);
  await kept;
}

addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; draw(); });
addEventListener("appinstalled", () => { prompt = null; draw(); });
$("ia-get").onclick = async () => { await worker(); prompt.prompt(); await prompt.userChoice; prompt = null; draw(); };

$("im-get").onclick = async () => {
  const b = $("im-get"), bar = $("im-bar");
  b.disabled = true; $("im-drop").disabled = true;
  try {
    await worker().catch(() => {});                                            // without it the model still works, online
    navigator.storage?.persist?.().catch(() => {});                            // ask the browser not to clear it when space is short
    await sml.ensure((got, total, phase) => { bar.hidden = phase !== "download"; bar.value = 100 * got / total;
      $("im-state").textContent = phase === "download" ? `is downloading: ${Math.round(got / 1e6)} of ${Math.round(total / 1e6)} MB.` : "is being checked, byte by byte, against its published fingerprint."; });
    document.dispatchEvent(new Event("savante:use-browser"));
    await draw();
  } catch (e) { $("im-state").textContent = `could not be installed: ${String(e?.message || e).slice(0, 200)}`; }
  bar.hidden = true; b.disabled = false; $("im-drop").disabled = false;
};
$("im-drop").onclick = async () => { try { browseml.unload(); await browseml.forget(); } catch (e) { $("im-state").textContent = e.message; return; } draw(); };

// Opened as an app, or without a connection: answer with the model that is here.
if (standalone() || !navigator.onLine) sml.isCached().then((there) => { if (there) document.dispatchEvent(new Event("savante:use-browser")); });
const open = () => { draw(); if (!$("install").open) $("install").showModal(); };
$("installopen").onclick = open;
$("install").addEventListener("click", (e) => { if (e.target === $("install")) $("install").close(); });
const asked = () => { if (location.hash === "#install") open(); };
addEventListener("hashchange", asked); asked();

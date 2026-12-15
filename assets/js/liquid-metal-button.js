/* Liquid Metal Button: plain JavaScript version (no React, no build step)
   Add to every page:
     <link rel="stylesheet" href="assets/css/liquid-metal-button.css">
     <script type="module" src="assets/js/liquid-metal-button.js"></script>
   Then give any <button> or <a> the class "lm-btn" (add "lm-icon" for a round icon button).
   Add data-lm-shader="off" to a button to use the lighter CSS-only look.            */

const SHADER_URL = "https://esm.sh/@paper-design/shaders@0.0.84";
const MAX_LIVE_SHADERS = 6; // too many WebGL canvases crash mobile browsers
const SPEED = { idle: 0.6, hover: 1, click: 2.4 };
const UNIFORMS = {
  u_repetition: 4, u_softness: 0.5, u_shiftRed: 0.3, u_shiftBlue: 0.3,
  u_distortion: 0, u_contour: 0, u_angle: 45, u_scale: 8, u_shape: 1,
  u_offsetX: 0.1, u_offsetY: -0.1,
};

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const state = new WeakMap();
let liveCount = 0;
let libPromise = null;

const hasWebGL = (() => {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
})();

function loadLib() {
  if (!libPromise) libPromise = import(SHADER_URL).catch((err) => {
    console.warn("[liquid-metal-button] shader failed to load, using CSS look", err);
    return null;
  });
  return libPromise;
}

const isDisabled = (el) => el.disabled || el.getAttribute("aria-disabled") === "true";

function setSpeed(el, speed) {
  const s = state.get(el);
  if (!s || !s.mount) return;
  s.mount.setSpeed(reduceMotion.matches || isDisabled(el) ? 0 : speed);
}

async function mountShader(el) {
  const s = state.get(el);
  if (!s || s.mount || s.mounting) return;
  if (!hasWebGL || el.dataset.lmShader === "off" || liveCount >= MAX_LIVE_SHADERS) return;
  s.mounting = true;
  liveCount++;
  const lib = await loadLib();
  s.mounting = false;
  if (!lib || !el.isConnected || !state.has(el)) { liveCount--; return; }
  try {
    s.mount = new lib.ShaderMount(s.shader, lib.liquidMetalFragmentShader, UNIFORMS, undefined,
      reduceMotion.matches || isDisabled(el) ? 0 : (s.hover ? SPEED.hover : SPEED.idle));
    s.shader.classList.add("lm-live");
  } catch (err) {
    liveCount--;
    console.warn("[liquid-metal-button] WebGL error, using CSS look", err);
  }
}

const io = "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); mountShader(e.target); }
    }, { rootMargin: "200px" })
  : null;

function addRipple(el, x, y) {
  if (reduceMotion.matches) return;
  const s = state.get(el);
  const r = document.createElement("span");
  r.className = "lm-ripple";
  r.style.left = x + "px";
  r.style.top = y + "px";
  s.ripples.appendChild(r);
  setTimeout(() => r.remove(), 600);
}

function press(el, on) {
  el.classList.toggle("lm-pressed", on && !isDisabled(el));
}

function enhance(el) {
  if (state.has(el) || !(el instanceof HTMLElement)) return;

  const shader = document.createElement("span");
  shader.className = "lm-shader";
  const body = document.createElement("span");
  body.className = "lm-body";
  const label = document.createElement("span");
  label.className = "lm-label";
  while (el.firstChild) label.appendChild(el.firstChild); // keeps your text, icons and their events
  const ripples = document.createElement("span");
  ripples.className = "lm-ripples";
  el.append(shader, body, label, ripples);

  if (el.classList.contains("lm-icon") && !el.hasAttribute("aria-label")) {
    console.warn("[liquid-metal-button] icon button needs an aria-label", el);
  }

  const s = { shader, ripples, mount: null, hover: false, timer: null };
  state.set(el, s);

  el.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return;
    s.hover = true;
    el.classList.add("lm-hover");
    setSpeed(el, SPEED.hover);
  });
  el.addEventListener("pointerleave", () => {
    s.hover = false;
    el.classList.remove("lm-hover");
    press(el, false);
    setSpeed(el, SPEED.idle);
  });
  el.addEventListener("pointerdown", () => press(el, true));
  el.addEventListener("pointerup", () => press(el, false));
  el.addEventListener("pointercancel", () => press(el, false));
  el.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") press(el, true); });
  el.addEventListener("keyup", () => press(el, false));
  el.addEventListener("blur", () => press(el, false));

  el.addEventListener("click", (e) => {
    if (isDisabled(el)) return;
    const rect = el.getBoundingClientRect();
    const fromPointer = e.detail > 0 && e.clientX !== 0;
    addRipple(el,
      fromPointer ? e.clientX - rect.left : rect.width / 2,
      fromPointer ? e.clientY - rect.top : rect.height / 2);
    setSpeed(el, SPEED.click);
    clearTimeout(s.timer);
    s.timer = setTimeout(() => setSpeed(el, s.hover ? SPEED.hover : SPEED.idle), 300);
  });

  if (io) io.observe(el); else mountShader(el);
}

function destroy(el) {
  const s = state.get(el);
  if (!s) return;
  if (io) io.unobserve(el);
  if (s.mount) { s.mount.dispose(); liveCount--; }
  clearTimeout(s.timer);
  state.delete(el);
}

function enhanceAll(root = document) {
  if (root instanceof HTMLElement && root.matches(".lm-btn")) enhance(root);
  root.querySelectorAll?.(".lm-btn").forEach(enhance);
}

// Watch for buttons added or removed later (menus, modals, content loaded by JS)
new MutationObserver((list) => {
  for (const m of list) {
    m.addedNodes.forEach((n) => n.nodeType === 1 && enhanceAll(n));
    m.removedNodes.forEach((n) => {
      if (n.nodeType !== 1 || n.isConnected) return;
      if (n.matches(".lm-btn")) destroy(n);
      n.querySelectorAll(".lm-btn").forEach(destroy);
    });
  }
}).observe(document.documentElement, { childList: true, subtree: true });

reduceMotion.addEventListener?.("change", () => {
  document.querySelectorAll(".lm-btn").forEach((el) => setSpeed(el, SPEED.idle));
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => enhanceAll());
} else {
  enhanceAll();
}

window.LiquidMetalButton = { enhance, enhanceAll, destroy };

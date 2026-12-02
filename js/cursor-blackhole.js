(() => {
  // Cursor black hole: thin-lens page warp + Interstellar-style accretion dust.
  if (window.__cursorBlackholeBooted) return;
  window.__cursorBlackholeBooted = true;

  const STORAGE_KEY = "blog:cursor-blackhole";
  // Mobile / touch / reduced-motion: force the effect off (site breakpoint is 42rem).
  const mobileMq = window.matchMedia("(max-width: 41.98rem)");
  const coarseMq = window.matchMedia("(pointer: coarse)");
  const noHoverMq = window.matchMedia("(hover: none)");
  const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");

  function isMobileOff() {
    return (
      mobileMq.matches ||
      coarseMq.matches ||
      noHoverMq.matches ||
      reducedMq.matches
    );
  }

  function readPref() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === null) return true;
      return v === "1" || v === "true";
    } catch (e) {
      return true;
    }
  }

  function writePref(on) {
    try {
      localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
    } catch (e) {}
  }

  let userEnabled = readPref();

  function syncToggleUi() {
    document.querySelectorAll("#bh-mode").forEach((el) => {
      el.checked = userEnabled;
    });
    document.documentElement.classList.toggle("bh-mode-off", !userEnabled);
    document.documentElement.classList.toggle("bh-mobile-off", isMobileOff());
  }

  document.addEventListener("change", (e) => {
    const t = e.target;
    if (!t || t.id !== "bh-mode") return;
    // Ignore toggle while mobile suppression is active.
    if (isMobileOff()) {
      syncToggleUi();
      return;
    }
    userEnabled = !!t.checked;
    writePref(userEnabled);
    syncToggleUi();
    window.dispatchEvent(
      new CustomEvent("blog:blackhole-toggle", { detail: { enabled: userEnabled } })
    );
  });

  document.addEventListener("blog:navigated", () => {
    syncToggleUi();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncToggleUi);
  } else {
    syncToggleUi();
  }

  // Phones / small viewports: no effect, no toggle interaction.
  if (isMobileOff()) return;

  const FOLLOW = 0.3;
  const MAP = 280;
  const HALF = MAP / 2;
  const DISP_SCALE = 48;
  const THETA_E = 36;
  const HORIZON = 10.5;
  const PHOTON = HORIZON * 1.52;
  const DISK_OUT = 51;
  const PARTICLE_COUNT = 320;
  const SPEED = 0.55;

  let root = document.getElementById("page-root") || document.body;

  // Bake displacement kernel once.
  const kernel = document.createElement("canvas");
  kernel.width = MAP;
  kernel.height = MAP;
  const kctx = kernel.getContext("2d", { willReadFrequently: true });
  if (!kctx) return;

  const img = kctx.createImageData(MAP, MAP);
  const data = img.data;
  const thetaE2 = THETA_E * THETA_E;
  const horizonWarp = THETA_E * 0.34;

  for (let y = 0; y < MAP; y++) {
    for (let x = 0; x < MAP; x++) {
      const dx = x - HALF + 0.5;
      const dy = y - HALF + 0.5;
      const theta = Math.hypot(dx, dy);
      const i = (y * MAP + x) * 4;
      let dispX = 0;
      let dispY = 0;

      if (theta > horizonWarp && theta < HALF - 2) {
        const edge = 1 - Math.max(0, (theta - HALF * 0.72) / (HALF * 0.28));
        const pull = (thetaE2 / theta) * edge * edge;
        const inv = 1 / theta;
        dispX = -dx * inv * pull;
        dispY = -dy * inv * pull;
      } else if (theta <= horizonWarp) {
        dispX = -dx * 2.4;
        dispY = -dy * 2.4;
      }

      data[i] = Math.max(0, Math.min(255, Math.round(128 + (dispX / DISP_SCALE) * 255)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (dispY / DISP_SCALE) * 255)));
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  kctx.putImageData(img, 0, 0);

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText =
    "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  svg.innerHTML = `
    <defs>
      <filter id="cursor-grav-lens" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse"
        x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
        <feFlood flood-color="rgb(128,128,128)" result="neutral"/>
        <feImage href="${kernel.toDataURL("image/png")}" x="0" y="0" width="${MAP}" height="${MAP}"
          result="kernel" preserveAspectRatio="none"/>
        <feComposite in="kernel" in2="neutral" operator="over" result="map"/>
        <feDisplacementMap in="SourceGraphic" in2="map" scale="${DISP_SCALE}"
          xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
  `;
  document.body.appendChild(svg);

  const feImage = svg.querySelector("feImage");
  if (!feImage) return;

  const disc = document.createElement("div");
  disc.id = "cursor-blackhole-disc";
  disc.setAttribute("aria-hidden", "true");
  document.body.appendChild(disc);

  const fx = document.createElement("canvas");
  fx.id = "cursor-blackhole-fx";
  fx.setAttribute("aria-hidden", "true");
  for (const [k, v] of Object.entries({
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    "max-width": "none",
    "max-height": "none",
    margin: "0",
    "pointer-events": "none",
    "z-index": "2147483002",
  })) {
    fx.style.setProperty(k, v, "important");
  }
  document.body.appendChild(fx);
  const fxCtx = fx.getContext("2d");
  if (!fxCtx) return;

  const cursor = { x: -9999, y: -9999 };
  const hole = { x: -9999, y: -9999 };
  let pointerInside = false;
  let raf = 0;
  let enabled = false;
  let warpEl = null;
  let lastTs = 0;
  let vw = 0;
  let vh = 0;
  let dpr = 1;

  const loaderEl = () => document.querySelector(".page-loader");

  function spawnParticle() {
    const u = Math.pow(Math.random(), 1.35);
    return {
      angle: Math.random() * Math.PI * 2,
      radius: PHOTON * 1.02 + u * (DISK_OUT - PHOTON),
      thick: (Math.random() - 0.5) * 1.4,
      size: 0.25 + Math.random() * 0.55,
      bright: 0.35 + Math.random() * 0.65,
      spin: 0.85 + Math.random() * 0.35,
    };
  }

  const particles = Array.from({ length: PARTICLE_COUNT }, spawnParticle);

  // Front stays equatorial; far side wraps into photon-sphere arches.
  function projectDisk(angle, radius, thick) {
    const depth = Math.sin(angle);
    let x = Math.cos(angle) * radius;
    let y = depth * radius * 0.045 + thick * 0.35;

    const wrap = Math.max(0, depth);
    const w = wrap * wrap * (3 - 2 * wrap);
    if (w > 0.01) {
      const ringR =
        PHOTON *
        (0.96 + 0.18 * ((radius - PHOTON) / Math.max(1e-6, DISK_OUT - PHOTON)));
      x = x * (1 - w) + Math.cos(angle) * ringR * 1.18 * w;
      y = y * (1 - w) + Math.sin(angle) * ringR * w;
    }

    if (Math.hypot(x, y) < HORIZON * 1.05) return null;
    return {
      x,
      y,
      depth,
      facing: 0.4 + 0.6 * Math.max(0, -depth) + 0.35 * w,
    };
  }

  function resizeFx() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth;
    vh = window.innerHeight;
    fx.width = Math.max(1, Math.floor(vw * dpr));
    fx.height = Math.max(1, Math.floor(vh * dpr));
    fx.style.width = `${vw}px`;
    fx.style.height = `${vh}px`;
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function isLightTheme() {
    const mode = getComputedStyle(document.documentElement)
      .getPropertyValue("--color-mode")
      .replace(/["']/g, "")
      .trim();
    return mode !== "dark";
  }

  function syncDisc() {
    const r = HORIZON;
    const light = isLightTheme();
    disc.style.background = light ? "#f7f8fb" : "#050505";
    disc.style.boxShadow = light
      ? "0 0 0 1px rgba(40, 70, 120, 0.12), 0 0 14px 4px rgba(170, 200, 255, 0.45)"
      : "0 0 0 1px rgba(255, 255, 255, 0.1)";
    disc.style.width = `${r * 2}px`;
    disc.style.height = `${r * 2}px`;
    disc.style.transform = `translate(${hole.x - r}px, ${hole.y - r}px)`;
    document.documentElement.classList.toggle("cursor-whitehole", light && enabled);
  }

  function setWarpTarget(target) {
    if (warpEl === target) return;
    if (warpEl) warpEl.style.filter = "";
    root.style.filter = "";
    const loader = loaderEl();
    if (loader) loader.style.filter = "";
    if (target) target.style.filter = "url(#cursor-grav-lens)";
    warpEl = target;
  }

  function setLensEnabled(on, loading) {
    const want = !!on;
    const target = want ? (loading ? loaderEl() || root : root) : null;
    if (want === enabled && target === warpEl) return;

    document.documentElement.classList.toggle("cursor-blackhole-active", want);
    setWarpTarget(target);

    if (want) {
      disc.classList.add("is-on");
      fx.classList.add("is-on");
    } else {
      disc.classList.remove("is-on");
      fx.classList.remove("is-on");
      fxCtx.clearRect(0, 0, vw, vh);
      document.documentElement.classList.remove("cursor-whitehole");
    }
    enabled = want;
    if (want) syncDisc();
  }

  function placeKernel(target) {
    const el = target || root;
    const rect = el.getBoundingClientRect();
    feImage.setAttribute("x", String(hole.x - rect.left - HALF));
    feImage.setAttribute("y", String(hole.y - rect.top - HALF));
    syncDisc();
  }

  function drawParticles(dt) {
    fxCtx.clearRect(0, 0, vw, vh);
    if (!enabled) return;

    const light = isLightTheme();
    fxCtx.save();
    fxCtx.translate(hole.x, hole.y);

    // Soft emission halo for the white-hole core.
    if (light) {
      const glow = fxCtx.createRadialGradient(0, 0, HORIZON * 0.2, 0, 0, DISK_OUT * 0.85);
      glow.addColorStop(0, "rgba(255, 255, 255, 0.55)");
      glow.addColorStop(0.35, "rgba(190, 215, 255, 0.22)");
      glow.addColorStop(1, "rgba(190, 215, 255, 0)");
      fxCtx.beginPath();
      fxCtx.fillStyle = glow;
      fxCtx.arc(0, 0, DISK_OUT * 0.85, 0, Math.PI * 2);
      fxCtx.fill();
    }

    fxCtx.beginPath();
    fxCtx.strokeStyle = light
      ? "rgba(140, 180, 255, 0.55)"
      : "rgba(255, 244, 220, 0.55)";
    fxCtx.lineWidth = 1.1;
    fxCtx.arc(0, 0, PHOTON, 0, Math.PI * 2);
    fxCtx.stroke();

    const drawn = [];
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const kepler = Math.pow(PHOTON / Math.max(p.radius, PHOTON), 1.2);
      p.angle += SPEED * p.spin * kepler * dt;

      const hit = projectDisk(p.angle, p.radius, p.thick);
      if (!hit) continue;

      const near = 1 - (p.radius - PHOTON) / Math.max(1e-6, DISK_OUT - PHOTON);
      const alpha = (0.22 + near * 0.55) * hit.facing * p.bright;
      // Dark: warm Interstellar dust. Light: cool blue-white emission.
      const c = light ? 200 + near * 40 : 220 + near * 35;
      drawn.push({
        x: hit.x,
        y: hit.y,
        depth: hit.depth,
        alpha: light ? alpha * 0.9 : alpha,
        size: p.size * (0.75 + near * 0.5),
        r: light ? c * 0.78 : c,
        g: light ? c * 0.88 : c * 0.94,
        b: light ? c : c * 0.82,
      });
    }

    drawn.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < drawn.length; i++) {
      const p = drawn[i];
      if (p.alpha < 0.03) continue;
      fxCtx.beginPath();
      fxCtx.fillStyle = `rgba(${p.r | 0},${p.g | 0},${p.b | 0},${Math.min(0.85, p.alpha)})`;
      fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      fxCtx.fill();
    }
    fxCtx.restore();

    fxCtx.beginPath();
    fxCtx.strokeStyle = light ? "rgba(70, 110, 180, 0.22)" : "rgba(255,255,255,0.2)";
    fxCtx.lineWidth = 1;
    fxCtx.arc(hole.x, hole.y, HORIZON + 2, 0, Math.PI * 2);
    fxCtx.stroke();
    fxCtx.beginPath();
    fxCtx.fillStyle = light ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.14)";
    fxCtx.arc(hole.x, hole.y, 2, 0, Math.PI * 2);
    fxCtx.fill();
  }

  function frame(ts) {
    raf = 0;
    const t = ts || performance.now();
    const dt = Math.min(0.05, lastTs ? (t - lastTs) / 1000 : 0.016);
    lastTs = t;

    const loading =
      document.documentElement.classList.contains("is-page-loading") ||
      document.documentElement.classList.contains("is-page-revealing");

    hole.x += (cursor.x - hole.x) * FOLLOW;
    hole.y += (cursor.y - hole.y) * FOLLOW;

    const active = userEnabled && !isMobileOff() && pointerInside;
    setLensEnabled(active, loading);
    if (active) {
      placeKernel(loading ? loaderEl() || root : root);
      drawParticles(dt);
    }

    if (
      userEnabled &&
      (Math.abs(cursor.x - hole.x) > 0.3 ||
        Math.abs(cursor.y - hole.y) > 0.3 ||
        pointerInside)
    ) {
      raf = requestAnimationFrame(frame);
    } else {
      lastTs = 0;
    }
  }

  function kick() {
    if (!userEnabled || isMobileOff()) {
      setLensEnabled(false, false);
      return;
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function onViewportGateChange() {
    syncToggleUi();
    if (isMobileOff()) {
      setLensEnabled(false, false);
      return;
    }
    if (userEnabled) kick();
  }

  for (const mq of [mobileMq, coarseMq, noHoverMq, reducedMq]) {
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onViewportGateChange);
    } else if (typeof mq.addListener === "function") {
      mq.addListener(onViewportGateChange);
    }
  }

  resizeFx();
  window.addEventListener("resize", resizeFx, { passive: true });
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!userEnabled) return;
      pointerInside = true;
      cursor.x = e.clientX;
      cursor.y = e.clientY;
      if (hole.x < -1000) {
        hole.x = cursor.x;
        hole.y = cursor.y;
      }
      kick();
    },
    { passive: true }
  );
  window.addEventListener("mouseout", (e) => {
    if (e.relatedTarget != null) return;
    pointerInside = false;
    setLensEnabled(false, false);
  });
  window.addEventListener(
    "scroll",
    () => {
      if (pointerInside && userEnabled) kick();
    },
    { passive: true }
  );
  document.addEventListener("blog:navigated", () => {
    const next = document.getElementById("page-root");
    if (next && next !== root) {
      if (warpEl === root) warpEl = null;
      root.style.filter = "";
      root = next;
    }
    if (userEnabled) kick();
  });
  window.addEventListener("blog:blackhole-toggle", () => {
    if (userEnabled) kick();
    else setLensEnabled(false, false);
  });

  // Theme toggle flips data-mode; refresh palette (black hole ↔ white hole).
  const themeObserver = new MutationObserver(() => {
    if (enabled) {
      syncDisc();
      kick();
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-mode", "data-systemmode", "style", "class"],
  });
  const colorSchemeMq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSchemeChange = () => {
    if (enabled) {
      syncDisc();
      kick();
    }
  };
  if (typeof colorSchemeMq.addEventListener === "function") {
    colorSchemeMq.addEventListener("change", onSchemeChange);
  } else if (typeof colorSchemeMq.addListener === "function") {
    colorSchemeMq.addListener(onSchemeChange);
  }
})();

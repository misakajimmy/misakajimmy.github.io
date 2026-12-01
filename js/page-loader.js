(() => {
  const MotionAPI = window.Motion;
  const VGPU = window.PageLoaderVGPU;
  if (!MotionAPI || typeof MotionAPI.animate !== "function") return;

  const { animate } = MotionAPI;
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FLAG = "blog:page-loader:pending";
  const bar = document.querySelector(".page-loader__bar-fill");
  const overlay = document.querySelector(".page-loader");
  const spinner = document.querySelector(".page-loader__spinner");
  const canvas = document.querySelector(".page-loader__canvas");
  if (!bar || !overlay) return;

  let navLock = false;
  let progressAnim = null;
  let spinnerAnim = null;
  let vgpuController = null;
  let vgpuWarmup = null;

  function covering() {
    return (
      overlay.classList.contains("is-visible") ||
      document.documentElement.classList.contains("is-page-loading") ||
      document.documentElement.classList.contains("is-page-revealing")
    );
  }

  function pageBg() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    return raw || (document.documentElement.classList.contains("dark") ? "#0f1418" : "#f7f7f8");
  }

  function setProgress(value) {
    if (progressAnim) progressAnim.stop();
    progressAnim = animate(
      bar,
      { scaleX: value },
      REDUCED
        ? { type: "tween", duration: 0.22 }
        : { type: "spring", duration: 1.15, bounce: 0 }
    );
    return progressAnim;
  }

  function startCssSpinner() {
    if (!spinner || REDUCED || overlay.classList.contains("has-vgpu")) return;
    if (spinnerAnim) spinnerAnim.stop();
    spinnerAnim = animate(
      spinner,
      { rotate: 360 },
      { duration: 1.1, repeat: Infinity, ease: "linear" }
    );
    spinner.classList.add("is-active");
  }

  function stopCssSpinner() {
    if (spinnerAnim) {
      spinnerAnim.stop();
      spinnerAnim = null;
    }
    spinner?.classList.remove("is-active");
  }

  function enterWarmingShell() {
    if (covering()) {
      overlay.hidden = false;
      return;
    }
    overlay.hidden = false;
    overlay.classList.add("is-warming");
    overlay.classList.remove("is-visible");
    overlay.style.opacity = "";
    overlay.style.background = "";
    overlay.setAttribute("aria-hidden", "true");
  }

  async function ensureVgpuWarm() {
    if (REDUCED || !VGPU?.supported || !canvas) return null;
    if (vgpuController?.isReady) return vgpuController;
    if (vgpuWarmup) return vgpuWarmup;

    if (!covering()) enterWarmingShell();
    else {
      overlay.hidden = false;
      overlay.classList.remove("is-warming");
    }

    vgpuWarmup = (async () => {
      try {
        vgpuController = VGPU.create(canvas);
        await vgpuController.warmup();
        overlay.classList.add("has-vgpu");
        stopCssSpinner();
        if (covering()) {
          overlay.classList.add("is-visible");
          overlay.classList.remove("is-warming");
          syncCanvasSurface();
        }
        return vgpuController;
      } catch (err) {
        console.warn("[page-loader] WebGPU warmup failed, using CSS spinner", err);
        vgpuController = null;
        return null;
      } finally {
        vgpuWarmup = null;
      }
    })();

    return vgpuWarmup;
  }

  function syncCanvasSurface() {
    if (!canvas) return;
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.maxWidth = "none";
    canvas.style.maxHeight = "none";
    canvas.style.display = "block";
    canvas.style.margin = "0";
    const stage = overlay.querySelector(".page-loader__stage");
    const w = Math.max(1, Math.round(stage?.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(stage?.clientHeight || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    void overlay.offsetWidth;
    window.dispatchEvent(new Event("resize"));
  }

  function showOverlay({ resetBar = true } = {}) {
    overlay.hidden = false;
    overlay.classList.add("is-visible");
    overlay.classList.remove("is-warming");
    overlay.style.opacity = "1";
    overlay.style.background = "";
    overlay.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("is-page-loading");
    document.documentElement.classList.remove("is-page-revealing");
    syncCanvasSurface();

    if (resetBar) {
      bar.style.transformOrigin = "0% 50%";
      bar.style.transform = "scaleX(0.08)";
    }
    if (overlay.classList.contains("has-vgpu")) {
      stopCssSpinner();
    } else {
      startCssSpinner();
    }
  }

  async function whenFullyLoaded() {
    const waitLoad =
      document.readyState === "complete"
        ? Promise.resolve()
        : new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));

    const waitFonts =
      document.fonts && document.fonts.ready
        ? document.fonts.ready.catch(() => {})
        : Promise.resolve();

    await Promise.all([waitLoad, waitFonts]);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
  }

  async function fadeOverlayAway() {
    try {
      await setProgress(1)?.finished;
    } catch (_) {
      /* cancelled */
    }

    const stage = overlay.querySelector(".page-loader__stage");
    const bg = pageBg();

    // 1) Keep overlay fully opaque, unlock page paint underneath.
    overlay.classList.add("is-visible");
    overlay.style.opacity = "1";
    overlay.style.background = bg;
    if (stage) stage.style.background = bg;
    document.documentElement.classList.add("is-page-revealing");
    document.documentElement.classList.remove("is-page-loading");

    // 2) Hold the cover briefly so the orbit can be read, then paint underneath.
    await nextFrame();
    await nextFrame();
    await new Promise((resolve) => setTimeout(resolve, REDUCED ? 80 : 420));

    // 3) Crossfade the cover away — page is already there, so no pop.
    if (!REDUCED) {
      try {
        await animate(
          overlay,
          { opacity: 0 },
          { duration: 0.72, ease: [0.33, 0, 0.2, 1] }
        ).finished;
      } catch (_) {
        /* cancelled */
      }
    } else {
      overlay.style.opacity = "0";
    }

    stopCssSpinner();
    overlay.style.opacity = "0";
    overlay.classList.remove("is-visible");
    overlay.classList.add("is-warming");
    overlay.setAttribute("aria-hidden", "true");
    if (stage) stage.style.background = "";
    overlay.style.background = "";
    bar.style.transform = "scaleX(0)";
    document.documentElement.classList.remove("is-page-revealing");
  }

  async function boot() {
    const pending =
      document.documentElement.classList.contains("is-page-loading") ||
      sessionStorage.getItem(FLAG) === "1";
    sessionStorage.removeItem(FLAG);

    if (pending) {
      showOverlay({ resetBar: false });
      const shownAt = performance.now();
      let crawlValue = 0.58;
      setProgress(crawlValue);

      const crawl = window.setInterval(() => {
        crawlValue = Math.min(0.88, crawlValue + 0.018);
        setProgress(crawlValue);
      }, 420);

      const warmPromise = ensureVgpuWarm();
      await Promise.all([whenFullyLoaded(), warmPromise?.catch(() => null)]);
      window.clearInterval(crawl);

      // Keep the animation on screen long enough to feel intentional.
      const minShowMs = REDUCED ? 180 : 900;
      const remaining = minShowMs - (performance.now() - shownAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }

      await fadeOverlayAway();
      return;
    }

    document.documentElement.classList.remove("is-page-loading", "is-page-revealing");
    ensureVgpuWarm()?.catch(() => {});
  }

  function sameOriginNav(anchor) {
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return false;
    if (anchor.getAttribute("href")?.startsWith("#")) return false;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return false;
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function paintThen(fn) {
    requestAnimationFrame(() => {
      requestAnimationFrame(fn);
    });
  }

  document.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest?.("a[href]");
      if (!sameOriginNav(anchor) || navLock) return;

      event.preventDefault();
      navLock = true;
      sessionStorage.setItem(FLAG, "1");
      showOverlay({ resetBar: true });
      setProgress(0.2);
      ensureVgpuWarm();

      const href = anchor.href;
      window.setTimeout(() => setProgress(0.4), 160);
      window.setTimeout(() => setProgress(0.58), 360);
      paintThen(() => {
        window.setTimeout(() => {
          window.location.href = href;
        }, REDUCED ? 20 : 220);
      });
    },
    true
  );

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      sessionStorage.removeItem(FLAG);
      stopCssSpinner();
      document.documentElement.classList.remove("is-page-loading", "is-page-revealing");
      overlay.classList.remove("is-visible");
      enterWarmingShell();
      navLock = false;
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

(() => {
  const MotionAPI = window.Motion;
  const VGPU = window.PageLoaderVGPU;
  if (!MotionAPI || typeof MotionAPI.animate !== "function") return;

  const { animate } = MotionAPI;
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FLAG = "blog:page-loader:pending";
  const FADE_EASE = [0.33, 0, 0.2, 1];
  const FADE_IN_MS = REDUCED ? 0.12 : 0.5;
  const FADE_OUT_MS = REDUCED ? 0.12 : 0.65;
  const MIN_SHOW_MS = REDUCED ? 180 : 750;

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

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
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

  function armOverlayShell({ resetBar = true } = {}) {
    overlay.hidden = false;
    overlay.classList.add("is-visible");
    overlay.classList.remove("is-warming");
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

  async function fadeOverlayIn({ resetBar = true } = {}) {
    armOverlayShell({ resetBar });
    overlay.style.opacity = "0";
    await nextFrame();

    if (REDUCED) {
      overlay.style.opacity = "1";
      return;
    }

    try {
      await animate(
        overlay,
        { opacity: 1 },
        { duration: FADE_IN_MS, ease: FADE_EASE }
      ).finished;
    } catch (_) {
      overlay.style.opacity = "1";
    }
  }

  async function fadeOverlayAway() {
    try {
      await setProgress(1)?.finished;
    } catch (_) {
      /* cancelled */
    }

    const stage = overlay.querySelector(".page-loader__stage");
    const bg = pageBg();

    overlay.classList.add("is-visible");
    overlay.style.opacity = "1";
    overlay.style.background = bg;
    if (stage) stage.style.background = bg;
    document.documentElement.classList.add("is-page-revealing");
    document.documentElement.classList.remove("is-page-loading");

    await nextFrame();
    await nextFrame();

    if (!REDUCED) {
      try {
        await animate(
          overlay,
          { opacity: 0 },
          { duration: FADE_OUT_MS, ease: FADE_EASE }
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

  function runScripts(root) {
    const scripts = [...root.querySelectorAll("script")];
    for (const old of scripts) {
      const script = document.createElement("script");
      for (const attr of old.attributes) {
        script.setAttribute(attr.name, attr.value);
      }
      if (old.textContent) script.textContent = old.textContent;
      old.replaceWith(script);
    }
  }

  function applyDocumentMeta(doc) {
    const nextTitle = doc.querySelector("title")?.textContent;
    if (nextTitle) document.title = nextTitle;

    // User lighting mode lives in localStorage + data-mode; never take server HTML's value.
    const preservedMode = document.documentElement.getAttribute("data-mode");
    const preservedSystemMode = document.documentElement.dataset.systemmode;

    const nextHtml = doc.documentElement;
    if (nextHtml) {
      // Keep loader-related classes owned by this script.
      const keep = new Set(
        [...document.documentElement.classList].filter(
          (c) =>
            c === "is-page-loading" ||
            c === "is-page-revealing" ||
            c === "has-motion-sidebar"
        )
      );
      document.documentElement.className = nextHtml.className;
      keep.forEach((c) => document.documentElement.classList.add(c));

      const lang = nextHtml.getAttribute("lang");
      if (lang) document.documentElement.setAttribute("lang", lang);
    }

    if (preservedMode) {
      document.documentElement.setAttribute("data-mode", preservedMode);
    } else {
      document.documentElement.removeAttribute("data-mode");
    }
    if (preservedSystemMode) {
      document.documentElement.dataset.systemmode = preservedSystemMode;
    }

    const nextBody = doc.body;
    if (nextBody) {
      document.body.className = nextBody.className;
    }
  }

  function restoreColorMode() {
    if (typeof window.setUserColorMode === "function") {
      try {
        window.setUserColorMode();
        return;
      } catch (_) {
        /* fall through */
      }
    }
    // Theme bundle may keep setUserColorMode as a non-window binding; re-read storage.
    try {
      const title = (document.title.split("|").pop() || "site")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-");
      // Compose uses `{{ replace (lower site.Title) " " "-" }}-color-mode`
      const keys = Object.keys(localStorage).filter((k) => k.endsWith("-color-mode"));
      const stored =
        keys.map((k) => localStorage.getItem(k)).find(Boolean) ||
        localStorage.getItem(`${title}-color-mode`);
      if (stored === "dark" || stored === "light") {
        document.documentElement.setAttribute("data-mode", stored);
      }
    } catch (_) {
      /* ignore */
    }
  }

  function localDevHost(hostname) {
    return hostname === "localhost" || hostname === "127.0.0.1";
  }

  function sameSiteUrl(url) {
    if (url.origin === window.location.origin) return true;
    return (
      localDevHost(url.hostname) &&
      localDevHost(window.location.hostname) &&
      url.port === window.location.port
    );
  }

  function canonicalizeUrl(href) {
    const url = new URL(href, window.location.href);
    // Keep browsing origin (127.0.0.1 vs localhost) so fetch/cookies stay same-site.
    return `${window.location.origin}${url.pathname}${url.search}${url.hash}`;
  }

  function syncStylesheets(doc) {
    const abs = (href) => new URL(href, window.location.href).href;
    const nextHrefs = new Set(
      [...doc.querySelectorAll('link[rel="stylesheet"]')]
        .map((link) => link.getAttribute("href"))
        .filter(Boolean)
        .map(abs)
    );

    // Drop page-scoped sheets that the next document no longer needs.
    [...document.querySelectorAll('link[rel="stylesheet"]')].forEach((link) => {
      const href = link.href;
      if (href.includes("/css/styles.") || href.includes("/css/site.css")) return;
      // Keep sheets that will arrive inside #page-root; only manage head copies.
      if (link.closest("#page-root")) return;
      if (!nextHrefs.has(href)) link.remove();
    });

    const current = new Set(
      [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.href)
    );

    // Head-only: body/page-root sheets travel with the swapped root.
    doc.head.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
      const raw = link.getAttribute("href");
      if (!raw) return;
      const href = abs(raw);
      if (current.has(href)) return;
      document.head.appendChild(link.cloneNode(true));
      current.add(href);
    });
  }

  function rewriteDevAbsoluteLinks(root) {
    root.querySelectorAll("a[href]").forEach((anchor) => {
      const raw = anchor.getAttribute("href");
      if (!raw || raw.startsWith("#") || raw.startsWith("/")) return;
      try {
        const url = new URL(raw, window.location.href);
        if (!localDevHost(url.hostname)) return;
        if (url.port && url.port !== window.location.port) return;
        anchor.setAttribute("href", `${url.pathname}${url.search}${url.hash}`);
      } catch (_) {
        /* ignore bad href */
      }
    });
  }

  function markInlineCodeTags() {
    document.querySelectorAll("code").forEach((code) => {
      if (!code.className && code.children.length === 0) {
        code.classList.add("noClass");
      }
    });
  }

  function makeTablesResponsiveSafe() {
    document.querySelectorAll("table").forEach((table) => {
      if (table.closest(".scrollable")) return;
      const wrap = document.createElement("div");
      wrap.className = "scrollable";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function rehydrateTheme() {
    restoreColorMode();
    markInlineCodeTags();
    makeTablesResponsiveSafe();

    try {
      if (typeof window.customizeSidebar === "function") window.customizeSidebar();
    } catch (_) {
      /* optional */
    }
    try {
      if (typeof window.markExternalLinks === "function") window.markExternalLinks();
    } catch (_) {
      /* optional */
    }
    try {
      if (typeof window.featureHeading === "function") window.featureHeading();
    } catch (_) {
      /* optional */
    }
    try {
      if (typeof window.lazyLoadMedia === "function") {
        window.lazyLoadMedia(["iframe", "img"]);
      }
    } catch (_) {
      /* optional */
    }
    try {
      if (typeof window.pickModePicture === "function") {
        window.pickModePicture(document.documentElement.dataset.mode);
      }
    } catch (_) {
      /* optional */
    }
  }

  async function softNavigate(url, { push = true } = {}) {
    const shownAt = performance.now();
    let crawlValue = 0.18;
    setProgress(crawlValue);
    let crawl = 0;

    try {
      crawl = window.setInterval(() => {
        crawlValue = Math.min(0.86, crawlValue + 0.02);
        setProgress(crawlValue);
      }, 380);

      const warmPromise = ensureVgpuWarm();
      // Fetch during fade-in; only swap DOM after the cover is fully opaque.
      const htmlPromise = fetch(url, {
        headers: { Accept: "text/html" },
        credentials: "same-origin",
      }).then(async (response) => {
        if (!response.ok) throw new Error(`soft-nav fetch failed: ${response.status}`);
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("text/html")) throw new Error("soft-nav non-html response");
        return response.text();
      });

      await fadeOverlayIn({ resetBar: true });
      setProgress(0.42);

      const html = await htmlPromise;
      const doc = new DOMParser().parseFromString(html, "text/html");
      const nextRoot = doc.querySelector("#page-root");
      const currentRoot = document.querySelector("#page-root");
      if (!nextRoot || !currentRoot) throw new Error("soft-nav missing #page-root");

      applyDocumentMeta(doc);
      syncStylesheets(doc);
      rewriteDevAbsoluteLinks(nextRoot);
      currentRoot.replaceWith(nextRoot);
      runScripts(nextRoot);
      rehydrateTheme();

      const canonical = canonicalizeUrl(url);
      if (push) history.pushState({ softNav: true }, "", canonical);
      window.scrollTo(0, 0);
      document.dispatchEvent(
        new CustomEvent("blog:navigated", { detail: { url: canonical } })
      );
      // Theme helpers that inspect layout after paint.
      requestAnimationFrame(() => {
        rehydrateTheme();
        document.dispatchEvent(
          new CustomEvent("blog:navigated", {
            detail: { url: canonical, phase: "paint" },
          })
        );
      });

      await warmPromise?.catch(() => null);
      setProgress(0.9);

      window.clearInterval(crawl);
      crawl = 0;

      const remaining = MIN_SHOW_MS - (performance.now() - shownAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }

      await fadeOverlayAway();
    } catch (err) {
      if (crawl) window.clearInterval(crawl);
      console.warn("[page-loader] soft-nav failed, hard navigating", err);
      sessionStorage.setItem(FLAG, "1");
      window.location.href = url;
    } finally {
      navLock = false;
    }
  }

  function hardNavigate(url) {
    sessionStorage.setItem(FLAG, "1");
    armOverlayShell({ resetBar: true });
    overlay.style.opacity = "1";
    setProgress(0.25);
    ensureVgpuWarm();
    window.setTimeout(() => setProgress(0.5), 160);
    window.setTimeout(() => setProgress(0.68), 360);
    window.setTimeout(() => {
      window.location.href = url;
    }, REDUCED ? 40 : 220);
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
    await nextFrame();
    await nextFrame();
  }

  async function boot() {
    const pending =
      document.documentElement.classList.contains("is-page-loading") ||
      sessionStorage.getItem(FLAG) === "1";
    sessionStorage.removeItem(FLAG);

    if (pending) {
      // Hard-nav fallback landing: cover already up from early head script.
      armOverlayShell({ resetBar: false });
      overlay.style.opacity = "1";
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

      const remaining = MIN_SHOW_MS - (performance.now() - shownAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }

      await fadeOverlayAway();
      return;
    }

    document.documentElement.classList.remove("is-page-loading", "is-page-revealing");
    const root = document.querySelector("#page-root");
    if (root) rewriteDevAbsoluteLinks(root);
    ensureVgpuWarm()?.catch(() => {});
  }

  function sameOriginNav(anchor) {
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return false;
    if (anchor.getAttribute("href")?.startsWith("#")) return false;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (!sameSiteUrl(url)) return false;
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  document.addEventListener(
    "click",
    (event) => {
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest?.("a[href]");
      if (!sameOriginNav(anchor) || navLock) return;

      event.preventDefault();
      event.stopPropagation();
      navLock = true;
      const href = canonicalizeUrl(anchor.href);
      softNavigate(href, { push: true }).catch((err) => {
        console.warn("[page-loader] soft-nav error", err);
        hardNavigate(href);
      });
    },
    true
  );

  window.addEventListener("popstate", () => {
    if (navLock) return;
    navLock = true;
    softNavigate(window.location.href, { push: false }).catch((err) => {
      console.warn("[page-loader] popstate soft-nav error", err);
      hardNavigate(window.location.href);
    });
  });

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

  if (!history.state) {
    history.replaceState({ softNav: true }, "", window.location.href);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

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

  function canUseVgpu() {
    return !REDUCED && Boolean(window.PageLoaderVGPU?.supported) && Boolean(canvas);
  }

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
  let scrollLocked = false;
  let prevHtmlOverflow = "";
  let prevBodyOverflow = "";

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

  function lockScroll() {
    if (scrollLocked) return;
    scrollLocked = true;
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.documentElement.classList.add("is-page-scroll-locked");
  }

  function unlockScroll() {
    if (!scrollLocked) return;
    scrollLocked = false;
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
    document.documentElement.classList.remove("is-page-scroll-locked");
  }

  function enterWarmingShell() {
    if (!canUseVgpu()) {
      if (!covering()) {
        overlay.hidden = true;
        overlay.classList.remove("is-warming", "is-visible");
        overlay.setAttribute("aria-hidden", "true");
      }
      return;
    }
    if (covering()) {
      overlay.hidden = false;
      return;
    }
    overlay.hidden = false;
    overlay.classList.add("is-warming");
    overlay.classList.remove("is-visible");
    overlay.style.opacity = "0";
    overlay.style.background = "";
    overlay.setAttribute("aria-hidden", "true");
    syncCanvasSurface();
  }

  function viewportSize() {
    const stage = overlay.querySelector(".page-loader__stage");
    const vv = window.visualViewport;
    const w = Math.max(
      1,
      Math.round(stage?.clientWidth || vv?.width || window.innerWidth || 1)
    );
    const h = Math.max(
      1,
      Math.round(stage?.clientHeight || vv?.height || window.innerHeight || 1)
    );
    return { w, h };
  }

  function syncCanvasSurface() {
    if (!canvas) return;
    // Measure after fullscreen layout — warming shell is 320×180 and must not
    // be CSS-stretched into a portrait viewport (that looks vertically squashed).
    void overlay.offsetWidth;
    const { w, h } = viewportSize();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);

    canvas.style.position = "absolute";
    canvas.style.inset = "auto";
    canvas.style.left = "0";
    canvas.style.top = "0";
    canvas.style.right = "auto";
    canvas.style.bottom = "auto";
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.style.maxWidth = "none";
    canvas.style.maxHeight = "none";
    canvas.style.display = "block";
    canvas.style.margin = "0";

    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    void overlay.offsetWidth;
    window.dispatchEvent(new Event("resize"));
  }

  async function ensureVgpuWarm() {
    if (!canUseVgpu() || !VGPU) return null;
    if (vgpuController?.isReady) return vgpuController;
    if (vgpuWarmup) return vgpuWarmup;

    if (!covering()) enterWarmingShell();
    else {
      overlay.hidden = false;
      overlay.classList.remove("is-warming");
      syncCanvasSurface();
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
    lockScroll();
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
    syncCanvasSurface();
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
    if (canUseVgpu()) {
      overlay.classList.add("is-warming");
      syncCanvasSurface();
    } else {
      overlay.classList.remove("is-warming");
      overlay.hidden = true;
    }
    overlay.setAttribute("aria-hidden", "true");
    if (stage) stage.style.background = "";
    overlay.style.background = "";
    bar.style.transform = "scaleX(0)";
    document.documentElement.classList.remove("is-page-revealing");
    unlockScroll();
  }

  function isPureGlobalAssignments(code) {
    const body = String(code || "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1")
      .trim();
    if (!body) return false;
    // Theme i18n: only top-level const/let/var assignments, no functions.
    if (/\bfunction\b|\bclass\b|=>/.test(body)) return false;
    return /^(?:const|let|var)\s+[\w$]+\s*=/.test(body);
  }

  function applyGlobalAssignments(code) {
    const re = /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;]+);?/gm;
    let match;
    while ((match = re.exec(code))) {
      try {
        // eslint-disable-next-line no-new-func
        window[match[1]] = Function(`"use strict"; return (${match[2]});`)();
      } catch (_) {
        /* ignore bad RHS */
      }
    }
  }

  function runScripts(root) {
    const scripts = [...root.querySelectorAll("script")];
    for (const old of scripts) {
      const type = (old.getAttribute("type") || "").trim().toLowerCase();
      if (
        type === "application/ld+json" ||
        type === "application/json" ||
        type === "importmap"
      ) {
        continue;
      }

      const isModule = type === "module" || type.endsWith("module");
      const code = old.textContent || "";

      // i18n globals already declared on first paint — never redeclare const/let.
      if (!old.src && !isModule && isPureGlobalAssignments(code)) {
        applyGlobalAssignments(code);
        old.remove();
        continue;
      }

      const script = document.createElement("script");
      for (const attr of old.attributes) {
        script.setAttribute(attr.name, attr.value);
      }
      if (code) script.textContent = code;

      try {
        old.replaceWith(script);
      } catch (err) {
        console.warn("[page-loader] script re-exec failed", err);
        old.remove();
      }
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

  function normalizeSameSiteLinks(root, pageUrl) {
    // Resolve hrefs against the page they were authored for (fetched URL), then
    // store root-relative paths. Prevents `docs/foo` on /docs/bar/ becoming
    // /docs/bar/docs/foo after soft-nav.
    const base = new URL(pageUrl, window.location.href);
    root.querySelectorAll("a[href]").forEach((anchor) => {
      const raw = anchor.getAttribute("href");
      if (!raw || raw.startsWith("#") || raw.startsWith("mailto:") || raw.startsWith("tel:")) {
        return;
      }
      try {
        const url = new URL(raw, base);
        if (!sameSiteUrl(url)) return;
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
      const canonical = canonicalizeUrl(url);
      normalizeSameSiteLinks(nextRoot, canonical);
      currentRoot.replaceWith(nextRoot);
      try {
        runScripts(nextRoot);
      } catch (scriptErr) {
        console.warn("[page-loader] runScripts failed", scriptErr);
      }
      try {
        rehydrateTheme();
      } catch (themeErr) {
        console.warn("[page-loader] rehydrateTheme failed", themeErr);
      }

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
      unlockScroll();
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
    unlockScroll();
    const root = document.querySelector("#page-root");
    if (root) normalizeSameSiteLinks(root, window.location.href);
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
      if (!sameOriginNav(anchor)) return;

      // Always cancel the native navigation for same-origin hops. If a soft-nav
      // is already running, ignore the click instead of falling through to a
      // full reload (which previously happened when navLock short-circuited).
      event.preventDefault();
      event.stopPropagation();
      if (navLock) return;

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
      unlockScroll();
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

(() => {
  const MotionAPI = window.Motion;
  if (!MotionAPI || typeof MotionAPI.animate !== "function") return;

  const { animate } = MotionAPI;
  const OPEN_WIDTH = "14rem";
  const SPRING = { type: "spring", duration: 0.62, bounce: 0.38 };
  const CHEVRON_SPRING = { type: "spring", duration: 0.55, bounce: 0.5 };
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DESKTOP_MQ = window.matchMedia("(min-width: 42rem)");
  const tween = { type: "tween", duration: REDUCED ? 0 : 0.28, ease: "easeOut" };

  let teardown = null;

  function siteTitle() {
    return document.title.split("|").pop()?.trim() || "site";
  }

  function storageKey() {
    return `${siteTitle()}-sidebar-collapsed`;
  }

  function clearAsideInline(aside) {
    if (!aside) return;
    aside.style.width = "";
    aside.style.opacity = "";
    aside.style.paddingLeft = "";
    aside.style.paddingRight = "";
    aside.style.margin = "";
    aside.style.visibility = "";
    aside.style.pointerEvents = "";
  }

  function clearCollapseClasses() {
    const aside = document.querySelector(".docs-layout .aside");
    const grid = document.querySelector(".docs-layout .grid-auto");
    const main =
      document.querySelector(".docs-layout .main") ||
      document.querySelector(".docs-layout main.content");
    aside?.classList.remove("collapsed");
    grid?.classList.remove("sidebar-collapsed");
    main?.classList.remove("sidebar-collapsed");
    clearAsideInline(aside);
    document.documentElement.classList.remove("has-motion-sidebar");
  }

  function bindDesktop() {
    const aside = document.querySelector(".docs-layout .aside");
    const grid = document.querySelector(".docs-layout .grid-auto");
    const main =
      document.querySelector(".docs-layout .main") ||
      document.querySelector(".docs-layout main.content");
    const toggle = document.querySelector(".aside_collapse_toggle");
    if (!aside || !grid || !toggle) {
      document.documentElement.classList.remove("has-motion-sidebar");
      return null;
    }

    document.documentElement.classList.add("has-motion-sidebar");

    // Drop theme click handlers so Motion owns the interaction.
    const button = toggle.cloneNode(true);
    toggle.replaceWith(button);

    const chevron = button.querySelector(".aside_collapse_chevron") || button.querySelector("svg");
    let collapsed = localStorage.getItem(storageKey()) === "true";
    let busy = null;
    let disposed = false;

    const applyClasses = (next) => {
      aside.classList.toggle("collapsed", next);
      grid.classList.toggle("sidebar-collapsed", next);
      if (main) main.classList.toggle("sidebar-collapsed", next);
    };

    const setInstant = (next) => {
      aside.style.width = next ? "0px" : OPEN_WIDTH;
      aside.style.opacity = next ? "0" : "1";
      aside.style.paddingLeft = next ? "0px" : "";
      aside.style.paddingRight = next ? "0px" : "";
      aside.style.margin = next ? "0px" : "";
      aside.style.visibility = next ? "hidden" : "visible";
      if (chevron) {
        chevron.style.transform = next ? "rotate(180deg)" : "rotate(0deg)";
      }
      applyClasses(next);
    };

    const setAnimated = async (next) => {
      if (disposed) return;
      if (busy) busy.stop();
      applyClasses(next);

      const opts = REDUCED ? tween : SPRING;
      const chevronOpts = REDUCED ? tween : CHEVRON_SPRING;

      aside.style.visibility = "visible";
      aside.style.pointerEvents = next ? "none" : "auto";

      busy = animate(
        aside,
        {
          width: next ? 0 : OPEN_WIDTH,
          opacity: next ? 0 : 1,
        },
        opts
      );

      if (chevron) {
        animate(chevron, { rotate: next ? 180 : 0 }, chevronOpts);
      }

      try {
        await busy.finished;
      } catch (_) {
        /* cancelled */
      }

      if (disposed) return;
      if (next) {
        aside.style.visibility = "hidden";
      }
      busy = null;
    };

    setInstant(collapsed);

    const onClick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      collapsed = !collapsed;
      localStorage.setItem(storageKey(), collapsed ? "true" : "false");
      setAnimated(collapsed);
    };

    const onEnter = () => {
      if (REDUCED || !chevron) return;
      const base = collapsed ? 180 : 0;
      animate(chevron, { scale: 1.2, rotate: base }, { type: "spring", duration: 0.35, bounce: 0.55 });
    };

    const onLeave = () => {
      if (REDUCED || !chevron) return;
      const base = collapsed ? 180 : 0;
      animate(chevron, { scale: 1, rotate: base }, { type: "spring", duration: 0.4, bounce: 0.35 });
    };

    button.addEventListener("click", onClick);
    button.addEventListener("mouseenter", onEnter, { passive: true });
    button.addEventListener("mouseleave", onLeave, { passive: true });

    return () => {
      disposed = true;
      if (busy) {
        try {
          busy.stop();
        } catch (_) {
          /* ignore */
        }
        busy = null;
      }
      button.removeEventListener("click", onClick);
      button.removeEventListener("mouseenter", onEnter);
      button.removeEventListener("mouseleave", onLeave);
      if (chevron) chevron.style.transform = "";
      clearAsideInline(aside);
      document.documentElement.classList.remove("has-motion-sidebar");
      // Keep collapsed classes for desktop localStorage restore on next bind;
      // mobile path clears them separately so the accordion stays usable.
    };
  }

  function sync() {
    if (typeof teardown === "function") {
      teardown();
      teardown = null;
    }

    if (!DESKTOP_MQ.matches) {
      // Mobile: never leave spring inline width / collapsed-hidden state.
      clearCollapseClasses();
      return;
    }

    teardown = bindDesktop();
  }

  function syncSoon() {
    requestAnimationFrame(() => {
      sync();
      // Soft-nav DOM can settle a frame later (toc/collapse controls).
      window.setTimeout(sync, 40);
    });
  }

  if (typeof DESKTOP_MQ.addEventListener === "function") {
    DESKTOP_MQ.addEventListener("change", syncSoon);
  } else if (typeof DESKTOP_MQ.addListener === "function") {
    DESKTOP_MQ.addListener(syncSoon);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncSoon, { once: true });
  } else {
    window.addEventListener("load", syncSoon, { once: true });
  }

  document.addEventListener("blog:navigated", syncSoon);
})();

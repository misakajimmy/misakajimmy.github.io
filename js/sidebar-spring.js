(() => {
  const MotionAPI = window.Motion;
  if (!MotionAPI || typeof MotionAPI.animate !== "function") return;

  const { animate } = MotionAPI;
  const OPEN_WIDTH = "14rem";
  const SPRING = { type: "spring", duration: 0.62, bounce: 0.38 };
  const CHEVRON_SPRING = { type: "spring", duration: 0.55, bounce: 0.5 };
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tween = { type: "tween", duration: REDUCED ? 0 : 0.28, ease: "easeOut" };

  function siteTitle() {
    return document.title.split("|").pop()?.trim() || "site";
  }

  function storageKey() {
    return `${siteTitle()}-sidebar-collapsed`;
  }

  function bind() {
    const aside = document.querySelector(".docs-layout .aside");
    const grid = document.querySelector(".docs-layout .grid-auto");
    const main =
      document.querySelector(".docs-layout .main") ||
      document.querySelector(".docs-layout main.content");
    const toggle = document.querySelector(".aside_collapse_toggle");
    if (!aside || !grid || !toggle) {
      document.documentElement.classList.remove("has-motion-sidebar");
      return;
    }

    document.documentElement.classList.add("has-motion-sidebar");

    // Drop theme click handlers so Motion owns the interaction.
    const button = toggle.cloneNode(true);
    toggle.replaceWith(button);

    const chevron = button.querySelector(".aside_collapse_chevron") || button.querySelector("svg");
    let collapsed = localStorage.getItem(storageKey()) === "true";
    let busy = null;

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

      if (next) {
        aside.style.visibility = "hidden";
      }
      busy = null;
    };

    setInstant(collapsed);

    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      collapsed = !collapsed;
      localStorage.setItem(storageKey(), collapsed ? "true" : "false");
      setAnimated(collapsed);
    });

    button.addEventListener(
      "mouseenter",
      () => {
        if (REDUCED || !chevron) return;
        const base = collapsed ? 180 : 0;
        animate(chevron, { scale: 1.2, rotate: base }, { type: "spring", duration: 0.35, bounce: 0.55 });
      },
      { passive: true }
    );

    button.addEventListener(
      "mouseleave",
      () => {
        if (REDUCED || !chevron) return;
        const base = collapsed ? 180 : 0;
        animate(chevron, { scale: 1, rotate: base }, { type: "spring", duration: 0.4, bounce: 0.35 });
      },
      { passive: true }
    );
  }

  function bindSoon() {
    requestAnimationFrame(() => {
      bind();
      // Soft-nav DOM can settle a frame later (toc/collapse controls).
      window.setTimeout(bind, 40);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindSoon, { once: true });
  } else {
    window.addEventListener("load", bindSoon, { once: true });
  }

  document.addEventListener("blog:navigated", bindSoon);
})();

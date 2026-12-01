(() => {
  const STORAGE_KEY = "blog:leetcode:progress";

  function readAll() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function writeAll(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function isSolved(slug) {
    return Boolean(readAll()[slug]?.solved);
  }

  function markSolved(slug) {
    if (!slug) return;
    const all = readAll();
    all[slug] = { solved: true, at: new Date().toISOString() };
    writeAll(all);
    document.dispatchEvent(new CustomEvent("leetcode-progress", { detail: { slug, solved: true } }));
  }

  function reset(slug) {
    if (!slug) return;
    const all = readAll();
    delete all[slug];
    writeAll(all);
    document.dispatchEvent(new CustomEvent("leetcode-progress", { detail: { slug, solved: false } }));
  }

  function countGroup(slugs) {
    const all = readAll();
    const total = slugs.length;
    const solved = slugs.filter((s) => all[s]?.solved).length;
    return { solved, total, pct: total ? Math.round((solved / total) * 100) : 0 };
  }

  function paintGroupCards() {
    document.querySelectorAll("[data-leetcode-group]").forEach((el) => {
      let slugs = [];
      try {
        slugs = JSON.parse(el.getAttribute("data-slugs") || "[]");
      } catch {
        slugs = [];
      }
      const { solved, total, pct } = countGroup(slugs);
      const fill = el.querySelector("[data-progress-fill]");
      const label = el.querySelector("[data-progress-label]");
      if (fill) fill.style.width = `${pct}%`;
      if (label) label.textContent = `${solved} / ${total}`;
    });
  }

  function paintProblemRows() {
    document.querySelectorAll("[data-leetcode-slug]").forEach((el) => {
      const slug = el.getAttribute("data-leetcode-slug");
      el.classList.toggle("is-solved", isSolved(slug));
      const badge = el.querySelector("[data-solved-badge]");
      if (badge) badge.textContent = isSolved(slug) ? "已通过" : "未完成";
    });
  }

  function paintProblemPage() {
    const root = document.querySelector("[data-leetcode-problem]");
    if (!root) return;
    const slug = root.getAttribute("data-leetcode-problem");
    const status = root.querySelector("[data-problem-status]");
    if (status) status.textContent = isSolved(slug) ? "已通过" : "未完成";
    root.classList.toggle("is-solved", isSolved(slug));
  }

  function refresh() {
    paintGroupCards();
    paintProblemRows();
    paintProblemPage();
  }

  function bindProblemActions() {
    const root = document.querySelector("[data-leetcode-problem]");
    if (!root) return;
    const slug = root.getAttribute("data-leetcode-problem");
    root.querySelector("[data-mark-solved]")?.addEventListener("click", () => {
      markSolved(slug);
      refresh();
    });
    root.querySelector("[data-reset-progress]")?.addEventListener("click", () => {
      reset(slug);
      refresh();
    });
  }

  window.LeetCodeProgress = {
    STORAGE_KEY,
    readAll,
    isSolved,
    markSolved,
    reset,
    countGroup,
    refresh,
  };

  document.addEventListener("leetcode-progress", refresh);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      bindProblemActions();
      refresh();
    });
  } else {
    bindProblemActions();
    refresh();
  }
})();

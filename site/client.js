(() => {
  // Mobile sidebar drawer
  const menuBtn = document.getElementById("menu-btn");
  const sidebar = document.getElementById("sidebar");
  const scrim = document.getElementById("scrim");
  const setDrawer = (open) => {
    sidebar?.classList.toggle("open", open);
    scrim?.classList.toggle("open", open);
    menuBtn?.setAttribute("aria-expanded", String(open));
  };
  menuBtn?.addEventListener("click", () => {
    setDrawer(!sidebar?.classList.contains("open"));
  });
  scrim?.addEventListener("click", () => setDrawer(false));
  sidebar?.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => setDrawer(false));
  });

  // Copy buttons
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy]");
    if (!btn) return;
    const text = btn.getAttribute("data-copy") ?? "";
    const orig = btn.textContent;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "복사됨";
      btn.classList.add("copied");
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove("copied");
      }, 1500);
    } catch {
      btn.textContent = "복사 실패";
      setTimeout(() => {
        btn.textContent = orig;
      }, 1500);
    }
  });

  // Advanced cases filter
  const advSearch = document.getElementById("adv-search");
  const advCount = document.getElementById("adv-count");
  const advEmpty = document.getElementById("adv-empty");
  const advChips = document.querySelectorAll("[data-adv-filter]");
  let activeAdv = "all";

  function filterAdv() {
    const q = (advSearch?.value ?? "").trim().toLowerCase();
    let visible = 0;
    const cards = document.querySelectorAll("[data-adv-card]");
    cards.forEach((card) => {
      const domain = card.getAttribute("data-domain") ?? "";
      const hay = card.getAttribute("data-search") ?? "";
      const ok =
        (activeAdv === "all" || domain === activeAdv) &&
        (!q || hay.includes(q));
      card.hidden = !ok;
      if (ok) visible++;
    });
    document.querySelectorAll("[data-adv-group]").forEach((group) => {
      const any = [...group.querySelectorAll("[data-adv-card]")].some(
        (c) => !c.hidden,
      );
      group.hidden = !any;
    });
    if (advCount) advCount.textContent = `${visible} / ${cards.length} 사례`;
    if (advEmpty) advEmpty.hidden = visible > 0;
  }

  advSearch?.addEventListener("input", filterAdv);
  advChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeAdv = chip.getAttribute("data-adv-filter") ?? "all";
      advChips.forEach((c) => {
        c.classList.toggle("active", c === chip);
      });
      filterAdv();
    });
  });

  // Command reference filter
  const refSearch = document.getElementById("ref-search");
  const refCount = document.getElementById("ref-count");
  const refEmpty = document.getElementById("ref-empty");
  const refChips = document.querySelectorAll("[data-ref-filter]");
  let activeRef = "all";

  function filterRef() {
    const q = (refSearch?.value ?? "").trim().toLowerCase();
    let visible = 0;
    const cards = document.querySelectorAll("[data-ref-card]");
    cards.forEach((card) => {
      const cat = card.getAttribute("data-category") ?? "";
      const hay = card.getAttribute("data-search") ?? "";
      const ok =
        (activeRef === "all" || cat === activeRef) &&
        (!q || hay.includes(q));
      card.hidden = !ok;
      if (ok) visible++;
    });
    if (refCount) refCount.textContent = `${visible} / ${cards.length} 명령`;
    if (refEmpty) refEmpty.hidden = visible > 0;
  }

  refSearch?.addEventListener("input", filterRef);
  refChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeRef = chip.getAttribute("data-ref-filter") ?? "all";
      refChips.forEach((c) => {
        c.classList.toggle("active", c === chip);
      });
      filterRef();
    });
  });

  // Scrollspy for sidebar links
  const navLinks = [...document.querySelectorAll(".sidebar a[href^='#']")];
  const targets = navLinks
    .map((a) => document.getElementById(a.getAttribute("href").slice(1)))
    .filter(Boolean);
  if ("IntersectionObserver" in window && targets.length) {
    const byId = new Map(
      navLinks.map((a) => [a.getAttribute("href").slice(1), a]),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((en) => en.isIntersecting);
        if (!hit) return;
        navLinks.forEach((a) => {
          a.classList.remove("active");
        });
        byId.get(hit.target.id)?.classList.add("active");
      },
      { rootMargin: "-15% 0px -75% 0px", threshold: 0 },
    );
    targets.forEach((t) => {
      observer.observe(t);
    });
  }
})();

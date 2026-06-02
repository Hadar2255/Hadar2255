/* ACT — מתקן האימונים | interactions */
(function () {
  "use strict";

  /* ---- Header scroll state ---- */
  const header = document.getElementById("header");
  const toTop = document.getElementById("toTop");
  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle("scrolled", y > 30);
    toTop.classList.toggle("show", y > 600);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---- Mobile menu ---- */
  const burger = document.getElementById("burger");
  const navLinks = document.getElementById("navLinks");
  const closeMenu = () => { burger.classList.remove("open"); navLinks.classList.remove("open"); };
  burger.addEventListener("click", () => {
    burger.classList.toggle("open");
    navLinks.classList.toggle("open");
  });
  navLinks.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMenu));

  /* ---- Back to top ---- */
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  /* ---- Reveal on scroll ---- */
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  /* ---- Animated counters ---- */
  const counters = document.querySelectorAll("[data-count]");
  const runCounter = (el) => {
    const target = parseInt(el.getAttribute("data-count"), 10);
    const suffix = el.querySelector("small") ? el.querySelector("small").textContent : "";
    const dur = 1600, start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.firstChild.nodeValue = Math.floor(eased * target).toLocaleString("he-IL");
      if (p < 1) requestAnimationFrame(tick);
      else el.firstChild.nodeValue = target.toLocaleString("he-IL");
    };
    requestAnimationFrame(tick);
  };
  if ("IntersectionObserver" in window) {
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { runCounter(e.target); cio.unobserve(e.target); } });
    }, { threshold: 0.5 });
    counters.forEach((el) => cio.observe(el));
  } else {
    counters.forEach(runCounter);
  }

  /* ---- Active nav highlighting ---- */
  const sections = [...document.querySelectorAll("section[id]")];
  const navMap = {};
  document.querySelectorAll(".nav-links a").forEach((a) => {
    const id = a.getAttribute("href").slice(1);
    navMap[id] = a;
  });
  if ("IntersectionObserver" in window) {
    const sio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const a = navMap[e.target.id];
        if (a && e.isIntersecting) {
          document.querySelectorAll(".nav-links a").forEach((x) => x.classList.remove("active"));
          a.classList.add("active");
        }
      });
    }, { threshold: 0.5 });
    sections.forEach((s) => { if (navMap[s.id]) sio.observe(s); });
  }

  /* ---- FAQ accordion (if present) ---- */
  document.querySelectorAll(".faq-item .faq-q").forEach((q) => {
    q.addEventListener("click", () => {
      const item = q.closest(".faq-item");
      const ans = item.querySelector(".faq-a");
      const isOpen = item.classList.toggle("open");
      ans.style.maxHeight = isOpen ? ans.scrollHeight + "px" : 0;
    });
  });

  /* ---- Highlight today's hours ---- */
  const today = new Date().getDay(); // 0=Sunday
  const row = document.querySelector(`#hoursTable tr[data-day="${today}"]`);
  if (row) row.classList.add("today");

  /* ---- Year ---- */
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---- Lead form (demo) ---- */
  const form = document.getElementById("leadForm");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      const phone = form.phone.value.trim();
      if (!name || !phone) {
        if (!name) form.name.focus(); else form.phone.focus();
        form.reportValidity && form.reportValidity();
        return;
      }
      form.style.display = "none";
      document.getElementById("formSuccess").classList.add("show");
      // In production: send to CRM / email / WhatsApp API here.
    });
  }
})();

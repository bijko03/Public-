// 뾰로롱 스튜디오 — 최소 동작만. 없어도 페이지는 그대로 읽힙니다.
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 스크롤 등장
  var targets = document.querySelectorAll(".section-head, .free-card, .card, .svc, .chan-grid a, .stat-grid, .service-copy, .english-inner > *");
  if (!reduce && "IntersectionObserver" in window) {
    targets.forEach(function (el) { el.classList.add("reveal"); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    targets.forEach(function (el) { io.observe(el); });
  }

  // 헤더에 스크롤 상태 표시 (그림자)
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // 다운로드 클릭을 조용히 기록 (외부 전송 없음)
  document.querySelectorAll('a[download]').forEach(function (a) {
    a.addEventListener("click", function () {
      try {
        var key = "ppyororong.dl";
        var log = JSON.parse(localStorage.getItem(key) || "[]");
        log.push({ file: a.getAttribute("href"), at: new Date().toISOString() });
        localStorage.setItem(key, JSON.stringify(log.slice(-20)));
      } catch (e) { /* 저장이 막혀 있어도 다운로드는 그대로 진행됩니다 */ }
    });
  });
})();

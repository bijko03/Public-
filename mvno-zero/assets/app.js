/* 알뜰픽(AlPick) — 알뜰폰 0원·초저가 요금제 비교 프론트엔드 */
(function () {
  "use strict";

  var CFG = window.ALPICK_CONFIG || {};
  var STATE = {
    network: "all",
    bucket: "all",
    sort: "total24",
    query: "",
    noContract: false,
    noGiftOnly: false,
    esimOnly: false,
    startDate: todayStr(),
    currentFee: 0,
    horizon: 24
  };
  var PLANS = [];
  var META = null;

  // ── 유틸 ─────────────────────────────────────────────
  function todayStr() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }
  function won(n) {
    if (n === null || n === undefined || isNaN(n)) return "-";
    return Math.round(n).toLocaleString("ko-KR") + "원";
  }
  function num(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function addMonths(dateStr, months) {
    var d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) d = new Date();
    var day = d.getDate();
    d.setMonth(d.getMonth() + months);
    if (d.getDate() < day) d.setDate(0); // 말일 보정
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + dd;
  }
  function addDays(dateStr, days) {
    var d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + days);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + dd;
  }
  function dDay(dateStr) {
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var t = new Date(dateStr + "T00:00:00");
    return Math.round((t - now) / 86400000);
  }
  function safeUrl(u) {
    if (!u) return "";
    try {
      var url = new URL(u, location.href);
      return (url.protocol === "https:" || url.protocol === "http:") ? url.href : "";
    } catch (e) { return ""; }
  }

  // ── 제휴 링크 매핑 ────────────────────────────────────
  function applyUrl(p) {
    var af = CFG.affiliate || {};
    if (af.enabled === false) return { url: p.official_url, sponsored: false };
    if (af.byPlan && af.byPlan[p.id]) return { url: af.byPlan[p.id], sponsored: true };
    if (af.byCarrier && af.byCarrier[p.carrier]) return { url: af.byCarrier[p.carrier], sponsored: true };
    if (af.default) {
      var u = af.default
        .replace(/\{carrier\}/g, encodeURIComponent(p.carrier || ""))
        .replace(/\{name\}/g, encodeURIComponent(p.name || ""))
        .replace(/\{id\}/g, encodeURIComponent(p.id || ""))
        .replace(/\{url\}/g, encodeURIComponent(p.official_url || ""));
      return { url: u, sponsored: true };
    }
    return { url: p.official_url, sponsored: false };
  }
  function usimDealUrl() {
    var af = CFG.affiliate || {};
    return safeUrl(af.usimDealUrl || "");
  }

  // ── 데이터 로드 ───────────────────────────────────────
  function loadPlans() {
    if (window.ALPICK_PLANS && window.ALPICK_PLANS.plans) {
      PLANS = window.ALPICK_PLANS.plans;
      META = window.ALPICK_PLANS.meta || {};
      return Promise.resolve();
    }
    return fetch("data/plans.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) { PLANS = d.plans || []; META = d.meta || {}; })
      .catch(function (e) {
        var list = document.getElementById("planList");
        if (list) list.innerHTML = '<div class="empty">요금제 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요. (' + esc(e.message) + ')</div>';
      });
  }

  // ── 필터/정렬 ─────────────────────────────────────────
  function matchesBucket(p, bucket) {
    if (bucket === "all") return true;
    if (bucket === "zero") return p.discount_price === 0;
    if (bucket === "ten") return p.discount_price > 0 && p.discount_price <= 10;
    if (bucket === "under1000") return !p.lifetime && p.discount_price <= 1000;
    if (bucket === "lifetime") return !!p.lifetime;
    if (bucket === "under5000") return p.total_24 / 24 <= 5000;
    return true;
  }
  function hasGift(p) {
    return p.gift && !/^없음/.test(p.gift);
  }
  function getFiltered() {
    var q = STATE.query.trim().toLowerCase();
    var arr = PLANS.filter(function (p) {
      if (STATE.network !== "all" && p.network !== STATE.network) return false;
      if (!matchesBucket(p, STATE.bucket)) return false;
      if (STATE.noContract && !(p.contract || "").includes("무약정")) return false;
      if (STATE.noGiftOnly && hasGift(p)) return false;
      if (STATE.esimOnly && p.esim !== "yes") return false;
      if (q) {
        var hay = (p.carrier + " " + p.name + " " + p.data + " " + (p.gift || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var sort = STATE.sort;
    arr.sort(function (a, b) {
      if (sort === "price") return (a.discount_price - b.discount_price) || (a.total_24 - b.total_24);
      if (sort === "total12") return (a.total_12 - b.total_12) || (a.total_24 - b.total_24);
      if (sort === "months") {
        var am = a.lifetime ? 999 : (a.discount_months || 0);
        var bm = b.lifetime ? 999 : (b.discount_months || 0);
        return (bm - am) || (a.total_24 - b.total_24);
      }
      if (sort === "avg") return (a.total_24 - b.total_24);
      return (a.total_24 - b.total_24) || (a.total_12 - b.total_12);
    });
    return arr;
  }

  // ── 렌더: 통계 ────────────────────────────────────────
  function renderStats() {
    var zero = PLANS.filter(function (p) { return p.discount_price === 0; }).length;
    var ten = PLANS.filter(function (p) { return p.discount_price > 0 && p.discount_price <= 10; }).length;
    var minPrice = Math.min.apply(null, PLANS.map(function (p) { return p.discount_price; }));
    var min24 = Math.min.apply(null, PLANS.map(function (p) { return p.total_24; }));
    setText("statCount", num(PLANS.length) + "개");
    setText("statZero", zero + "개");
    setText("statTen", ten + "개");
    setText("statMin24", won(min24));
    setText("statMin", won(minPrice));
    var d = (META && META.verified_at) || CFG.dataUpdated || "";
    document.querySelectorAll("[data-verified]").forEach(function (el) { el.textContent = d; });
  }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  // ── 렌더: 한눈에 보기 TOP 5 ───────────────────────────
  function renderQuick() {
    var wrap = document.getElementById("quickList");
    if (!wrap) return;
    var top = PLANS.slice().sort(function (a, b) { return a.total_24 - b.total_24; }).slice(0, 5);
    wrap.innerHTML = top.map(function (p, i) {
      return '<div class="quick-card">' +
        '<span class="rank">2년 총액 ' + (i + 1) + "위</span>" +
        '<span class="qc-carrier">' + esc(p.carrier) + " · " + esc(p.network) + " " + esc(p.tech) + "</span>" +
        '<span class="qc-name">' + esc(p.name) + "</span>" +
        '<span class="qc-price">월 ' + num(p.discount_price) + "원" +
          (p.lifetime ? ' <small style="font-size:11px;color:var(--purple)">평생</small>' : ' <small style="font-size:11px;color:var(--muted)">' + p.discount_months + "개월</small>") + "</span>" +
        '<span class="qc-total">2년 총 ' + won(p.total_24) + " · " + esc(p.data.replace(/^월\s*/, "")) + "</span>" +
        '<button type="button" data-quick-open="' + esc(p.id) + '">목록에서 보기</button>' +
      "</div>";
    }).join("");
    wrap.querySelectorAll("[data-quick-open]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-quick-open");
        STATE.query = "";
        STATE.network = "all"; STATE.bucket = "all";
        var q = document.getElementById("searchInput"); if (q) q.value = "";
        syncChips();
        renderPlans();
        var el = document.querySelector('[data-plan-id="' + CSS.escape(id) + '"]');
        if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("is-top"); }
      });
    });
  }

  // ── 렌더: 요금제 카드 ─────────────────────────────────
  function bucketBadge(p) {
    if (p.discount_price === 0) return '<span class="badge zero">0원</span>';
    if (p.discount_price <= 10) return '<span class="badge ten">10원</span>';
    if (p.lifetime) return '<span class="badge life">평생할인</span>';
    return '<span class="badge plain">' + num(p.discount_price) + "원</span>";
  }
  function periodLabel(p) {
    if (p.lifetime) return "평생 같은 요금";
    return p.discount_months + "개월 할인";
  }
  function endDateOf(p) {
    if (p.lifetime) return null;
    return addMonths(STATE.startDate, p.discount_months);
  }
  function renderPlans() {
    var list = document.getElementById("planList");
    var countEl = document.getElementById("resultCount");
    if (!list) return;
    var arr = getFiltered();
    if (countEl) countEl.innerHTML = "<b>" + num(arr.length) + "개</b> 요금제 (전체 " + num(PLANS.length) + "개)";
    if (!arr.length) {
      list.innerHTML = '<div class="empty">조건에 맞는 요금제가 없습니다. 필터를 조금 풀어 보세요.<br><button type="button" class="link-btn" id="resetFiltersInline">필터 초기화</button></div>';
      var rb = document.getElementById("resetFiltersInline");
      if (rb) rb.addEventListener("click", resetFilters);
      return;
    }
    list.innerHTML = arr.map(function (p, idx) { return planCard(p, idx); }).join("");
    bindCardEvents(list);
  }

  function planCard(p, idx) {
    var af = applyUrl(p);
    var url = safeUrl(af.url) || safeUrl(p.official_url) || "#";
    var rel = af.sponsored ? ' rel="sponsored nofollow noopener"' : ' rel="noopener"';
    var period = periodLabel(p);
    var end = endDateOf(p);
    var endHtml = end
      ? '<div class="total-box ' + (dDay(end) <= 30 ? "warn" : "") + '">할인 종료 예정<b>' + esc(end) + "</b></div>"
      : '<div class="total-box"><b style="color:var(--purple)">평생 유지</b></div>';

    var badges = '<span class="badge carrier">' + esc(p.carrier) + "</span>" +
      '<span class="badge net">' + esc(p.network) + "망</span>" +
      (p.tech === "5G" ? '<span class="badge tech5g">5G</span>' : '<span class="badge net">LTE</span>') +
      bucketBadge(p) +
      (p.esim === "yes" ? '<span class="badge esim">eSIM</span>' : "") +
      (hasGift(p) ? '<span class="badge plain">사은품</span>' : "");

    var dataShort = (p.data || "").replace(/^월\s*/, "");
    var afterShort = p.data_after || "";
    if (p.lifetime) {
      afterShort = "";
    } else if (/Mbps/.test(afterShort)) {
      afterShort = afterShort.replace(/\s+/g, " ");
    } else {
      afterShort = "종량/차단";
    }

    var flow = p.lifetime
      ? '<div class="pf-seg is-life"><small>평생 할인</small><b>월 ' + num(p.discount_price) + "원</b><small>가입 기간 내내 같은 요금</small></div>"
      : '<div class="pf-seg"><small>1~' + p.discount_months + "개월</small><b>월 " + num(p.discount_price) + "원</b></div>" +
        '<div class="pf-seg after"><small>' + (p.discount_months + 1) + "개월째부터</small><b>월 " + num(p.after_price) + "원</b><small>" +
          (p.discount_price > 0 && p.after_price / p.discount_price <= 50 && p.after_price / p.discount_price >= 2 ? "약 " + Math.round(p.after_price / p.discount_price) + "배" : "정상가 전환") + "</small></div>";

    var detail =
      '<dl class="kv">' +
        "<dt>약정</dt><dd>" + esc(p.contract || "무약정") + "</dd>" +
        "<dt>eSIM</dt><dd>" + (p.esim === "yes" ? "지원" : p.esim === "no" ? "미지원(유심 개통)" : "공식 화면 확인") + "</dd>" +
        "<dt>유심 비용</dt><dd>" + esc(p.usim_fee || "공식 가입 화면 확인") + "</dd>" +
        "<dt>사은품</dt><dd>" + esc(p.gift || "없음") + "</dd>" +
        "<dt>데이터</dt><dd>" + esc(p.data || "") + (p.lifetime ? "" : (p.data_after ? " · 소진 후 " + esc(p.data_after) : "")) + "</dd>" +
        "<dt>정상가</dt><dd>" + (p.regular_price ? won(p.regular_price) : "공식 화면 확인") + "</dd>" +
        (p.note ? "<dt>주의</dt><dd>" + esc(p.note) + "</dd>" : "") +
      "</dl>" +
      '<div class="src">출처: <a href="' + esc(p.source_url) + '" target="_blank" rel="noopener nofollow">' + esc(p.source_name || "비교 자료") + "</a> · 확인일 " + esc(p.verified_at || "") + " · <a href=\"" + esc(p.official_url) + "\" target=\"_blank\" rel=\"noopener nofollow\">통신사 공식 페이지</a></div>";

    return '<article class="plan-card' + (idx === 0 ? " is-top" : "") + '" data-plan-id="' + esc(p.id) + '">' +
      '<div class="plan-head">' +
        '<div><div class="badges">' + badges + '</div>' +
          '<h3 class="plan-title">' + esc(p.name) + "</h3></div>" +
        '<div class="plan-price' + (p.discount_price === 0 ? " is-zero" : "") + '">' +
          '<span class="now">' + num(p.discount_price) + "<small>원</small></span>" +
          '<span class="period">' + esc(period) + "</span></div>" +
      "</div>" +
      '<dl class="specs">' +
        "<div><dt>데이터</dt><dd>" + esc(dataShort) + (afterShort ? " <small>· " + esc(afterShort) + "</small>" : "") + "</dd></div>" +
        "<div><dt>통화 / 문자</dt><dd>" + esc(p.voice) + " / " + esc(p.sms) + "</dd></div>" +
      "</dl>" +
      '<div class="price-flow">' + flow + "</div>" +
      '<div class="totals">' +
        "<div class=\"total-box\">1년 총액<b>" + won(p.total_12) + "</b></div>" +
        "<div class=\"total-box\">2년 총액<b>" + won(p.total_24) + "</b></div>" +
        endHtml +
      "</div>" +
      '<div class="plan-meta">' +
        "<span>월 환산 <b>" + won(p.total_24 / 24) + "</b></span>" +
        "<span>약정 <b>" + esc(p.contract || "무약정") + "</b></span>" +
        "<span>eSIM <b>" + (p.esim === "yes" ? "지원" : p.esim === "no" ? "미지원" : "확인 필요") + "</b></span>" +
        (hasGift(p) ? "<span>사은품 <b>" + esc(p.gift).slice(0, 34) + (p.gift.length > 34 ? "…" : "") + "</b></span>" : "") +
      "</div>" +
      (p.note ? '<div class="plan-note">' + esc(p.note) + "</div>" : "") +
      '<div class="plan-actions">' +
        '<a class="btn primary" href="' + esc(url) + '" target="_blank"' + rel + ' data-apply="' + esc(p.id) + '">공식 신청하기 ↗</a>' +
        '<button type="button" class="btn ghost" data-toggle-detail="' + esc(p.id) + '" aria-expanded="false">자세히 보기</button>' +
      "</div>" +
      '<div class="plan-detail" id="detail-' + esc(p.id) + '" hidden>' +
        detail +
        (end ? '<div><button type="button" class="btn ghost small" data-ics="' + esc(p.id) + '">📅 할인 종료일 캘린더에 담기 (' + esc(end) + ")</button></div>" : "") +
      "</div>" +
    "</article>";
  }

  function bindCardEvents(root) {
    root.querySelectorAll("[data-toggle-detail]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-toggle-detail");
        var box = document.getElementById("detail-" + id);
        if (!box) return;
        var open = box.hidden;
        box.hidden = !open;
        btn.setAttribute("aria-expanded", String(open));
        btn.textContent = open ? "접기" : "자세히 보기";
      });
    });
    root.querySelectorAll("[data-ics]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-ics");
        var p = PLANS.filter(function (x) { return x.id === id; })[0];
        if (p) downloadIcs(p);
      });
    });
    root.querySelectorAll("[data-apply]").forEach(function (a) {
      a.addEventListener("click", function () {
        var id = a.getAttribute("data-apply");
        try {
          if (window.gtag) window.gtag("event", "apply_click", { plan_id: id });
          var log = JSON.parse(localStorage.getItem("alpick_clicks") || "[]");
          log.push({ id: id, t: Date.now() });
          localStorage.setItem("alpick_clicks", JSON.stringify(log.slice(-200)));
        } catch (e) { /* ignore */ }
      });
    });
  }

  // ── ICS 캘린더 파일 ───────────────────────────────────
  function icsEscape(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  }
  function downloadIcs(p) {
    var end = endDateOf(p);
    if (!end) return;
    var start = new Date(end + "T00:00:00");
    var endD = new Date(start.getTime() + 86400000);
    function fmt(d) {
      return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    }
    var title = "[알뜰픽] " + p.carrier + " " + p.name + " 할인 종료 — 요금제 갈아타기";
    var desc = "할인 " + p.discount_months + "개월이 끝나는 날입니다. " + (p.discount_months + 1) + "개월째부터 월 " +
      num(p.after_price) + "원으로 오릅니다. 2년 총액 " + won(p.total_24) + ". 가입 전 공식 화면에서 최종 확인하세요.";
    var ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AlPick//MVNO Zero//KO", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      "UID:" + p.id + "-" + end + "@alpick",
      "DTSTAMP:" + fmt(new Date()) + "T000000Z",
      "DTSTART;VALUE=DATE:" + fmt(start),
      "DTEND;VALUE=DATE:" + fmt(endD),
      "SUMMARY:" + icsEscape(title),
      "DESCRIPTION:" + icsEscape(desc),
      "URL:" + (CFG.siteUrl || ""),
      "BEGIN:VALARM", "TRIGGER:-P7D", "ACTION:DISPLAY", "DESCRIPTION:알뜰픽 할인 종료 7일 전 알림", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ].join("\r\n");
    var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "alpick-" + p.id + "-" + end + ".ics";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ── 계산기 ────────────────────────────────────────────
  function renderCalc() {
    var box = document.getElementById("calcResult");
    if (!box) return;
    var H = STATE.horizon;
    var fee = Number(STATE.currentFee) || 0;
    var base = fee * H;
    // 기간 총액 구하기: 12/24개월만 데이터에 저장되어 있으므로 그 외는 월 환산으로 근사
    function costOf(p, months) {
      if (months === 12) return p.total_12;
      if (months === 24) return p.total_24;
      if (p.lifetime) return p.discount_price * months;
      var m = p.discount_months || 0;
      return p.discount_price * Math.min(m, months) + p.after_price * Math.max(0, months - m);
    }
    var sorted = PLANS.map(function (p) { return { p: p, cost: costOf(p, H) }; })
      .sort(function (a, b) { return a.cost - b.cost; }).slice(0, 8);
    var best = sorted[0];
    var rows = sorted.map(function (x) {
      var p = x.p;
      var save = base > 0 ? base - x.cost : null;
      var per = p.lifetime ? "평생" : p.discount_months + "개월";
      return '<div class="calc-row">' +
        '<div class="cr-name">' + esc(p.carrier) + " " + esc(p.name) + "<small>" + esc(p.data) + " · " + esc(p.voice) + " · " + esc(p.network) + " " + esc(p.tech) + "</small></div>" +
        '<div class="num">' + won(x.cost) + "</div>" +
        '<div class="num cr-name" style="font-weight:600;color:var(--muted);font-size:12px">월 환산 ' + won(x.cost / H) + "</div>" +
        '<div class="num save">' + (save === null ? "-" : (save > 0 ? "▼ " + won(save) + " 절약" : "▲ " + won(-save))) + "</div>" +
      "</div>";
    }).join("");
    var headText = "";
    if (fee > 0) {
      headText = '<div class="callout">지금 월 <b>' + won(fee) + "</b>을 낸다면 " + H + "개월 동안 <b>" + won(base) + "</b>. " +
        "가장 저렴한 <b>" + esc(best.p.carrier + " " + best.p.name) + "</b>으로 바꾸면 <b>" + won(best.cost) + "</b> → <b>" +
        won(Math.max(0, base - best.cost)) + " 절약</b>할 수 있어요.</div>";
    } else {
      headText = '<div class="callout">지금 내는 통신비를 입력하면 ' + H + "개월 기준 절약 금액을 함께 계산해 드려요. 아래는 " + H + "개월 총액이 가장 낮은 요금제 8개입니다.</div>";
    }
    box.innerHTML = headText +
      '<div class="calc-row head"><div>요금제</div><div class="num">' + H + '개월 총액</div><div class="num">월 환산</div><div class="num save">절약액</div></div>' +
      '<div class="calc-summary">' + rows + "</div>" +
      '<p class="calc-note">* 24개월 총액은 할인 기간이 끝난 뒤 정상 요금까지 더한 값입니다. 유심비·사은품·결합 할인은 뺀 금액이며, 가입 전 통신사 공식 화면에서 최종 확인하세요.</p>';
  }

  // ── 필터 UI ───────────────────────────────────────────
  function syncChips() {
    document.querySelectorAll("[data-network]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-network") === STATE.network);
    });
    document.querySelectorAll("[data-bucket]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-bucket") === STATE.bucket);
    });
    var sel = document.getElementById("sortSelect"); if (sel) sel.value = STATE.sort;
    var t1 = document.getElementById("fNoContract"); if (t1) t1.checked = STATE.noContract;
    var t2 = document.getElementById("fNoGift"); if (t2) t2.checked = STATE.noGiftOnly;
    var t3 = document.getElementById("fEsim"); if (t3) t3.checked = STATE.esimOnly;
  }
  function resetFilters() {
    STATE.network = "all"; STATE.bucket = "all"; STATE.sort = "total24"; STATE.query = "";
    STATE.noContract = false; STATE.noGiftOnly = false; STATE.esimOnly = false;
    var q = document.getElementById("searchInput"); if (q) q.value = "";
    syncChips(); renderPlans(); renderCalc();
  }
  function bindControls() {
    document.querySelectorAll("[data-network]").forEach(function (b) {
      b.addEventListener("click", function () { STATE.network = b.getAttribute("data-network"); syncChips(); renderPlans(); });
    });
    document.querySelectorAll("[data-bucket]").forEach(function (b) {
      b.addEventListener("click", function () { STATE.bucket = b.getAttribute("data-bucket"); syncChips(); renderPlans(); });
    });
    var sel = document.getElementById("sortSelect");
    if (sel) sel.addEventListener("change", function () { STATE.sort = sel.value; renderPlans(); });
    var q = document.getElementById("searchInput");
    if (q) {
      var t = null;
      q.addEventListener("input", function () {
        clearTimeout(t);
        t = setTimeout(function () { STATE.query = q.value || ""; renderPlans(); }, 140);
      });
    }
    bindToggle("fNoContract", "noContract");
    bindToggle("fNoGift", "noGiftOnly");
    bindToggle("fEsim", "esimOnly");
    var reset = document.getElementById("resetFilters");
    if (reset) reset.addEventListener("click", resetFilters);

    var start = document.getElementById("startDate");
    if (start) {
      start.value = STATE.startDate;
      start.addEventListener("change", function () { STATE.startDate = start.value || todayStr(); renderPlans(); renderCalc(); });
    }
    var fee = document.getElementById("currentFee");
    if (fee) fee.addEventListener("input", function () { STATE.currentFee = Number(String(fee.value).replace(/[^\d]/g, "")) || 0; renderCalc(); });
    var hz = document.getElementById("horizonSelect");
    if (hz) hz.addEventListener("change", function () { STATE.horizon = Number(hz.value) || 24; renderCalc(); });
  }
  function bindToggle(id, key) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", function () { STATE[key] = el.checked; renderPlans(); });
  }

  // ── 광고 슬롯 ─────────────────────────────────────────
  function initAds() {
    var ad = CFG.adsense || {};
    var slots = ad.slots || {};
    document.querySelectorAll(".ad-slot[data-ad-slot]").forEach(function (el) {
      var pos = el.getAttribute("data-ad-slot");
      if (ad.enabled && ad.client && slots[pos]) {
        el.classList.add("is-filled");
        el.innerHTML = "";
        var ins = document.createElement("ins");
        ins.className = "adsbygoogle";
        ins.style.display = "block";
        ins.setAttribute("data-ad-client", ad.client);
        ins.setAttribute("data-ad-slot", slots[pos]);
        ins.setAttribute("data-ad-format", "auto");
        ins.setAttribute("data-full-width-responsive", "true");
        el.appendChild(ins);
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* ignore */ }
      } else {
        el.setAttribute("aria-hidden", "true");
      }
    });
  }

  function initUsimCta() {
    var url = usimDealUrl();
    var label = (CFG.affiliate && CFG.affiliate.usimDealLabel) || "유심·eSIM 최저가 보기 (제휴)";
    document.querySelectorAll("[data-usim-deal]").forEach(function (el) {
      if (url) {
        el.setAttribute("href", url);
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "sponsored nofollow noopener");
        el.textContent = label + " ↗";
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
  }

  // ── 부트스트랩 ────────────────────────────────────────
  document.addEventListener("DOMContentLoaded", function () {
    if (!document.getElementById("planList")) return; // 하위 정적 페이지
    loadPlans().then(function () {
      renderStats();
      renderQuick();
      syncChips();
      renderPlans();
      renderCalc();
      bindControls();
      initAds();
      initUsimCta();
    });
  });
})();

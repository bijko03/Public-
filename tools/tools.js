// 뾰로롱 도구함 — 계산 3종. 전부 브라우저 안에서만 계산합니다(전송 없음).
(function () {
  "use strict";

  var won = function (n) {
    if (!isFinite(n)) return "—";
    return Math.round(n).toLocaleString("ko-KR") + "원";
  };
  var num = function (el) {
    var v = parseFloat(String(el.value).replace(/,/g, ""));
    return isFinite(v) && v > 0 ? v : 0;
  };
  var pct = function (r) {
    var p = Math.round(r * 10000) / 100;
    return (p % 1 === 0 ? p.toFixed(0) : String(p)) + "%";
  };
  var up = function (n, unit) {
    unit = unit || 100;
    return n > 0 ? Math.ceil(n / unit) * unit : 0;
  };
  var clampRate = function (p) { return Math.min(Math.max(p, 0), 0.95); };

  /* ── 탭 ─────────────────────────────────────────────── */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tool-tab"));
  function selectTab(id, push) {
    tabs.forEach(function (t) {
      var on = t.dataset.target === id;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.dataset.target);
      if (panel) panel.hidden = !on;
    });
    if (push) {
      var hash = id === "panel-quote" ? "#quote" : (id === "panel-salary" ? "#salary" : "#margin");
      if (history.replaceState) history.replaceState(null, "", hash);
    }
  }
  function panelFromHash(h) {
    if (h === "#quote") return "panel-quote";
    if (h === "#margin") return "panel-margin";
    return "panel-salary";
  }
  tabs.forEach(function (t) {
    t.addEventListener("click", function () { selectTab(t.dataset.target, true); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var i = tabs.indexOf(t);
        var next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        next.focus();
        selectTab(next.dataset.target, true);
      }
    });
  });
  selectTab(panelFromHash(location.hash), false);
  window.addEventListener("hashchange", function () {
    selectTab(panelFromHash(location.hash), false);
  });

  /* ── 칩(요율 프리셋) ────────────────────────────────── */
  Array.prototype.forEach.call(document.querySelectorAll("[data-chip-group]"), function (group) {
    var target = document.getElementById(group.dataset.chipGroup);
    var chips = Array.prototype.slice.call(group.querySelectorAll(".chip"));
    function sync() {
      chips.forEach(function (c) {
        c.setAttribute("aria-pressed", parseFloat(c.dataset.value) === parseFloat(target.value) ? "true" : "false");
      });
    }
    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        target.value = c.dataset.value;
        target.dispatchEvent(new Event("input", { bubbles: true }));
        sync();
      });
    });
    target.addEventListener("input", sync);
    sync();
  });

  /* ═══════════════ ➊ 연봉 실수령 ═══════════════ */
  var RATE_PEN = 0.045;      // 국민연금 근로자 부담
  var RATE_HI = 0.03545;     // 건강보험 근로자 부담
  var RATE_LTC = 0.1295;     // 장기요양 = 건강보험료의 12.95%
  var RATE_EI = 0.009;       // 고용보험 근로자 부담

  function laborDed(g) {
    if (g <= 5000000) return g * 0.7;
    if (g <= 15000000) return 3500000 + (g - 5000000) * 0.4;
    if (g <= 45000000) return 7500000 + (g - 15000000) * 0.15;
    if (g <= 100000000) return 12000000 + (g - 45000000) * 0.05;
    return 14750000 + (g - 100000000) * 0.02;
  }
  function incomeTax(t) {
    if (t <= 14000000) return t * 0.06;
    if (t <= 50000000) return t * 0.15 - 1260000;
    if (t <= 88000000) return t * 0.24 - 5760000;
    if (t <= 150000000) return t * 0.35 - 15440000;
    if (t <= 300000000) return t * 0.38 - 19940000;
    if (t <= 500000000) return t * 0.4 - 25940000;
    if (t <= 1000000000) return t * 0.42 - 35940000;
    return t * 0.45 - 65940000;
  }
  function taxCredit(tax) {
    if (tax <= 1300000) return tax * 0.55;
    return Math.min(715000 + (tax - 1300000) * 0.3, 740000);
  }
  function salaryCalc(sal, nontaxMonth, dep) {
    var taxableYear = Math.max(0, sal - nontaxMonth * 12);
    var ded = laborDed(taxableYear);
    var penYear = taxableYear * RATE_PEN;
    var base = Math.max(0, taxableYear - ded - 1500000 * dep - penYear);
    var tax = incomeTax(base);
    var decided = Math.max(0, tax - taxCredit(tax));
    var local = decided * 0.1;
    var monthlyTaxable = taxableYear / 12;
    var pen = monthlyTaxable * RATE_PEN;
    var hi = monthlyTaxable * RATE_HI;
    var lt = hi * RATE_LTC;
    var ei = monthlyTaxable * RATE_EI;
    var insurance = pen + hi + lt + ei;
    var taxMonth = (decided + local) / 12;
    var grossMonth = sal / 12;
    var dedMonth = insurance + taxMonth;
    return {
      grossMonth: grossMonth, pen: pen, hi: hi, lt: lt, ei: ei, insurance: insurance,
      taxMonth: taxMonth, dedMonth: dedMonth, net: grossMonth - dedMonth,
      taxYear: decided + local
    };
  }

  var s = {
    pay: document.getElementById("s-pay"),
    nontax: document.getElementById("s-nontax"),
    dep: document.getElementById("s-dep")
  };
  var sOut = {
    net: document.getElementById("s-net"),
    status: document.getElementById("s-status"),
    gross: document.getElementById("s-gross"),
    pen: document.getElementById("s-pen"),
    hi: document.getElementById("s-hi"),
    lt: document.getElementById("s-lt"),
    ei: document.getElementById("s-ei"),
    tax: document.getElementById("s-tax"),
    ded: document.getElementById("s-ded"),
    dedLabel: document.getElementById("s-ded-label"),
    tape: document.querySelector("#s-tape tbody")
  };
  var salaryDefaults = { pay: 42000000, nontax: 200000, dep: 1 };
  var TAPE_PAYS = [36000000, 42000000, 50000000, 60000000, 80000000];

  function minusWon(n) { return n > 0 ? "-" + won(n) : "—"; }

  function calcSalary() {
    var sal = num(s.pay);
    var nontax = num(s.nontax);
    var dep = Math.max(1, Math.round(num(s.dep) || 1));

    if (sal <= 0) {
      ["net", "gross", "pen", "hi", "lt", "ei", "tax", "ded"].forEach(function (k) { sOut[k].textContent = "—"; });
      sOut.dedLabel.textContent = "공제율 —";
      setStatus(sOut.status, "", "연봉을 넣으면 4대보험·소득세를 뺀 실수령액이 나옵니다.");
      sOut.tape.innerHTML = "";
      return;
    }

    var r = salaryCalc(sal, nontax, dep);
    sOut.net.textContent = won(r.net);
    sOut.gross.textContent = won(r.grossMonth);
    sOut.pen.textContent = minusWon(r.pen);
    sOut.hi.textContent = minusWon(r.hi);
    sOut.lt.textContent = minusWon(r.lt);
    sOut.ei.textContent = minusWon(r.ei);
    sOut.tax.textContent = minusWon(r.taxMonth);
    sOut.ded.textContent = minusWon(r.dedMonth);

    var dedRate = r.grossMonth > 0 ? r.dedMonth / r.grossMonth : 0;
    sOut.dedLabel.textContent = "공제율 " + pct(dedRate) + " · 연 " + won(r.taxYear) + " 소득세";
    setStatus(sOut.status, dedRate > 0.2 ? "warn" : "ok",
      "월 " + won(r.grossMonth) + " 중 " + won(r.dedMonth) + "(" + pct(dedRate) + ")이 빠지고 " +
      won(r.net) + "이 통장에 들어옵니다.");

    sOut.tape.innerHTML = TAPE_PAYS.map(function (p) {
      var x = salaryCalc(p, nontax, dep);
      var rate = x.grossMonth > 0 ? x.dedMonth / x.grossMonth : 0;
      var strong = p === sal ? ' style="font-weight:800"' : "";
      return "<tr" + strong + "><td>" + Math.round(p / 10000).toLocaleString("ko-KR") + "만</td><td>" + won(x.grossMonth) +
        "</td><td>-" + Math.round(x.dedMonth).toLocaleString("ko-KR") + "</td><td>" + won(x.net) + "</td></tr>";
    }).join("");
  }

  Object.keys(s).forEach(function (k) { s[k].addEventListener("input", calcSalary); });
  document.getElementById("s-reset").addEventListener("click", function () {
    s.pay.value = salaryDefaults.pay;
    s.nontax.value = salaryDefaults.nontax;
    s.dep.value = salaryDefaults.dep;
    s.pay.dispatchEvent(new Event("input", { bubbles: true }));
    calcSalary();
  });
  document.getElementById("s-copy").addEventListener("click", function () {
    var text = [
      "[뾰로롱 스튜디오 · 연봉 실수령]",
      "연봉 " + won(num(s.pay)) + " · 비과세 월 " + won(num(s.nontax)) + " · 부양가족 " + Math.max(1, Math.round(num(s.dep) || 1)) + "명",
      "월 총급여 " + sOut.gross.textContent + " → 4대보험 " + won(salaryCalc(num(s.pay), num(s.nontax), Math.max(1, Math.round(num(s.dep) || 1))).insurance) +
        " + 세금 " + sOut.tax.textContent,
      "월 실수령 " + sOut.net.textContent + " (" + sOut.dedLabel.textContent + ")",
      "https://bijko03.github.io/ppyororong-studio/tools/#salary"
    ].join("\n");
    copyText(text, this);
  });
  calcSalary();

  /* ═══════════════ ① 역마진 방지 ═══════════════ */
  var m = {
    supply: document.getElementById("m-supply"),
    ship: document.getElementById("m-ship"),
    fee: document.getElementById("m-fee"),
    ad: document.getElementById("m-ad"),
    target: document.getElementById("m-target"),
    price: document.getElementById("m-price")
  };
  var mOut = {
    net: document.getElementById("m-net"),
    status: document.getElementById("m-status"),
    statusText: document.getElementById("m-status-text"),
    rec: document.getElementById("m-rec"),
    be: document.getElementById("m-be"),
    cost: document.getElementById("m-cost"),
    feeAmt: document.getElementById("m-feeamt"),
    feeLabel: document.getElementById("m-fee-label"),
    rate: document.getElementById("m-rate"),
    tape: document.querySelector("#m-tape tbody")
  };
  var marginDefaults = { supply: 12000, ship: 3000, fee: 5.95, ad: 800, target: 20, price: 19900 };

  function setStatus(el, kind, text) {
    el.className = "status" + (kind ? " " + kind : "");
    el.querySelector(".ico").textContent = kind === "bad" ? "!" : kind === "warn" ? "!" : kind === "ok" ? "✓" : "•";
    el.querySelector("span:last-child").textContent = text;
  }

  function calcMargin() {
    var supply = num(m.supply), ship = num(m.ship), ad = num(m.ad), price = num(m.price);
    var fr = clampRate(num(m.fee) / 100);
    var targetRate = clampRate(num(m.target) / 100);
    var cost = supply + ship + ad;

    mOut.feeLabel.textContent = "판매가의 " + pct(fr);
    mOut.cost.textContent = cost > 0 ? won(cost) : "—";

    if (cost <= 0) {
      mOut.net.textContent = "—";
      mOut.net.classList.remove("neg");
      mOut.rec.textContent = "—";
      mOut.be.textContent = "—";
      mOut.feeAmt.textContent = "—";
      mOut.rate.textContent = "—";
      setStatus(mOut.status, "", "공급가를 넣으면 바로 계산됩니다.");
      mOut.tape.innerHTML = "";
      return;
    }

    var be = cost / (1 - fr);
    mOut.be.textContent = won(up(be));

    var denom = 1 - fr - targetRate;
    var rec = denom > 0.02 ? up(cost / denom) : 0;
    mOut.rec.textContent = rec > 0 ? won(rec) : "불가";

    var net = price > 0 ? price * (1 - fr) - cost : null;
    var rateNow = price > 0 ? (price * (1 - fr) - cost) / price : null;

    if (net === null) {
      mOut.net.textContent = "—";
      mOut.net.classList.remove("neg");
      mOut.feeAmt.textContent = "—";
      mOut.rate.textContent = "—";
      setStatus(mOut.status, "", "지금 파는 가격을 넣으면 역마진인지 바로 보여드립니다.");
      renderTape(be, rec, 0, cost, fr);
      return;
    }

    mOut.net.textContent = won(net);
    mOut.net.classList.toggle("neg", net < 0);
    mOut.feeAmt.textContent = "-" + won(price * fr);
    mOut.rate.textContent = pct(rateNow);

    var recNet = rec > 0 ? rec * (1 - fr) - cost : null;

    if (net < 0) {
      setStatus(mOut.status, "bad",
        "역마진입니다. 한 개에 " + won(Math.abs(net)) + "씩 손해 — " +
        won(up(be)) + " 아래로는 팔수록 마이너스입니다.");
    } else if (rec > 0 && rateNow < targetRate) {
      setStatus(mOut.status, "warn",
        "목표 " + Math.round(targetRate * 100) + "%에 못 미칩니다. 권장가 " + won(rec) +
        "으로 올리면 " + won(recNet) + " 남습니다.");
    } else if (rec === 0) {
      setStatus(mOut.status, "warn",
        "수수료율 + 목표 마진율이 100%를 넘습니다. 둘 중 하나를 낮춰 주세요.");
    } else {
      setStatus(mOut.status, "ok",
        "목표를 넘겼습니다. 이 가격이면 한 개에 " + won(net) + " 남습니다.");
    }
    renderTape(be, rec, price, cost, fr);
  }

  function renderTape(be, rec, price, cost, fr) {
    var rows = [];
    if (be > 0) rows.push({ v: up(be), tag: "본전" });
    if (rec > 0) rows.push({ v: rec, tag: "권장" });
    if (rec > 0) rows.push({ v: up(rec * 1.1), tag: "+10%" });
    if (price > 0) rows.push({ v: Math.round(price), tag: "내 판매가" });

    var seen = {}, out = [];
    rows.sort(function (a, b) { return a.v - b.v; }).forEach(function (r) {
      if (seen[r.v]) return;
      seen[r.v] = 1;
      out.push(r);
    });

    mOut.tape.innerHTML = out.map(function (r) {
      var net = r.v * (1 - fr) - cost;
      var rate = r.v > 0 ? (r.v * (1 - fr) - cost) / r.v : 0;
      var cls = r.tag === "내 판매가" ? ' class="now"' : "";
      return "<tr" + cls + "><td>" + r.v.toLocaleString("ko-KR") + "원" +
        '<span style="display:block;font-size:10.5px;font-weight:600;color:rgba(255,255,255,.45)">' + r.tag + "</span></td>" +
        "<td>" + Math.round(r.v * fr).toLocaleString("ko-KR") + "</td>" +
        '<td class="' + (net < 0 ? "neg" : "") + '">' + Math.round(net).toLocaleString("ko-KR") + "</td>" +
        "<td>" + (rate * 100).toFixed(1) + "%</td></tr>";
    }).join("");
  }

  Object.keys(m).forEach(function (k) { m[k].addEventListener("input", calcMargin); });
  document.getElementById("m-reset").addEventListener("click", function () {
    Object.keys(marginDefaults).forEach(function (k) { m[k].value = marginDefaults[k]; });
    m.fee.dispatchEvent(new Event("input", { bubbles: true }));
    calcMargin();
  });
  document.getElementById("m-copy").addEventListener("click", function () {
    var supply = num(m.supply), ship = num(m.ship), ad = num(m.ad);
    var text = [
      "[뾰로롱 스튜디오 · 역마진 계산]",
      "공급가 " + won(supply) + " / 배송비 " + won(ship) + " / 광고비 " + won(ad) + " → 원가 " + won(supply + ship + ad),
      "수수료 " + pct(clampRate(num(m.fee) / 100)) + " / 목표 마진 " + num(m.target) + "%",
      "손익분기 " + mOut.be.textContent + " / 권장 판매가 " + mOut.rec.textContent,
      "현재 판매가 " + won(num(m.price)) + " → 남는 돈 " + mOut.net.textContent + " (" + mOut.rate.textContent + ")",
      "https://bijko03.github.io/ppyororong-studio/tools/"
    ].join("\n");
    copyText(text, this);
  });
  calcMargin();

  /* ═══════════════ ② 외주 견적 ═══════════════ */
  var q = {
    hours: document.getElementById("q-hours"),
    rate: document.getElementById("q-rate"),
    fee: document.getElementById("q-fee"),
    vat: document.getElementById("q-vat"),
    wh: document.getElementById("q-wh"),
    goal: document.getElementById("q-goal")
  };
  var qOut = {
    net: document.getElementById("q-net"),
    status: document.getElementById("q-status"),
    base: document.getElementById("q-base"),
    vat: document.getElementById("q-vat-out"),
    total: document.getElementById("q-total"),
    feeAmt: document.getElementById("q-fee-amt"),
    feeLabel: document.getElementById("q-fee-label"),
    wh: document.getElementById("q-wh-amt"),
    perhour: document.getElementById("q-perhour"),
    goalRow: document.getElementById("q-goal-row"),
    goalOut: document.getElementById("q-goal-out")
  };
  var quoteDefaults = { hours: 12, rate: 30000, fee: 20, vat: true, wh: true, goal: 0 };

  function calcQuote() {
    var hours = num(q.hours), rate = num(q.rate);
    var fr = clampRate(num(q.fee) / 100);
    var vatOn = q.vat.checked, whOn = q.wh.checked;

    qOut.feeLabel.textContent = "견적가의 " + pct(fr);

    var base = Math.round(hours * rate);
    var vat = vatOn ? base * 0.1 : 0;
    var total = base + vat;
    var fee = base * fr;
    var wh = whOn ? total * 0.033 : 0;
    var net = base + vat - fee - wh;
    var perhour = hours > 0 ? net / hours : 0;

    qOut.base.textContent = base > 0 ? won(base) : "—";
    qOut.vat.textContent = vatOn ? won(vat) : "면세";
    qOut.total.textContent = base > 0 ? won(total) : "—";
    qOut.feeAmt.textContent = base > 0 ? "-" + won(fee) : "—";
    qOut.wh.textContent = whOn ? "-" + won(wh) : "미적용";
    qOut.net.textContent = base > 0 ? won(net) : "—";
    qOut.net.classList.toggle("neg", base > 0 && net < 0);
    qOut.perhour.textContent = base > 0 && hours > 0 ? won(perhour) + " / h" : "—";

    // 목표 실수령 역산
    var goal = num(q.goal);
    var denom = (1 + (vatOn ? 0.1 : 0)) * (1 - (whOn ? 0.033 : 0)) - fr;
    if (goal > 0 && denom > 0.02) {
      qOut.goalRow.hidden = false;
      qOut.goalOut.textContent = won(up(goal / denom, 1000));
    } else {
      qOut.goalRow.hidden = true;
    }

    if (base <= 0) {
      setStatus(qOut.status, "", "작업 시간과 시급을 넣으면 실수령액이 나옵니다.");
    } else if (net <= 0) {
      setStatus(qOut.status, "bad", "수수료·세금을 떼면 남는 게 없습니다. 견적가를 올려야 합니다.");
    } else if (rate > 0 && perhour < rate * 0.75) {
      setStatus(qOut.status, "warn",
        "실수령 기준 시급이 " + won(perhour) + "입니다. 부른 시급 " + won(rate) + "의 " +
        Math.round((perhour / rate) * 100) + "%만 손에 남습니다.");
    } else {
      setStatus(qOut.status, "ok",
        "시간당 " + won(perhour) + "이 남습니다. 견적가 " + won(base) + "으로 부르세요.");
    }
  }

  Object.keys(q).forEach(function (k) { q[k].addEventListener("input", calcQuote); });
  q.vat.addEventListener("change", calcQuote);
  q.wh.addEventListener("change", calcQuote);
  document.getElementById("q-reset").addEventListener("click", function () {
    q.hours.value = quoteDefaults.hours;
    q.rate.value = quoteDefaults.rate;
    q.fee.value = quoteDefaults.fee;
    q.vat.checked = quoteDefaults.vat;
    q.wh.checked = quoteDefaults.wh;
    q.goal.value = quoteDefaults.goal;
    q.fee.dispatchEvent(new Event("input", { bubbles: true }));
    calcQuote();
  });
  document.getElementById("q-copy").addEventListener("click", function () {
    var text = [
      "[뾰로롱 스튜디오 · 견적 계산]",
      num(q.hours) + "시간 × " + won(num(q.rate)) + " = 견적가 " + qOut.base.textContent,
      "부가세 " + (q.vat.checked ? "포함(10%)" : "미적용") + " / 플랫폼 수수료 " + num(q.fee) + "% / 원천징수 " + (q.wh.checked ? "3.3%" : "미적용"),
      "고객 결제 " + qOut.total.textContent + " → 실수령 " + qOut.net.textContent + " (" + qOut.perhour.textContent + ")",
      "https://bijko03.github.io/ppyororong-studio/tools/"
    ].join("\n");
    copyText(text, this);
  });
  calcQuote();

  /* ── 복사 ───────────────────────────────────────────── */
  function copyText(text, btn) {
    var done = function () {
      var old = btn.textContent;
      btn.textContent = "복사됨";
      setTimeout(function () { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else {
      fallback(text, done);
    }
  }
  function fallback(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { /* 무시 */ }
    document.body.removeChild(ta);
  }
})();

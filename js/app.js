(function () {
  "use strict";

  var config = window.CALC_CONFIG || {};
  var calc = window.RetirementCalc;
  var form = document.getElementById("calc-form");
  var results = document.getElementById("results");
  var errorsBox = document.getElementById("form-errors");
  var payoutTouched = false;
  var resizeTimer = null;

  var moneyFields = [
    "currentSavings",
    "annualContribution",
    "desiredMonthlyIncome",
    "ssMonthly",
    "pensionMonthly",
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function applyTheme() {
    var colors = config.colors || {};
    var root = document.documentElement;
    Object.keys(colors).forEach(function (key) {
      var cssName = key.replace(/[A-Z]/g, function (ch) {
        return "-" + ch.toLowerCase();
      });
      root.style.setProperty("--" + cssName, colors[key]);
    });
  }

  function applyBrand() {
    var name = config.agentName || "Heather";
    $("brand-name").textContent = config.brandName || name;
    $("brand-kicker").textContent = config.agentTitle || "Independent agent";
    document.title = "Retirement Income Gap Calculator | " + name;

    var logo = $("brand-logo");
    if (config.logoUrl) {
      logo.src = config.logoUrl;
    }
    logo.alt = name;

    $("cta-headline").textContent = config.ctaHeadline || "Let's close your gap";
    $("cta-support").textContent =
      config.ctaSupport ||
      "A conversation can help you review this illustration alongside your full income picture.";
    $("cta-book").textContent = config.ctaButton || "Book a call";

    var book = $("cta-book");
    var bookingUrl = (config.bookingUrl || "").trim();
    if (bookingUrl && bookingUrl.indexOf("YOUR-BOOKING-LINK") === -1) {
      book.href = bookingUrl;
      book.target = "_blank";
      book.rel = "noopener noreferrer";
    } else {
      book.href = "#contact";
      book.removeAttribute("target");
    }

    var phone = $("cta-phone");
    if (config.phone && config.phoneTel) {
      phone.hidden = false;
      phone.textContent = "Call " + config.phone;
      phone.href = "tel:" + config.phoneTel;
    } else {
      phone.hidden = true;
    }
  }

  function parseMoney(value) {
    if (typeof value !== "string") return Number(value);
    var cleaned = value.replace(/[^0-9.-]/g, "");
    if (cleaned === "" || cleaned === "-" || cleaned === ".") return NaN;
    return Number(cleaned);
  }

  function formatMoney(value, digits) {
    var n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: digits == null ? 0 : digits,
      minimumFractionDigits: digits == null ? 0 : digits,
    });
  }

  function formatPct(share) {
    return Math.round(share * 100) + "%";
  }

  function setMoneyValue(id, value) {
    $(id).value = Number(value).toLocaleString("en-US");
  }

  function fillDefaults() {
    var d = config.defaults || {};
    $("currentAge").value = d.currentAge;
    $("retirementAge").value = d.retirementAge;
    $("planToAge").value = d.planToAge;
    setMoneyValue("currentSavings", d.currentSavings);
    setMoneyValue("annualContribution", d.annualContribution);
    $("preReturnPct").value = d.preReturnPct;
    $("postReturnPct").value = d.postReturnPct;
    setMoneyValue("desiredMonthlyIncome", d.desiredMonthlyIncome);
    setMoneyValue("ssMonthly", d.ssMonthly);
    setMoneyValue("pensionMonthly", d.pensionMonthly);
    $("inflationPct").value = d.inflationPct;
    $("annuityAllocationPct").value = d.annuityAllocationPct;
    $("annuityAllocationOut").textContent = d.annuityAllocationPct + "%";
    syncPayoutFromAge();
  }

  function syncPayoutFromAge() {
    if (payoutTouched) return;
    var age = Number($("retirementAge").value);
    var rate = calc.payoutRateForAge(age, config.payoutRatesByAge);
    $("payoutRatePct").value = (Math.round(rate * 1000) / 10).toFixed(1);
  }

  function readForm() {
    return {
      currentAge: Number($("currentAge").value),
      retirementAge: Number($("retirementAge").value),
      planToAge: Number($("planToAge").value),
      currentSavings: parseMoney($("currentSavings").value),
      annualContribution: parseMoney($("annualContribution").value),
      preReturn: Number($("preReturnPct").value) / 100,
      postReturn: Number($("postReturnPct").value) / 100,
      desiredMonthlyIncome: parseMoney($("desiredMonthlyIncome").value),
      ssMonthly: parseMoney($("ssMonthly").value),
      pensionMonthly: parseMoney($("pensionMonthly").value),
      inflation: Number($("inflationPct").value) / 100,
      annuityAllocation: Number($("annuityAllocationPct").value) / 100,
      payoutRate: Number($("payoutRatePct").value) / 100,
    };
  }

  function showErrors(errors) {
    if (!errors || !errors.length) {
      errorsBox.hidden = true;
      errorsBox.innerHTML = "";
      return;
    }
    errorsBox.hidden = false;
    errorsBox.innerHTML =
      "<p>Please check these entries:</p><ul>" +
      errors
        .map(function (msg) {
          return "<li>" + msg + "</li>";
        })
        .join("") +
      "</ul>";
  }

  function lastsText(plan, planToAge) {
    if (plan.lasts) return "Through age " + planToAge;
    if (plan.depletionAge) return "Age " + plan.depletionAge;
    return "Before the plan-to age";
  }

  function renderShare(plan) {
    var guaranteed = Math.round(plan.guaranteedShare * 100);
    var risk = Math.max(0, 100 - guaranteed);
    $("share-guaranteed-bar").style.width = guaranteed + "%";
    $("share-risk-bar").style.width = risk + "%";
    $("share-guaranteed-label").textContent = guaranteed + "%";
    $("share-risk-label").textContent = risk + "%";
    $("share-bar").setAttribute(
      "aria-label",
      "Guaranteed income " + guaranteed + " percent, at-risk income " + risk + " percent"
    );
  }

  function renderChart(result) {
    var wrap = $("chart-wrap");
    var points = result.chart || [];
    if (!points.length) {
      wrap.innerHTML = "";
      return;
    }

    var width = 720;
    var height = 320;
    var pad = { top: 28, right: 16, bottom: 42, left: 64 };
    var innerW = width - pad.left - pad.right;
    var innerH = height - pad.top - pad.bottom;
    var minAge = points[0].age;
    var maxAge = points[points.length - 1].age;
    var maxVal = 0;
    points.forEach(function (p) {
      maxVal = Math.max(maxVal, p.withoutAnnuity, p.withAnnuity);
    });
    if (maxVal <= 0) maxVal = 1;
    maxVal = maxVal * 1.08;

    function x(age) {
      if (maxAge === minAge) return pad.left;
      return pad.left + ((age - minAge) / (maxAge - minAge)) * innerW;
    }
    function y(value) {
      return pad.top + innerH - (Math.max(0, value) / maxVal) * innerH;
    }
    function pathFor(key) {
      return points
        .map(function (p, i) {
          return (i === 0 ? "M" : "L") + x(p.age).toFixed(1) + " " + y(p[key]).toFixed(1);
        })
        .join(" ");
    }

    var yTicks = 4;
    var grid = "";
    for (var t = 0; t <= yTicks; t++) {
      var value = (maxVal * t) / yTicks;
      var yy = y(value);
      grid +=
        '<line x1="' +
        pad.left +
        '" y1="' +
        yy +
        '" x2="' +
        (width - pad.right) +
        '" y2="' +
        yy +
        '" stroke="#e2d8c8" />';
      grid +=
        '<text x="' +
        (pad.left - 8) +
        '" y="' +
        (yy + 4) +
        '" text-anchor="end" font-size="11" fill="#5c676c">' +
        compactMoney(value) +
        "</text>";
    }

    var xLabels = "";
    var ageStep = maxAge - minAge > 30 ? 10 : 5;
    for (var age = minAge; age <= maxAge; age += ageStep) {
      xLabels +=
        '<text x="' +
        x(age) +
        '" y="' +
        (height - 16) +
        '" text-anchor="middle" font-size="11" fill="#5c676c">' +
        age +
        "</text>";
    }
    if ((maxAge - minAge) % ageStep !== 0) {
      xLabels +=
        '<text x="' +
        x(maxAge) +
        '" y="' +
        (height - 16) +
        '" text-anchor="middle" font-size="11" fill="#5c676c">' +
        maxAge +
        "</text>";
    }

    var markers = "";
    if (result.baseline.depletionAge) {
      markers += marker(result.baseline.depletionAge, "var(--chart-without)", "Without " + result.baseline.depletionAge, 12);
    }
    if (result.scenario.depletionAge) {
      var withLabelY = result.scenario.depletionAge === result.baseline.depletionAge ? 24 : 24;
      markers += marker(result.scenario.depletionAge, "var(--chart-with)", "With " + result.scenario.depletionAge, withLabelY);
    }

    function marker(age, color, label, labelOffset) {
      var xx = x(age);
      var anchor = age > maxAge - 4 ? "end" : age < minAge + 4 ? "start" : "middle";
      return (
        '<line x1="' +
        xx +
        '" y1="' +
        pad.top +
        '" x2="' +
        xx +
        '" y2="' +
        (pad.top + innerH) +
        '" stroke="' +
        color +
        '" stroke-dasharray="4 4" />' +
        '<text x="' +
        xx +
        '" y="' +
        (pad.top + labelOffset) +
        '" text-anchor="' +
        anchor +
        '" font-size="10" fill="' +
        color +
        '">' +
        label +
        "</text>"
      );
    }

    wrap.innerHTML =
      '<svg viewBox="0 0 ' +
      width +
      " " +
      height +
      '" role="img" aria-labelledby="chart-title chart-desc">' +
      '<title id="chart-title">Projected invested savings with and without the annuity illustration</title>' +
      '<desc id="chart-desc">Line chart of savings in today\'s dollars from current age to plan-to age.</desc>' +
      grid +
      markers +
      '<path d="' +
      pathFor("withoutAnnuity") +
      '" fill="none" stroke="var(--chart-without)" stroke-width="3" />' +
      '<path d="' +
      pathFor("withAnnuity") +
      '" fill="none" stroke="var(--chart-with)" stroke-width="3" />' +
      xLabels +
      "</svg>" +
      '<div class="share-legend" aria-hidden="true">' +
      '<p><span class="swatch" style="background:var(--chart-without)"></span> Without annuity illustration</p>' +
      '<p><span class="swatch" style="background:var(--chart-with)"></span> With annuity illustration</p>' +
      "</div>";

    var rows = points
      .filter(function (p, i) {
        return i === 0 || p.age % 5 === 0 || i === points.length - 1 || p.phase === "retirement-start";
      })
      .map(function (p) {
        return (
          "<tr><td>" +
          p.age +
          "</td><td>" +
          formatMoney(p.withoutAnnuity) +
          "</td><td>" +
          formatMoney(p.withAnnuity) +
          "</td></tr>"
        );
      })
      .join("");

    $("chart-table").innerHTML =
      "<table><thead><tr><th>Age</th><th>Without annuity</th><th>With annuity</th></tr></thead><tbody>" +
      rows +
      "</tbody></table>";
  }

  function compactMoney(value) {
    if (value >= 1000000) return "$" + (value / 1000000).toFixed(1) + "m";
    if (value >= 1000) return "$" + Math.round(value / 1000) + "k";
    return "$" + Math.round(value);
  }

  function render(result) {
    var planToAge = result.input.planToAge;
    var baseline = result.baseline;
    var scenario = result.scenario;
    var showingAnnuity = result.input.annuityAllocation > 0;
    var focus = showingAnnuity ? scenario : baseline;
    var hero = $("result-hero");

    results.hidden = false;
    showErrors([]);

    if (focus.lasts) {
      hero.classList.add("is-covered");
      $("gap-kicker").textContent = "Illustrated monthly income gap";
      $("monthly-gap").textContent = formatMoney(0);
      $("gap-sub").textContent =
        "Under these assumptions, savings plus guaranteed income cover the desired income through age " +
        planToAge +
        ".";
    } else {
      hero.classList.remove("is-covered");
      $("gap-kicker").textContent = "Illustrated monthly income gap";
      $("monthly-gap").textContent = formatMoney(focus.monthlyGapToday);
      $("gap-sub").textContent =
        "In today’s dollars, this is the monthly income that may be uncovered after savings can no longer fill the gap.";
    }

    $("depletion-age").textContent = lastsText(focus, planToAge);
    $("depletion-note").textContent = focus.lasts
      ? "The illustration keeps savings above zero through the plan-to age."
      : "This is the first age at which savings cannot fully cover the income drawn from them.";

    $("total-shortfall").textContent = formatMoney(focus.totalShortfallToday);
    $("savings-at-retirement").textContent = formatMoney(result.savingsAtRetirement);
    $("savings-note").textContent =
      "About " +
      formatMoney(result.savingsAtRetirementToday) +
      " in today’s dollars, before any annuity illustration.";

    renderShare(focus);

    $("annuityAllocationOut").textContent = Math.round(result.input.annuityAllocation * 100) + "%";
    $("annuity-premium").textContent = formatMoney(scenario.annuityPremium);
    $("annuity-income").textContent = formatMoney(scenario.annuityMonthlyIncome) + " / month at retirement";

    $("compare-without-gap").textContent = "Monthly gap: " + formatMoney(baseline.monthlyGapToday);
    $("compare-without-age").textContent = "Savings may run out: " + lastsText(baseline, planToAge);
    $("compare-without-shortfall").textContent =
      "Total shortfall: " + formatMoney(baseline.totalShortfallToday);

    $("compare-with-gap").textContent = "Monthly gap: " + formatMoney(scenario.monthlyGapToday);
    $("compare-with-age").textContent = "Savings may run out: " + lastsText(scenario, planToAge);
    $("compare-with-shortfall").textContent =
      "Total shortfall: " + formatMoney(scenario.totalShortfallToday);

    if (showingAnnuity && scenario.monthlyGapToday < baseline.monthlyGapToday) {
      $("results-lead").textContent =
        "With " +
        Math.round(result.input.annuityAllocation * 100) +
        "% of savings in the annuity illustration, the monthly gap is " +
        formatMoney(baseline.monthlyGapToday - scenario.monthlyGapToday) +
        " smaller than the no-annuity illustration. Remaining invested savings can still run out, and the illustrated annuity income is level for life.";
    } else if (showingAnnuity) {
      $("results-lead").textContent =
        "The annuity illustration changes how income is covered. Compare the monthly gap, shortfall, and how long remaining savings last.";
    } else {
      $("results-lead").textContent =
        "These results use no annuity illustration. Move the slider to see how a guaranteed lifetime income illustration could change the picture.";
    }

    renderChart(result);
    publishHeight();
  }

  function update() {
    syncPayoutFromAge();
    var result = calc.project(readForm());
    if (!result.ok) {
      results.hidden = true;
      showErrors(result.errors);
      publishHeight();
      return;
    }
    render(result);
  }

  function publishHeight() {
    var height = Math.ceil(
      Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, document.body.offsetHeight)
    );
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: "retirement-calculator-resize",
          height: height,
        },
        "*"
      );
    }
  }

  function scheduleHeight() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(publishHeight, 50);
  }

  function bindMoneyFormatting() {
    moneyFields.forEach(function (id) {
      var input = $(id);
      input.addEventListener("blur", function () {
        var n = parseMoney(input.value);
        if (Number.isFinite(n)) input.value = Math.round(n).toLocaleString("en-US");
      });
    });
  }

  applyTheme();
  applyBrand();
  fillDefaults();
  bindMoneyFormatting();

  form.addEventListener("input", function (event) {
    if (event.target && event.target.id === "payoutRatePct") payoutTouched = true;
    if (event.target && event.target.id === "retirementAge") syncPayoutFromAge();
    if (event.target && event.target.id === "annuityAllocationPct") {
      $("annuityAllocationOut").textContent = event.target.value + "%";
    }
    update();
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    update();
  });

  $("annuityAllocationPct").addEventListener("input", update);
  $("payoutRatePct").addEventListener("input", function () {
    payoutTouched = true;
    update();
  });

  window.addEventListener("resize", scheduleHeight);
  window.addEventListener("load", function () {
    update();
    publishHeight();
  });

  if (window.ResizeObserver) {
    new ResizeObserver(scheduleHeight).observe(document.body);
  }

  update();
})();

(function () {
  "use strict";

  var config = window.CALC_CONFIG || {};
  var calc = window.RetirementCalc;
  var lead = window.RetirementLead;
  var form = document.getElementById("calc-form");
  var results = document.getElementById("results");
  var errorsBox = document.getElementById("form-errors");
  var payoutTouched = false;
  var resizeTimer = null;
  var latestResult = null;
  var latestReportHtml = "";
  var bookingContact = null;

  var moneyFields = [
    "pretaxSavings",
    "rothSavings",
    "taxableSavings",
    "cashValueSavings",
    "annualContribution",
    "desiredMonthlyIncome",
    "ssMonthly",
    "pensionMonthly",
  ];

  var blankAsZero = {
    pretaxSavings: true,
    rothSavings: true,
    taxableSavings: true,
    cashValueSavings: true,
    annualContribution: true,
    pensionMonthly: true,
  };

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

  function bookingHref() {
    var bookingUrl = (config.bookingUrl || "").trim();
    if (!bookingUrl) return "#contact";
    if (!bookingContact || bookingUrl.indexOf("http") !== 0) return bookingUrl;
    try {
      var url = new URL(bookingUrl);
      if (bookingContact.name) url.searchParams.set("name", bookingContact.name);
      if (bookingContact.email) url.searchParams.set("email", bookingContact.email);
      return url.toString();
    } catch (err) {
      return bookingUrl;
    }
  }

  function applyBookingLinks() {
    var href = bookingHref();
    var external = href.indexOf("http") === 0;
    document.querySelectorAll(".js-book").forEach(function (book) {
      book.href = href;
      if (external) {
        book.target = "_blank";
        book.rel = "noopener noreferrer";
      } else {
        book.removeAttribute("target");
        book.removeAttribute("rel");
      }
    });
  }

  function applyBrand() {
    var name = config.agentName || "Heather Allred";
    var brand = config.brandName || "The Fiduciary Firm";
    document.title = config.pageTitle || "Will Your Retirement Savings Last? | " + brand;

    var homeUrl = (config.homeUrl || "").trim() || "https://www.thefiduciaryfirm.com";
    document.querySelectorAll(".js-home").forEach(function (link) {
      link.href = homeUrl;
      link.removeAttribute("target");
      link.removeAttribute("rel");
    });

    var logo = $("brand-logo");
    if (logo) {
      if (config.logoUrl) logo.src = config.logoUrl;
      logo.alt = brand;
    }

    document.querySelectorAll(".js-agent-talk").forEach(function (el) {
      el.textContent = "Talk with " + name;
    });
    document.querySelectorAll(".js-brand-name").forEach(function (el) {
      el.textContent = brand;
    });
    document.querySelectorAll(".js-agent-title").forEach(function (el) {
      el.textContent = config.agentTitle || "";
      el.hidden = !config.agentTitle;
    });

    $("cta-headline").textContent = config.ctaHeadline || "Let's review your options together.";
    $("cta-support").textContent =
      config.ctaSupport ||
      "A conversation can help you review this illustration alongside your full income picture.";

    applyBookingLinks();
    $("cta-book").textContent = config.ctaButton || "Book a call";
    if ($("lead-book")) $("lead-book").textContent = config.ctaButton || "Book a call";
    if ($("lead-thanks-heading")) {
      $("lead-thanks-heading").textContent = "Thanks! Your report is ready.";
    }
    if ($("lead-thanks-copy")) {
      $("lead-thanks-copy").textContent =
        name + " will follow up with you. Save the report, share it with your spouse, or bring it to your no-obligation review.";
    }
    if ($("lead-intro")) {
      $("lead-intro").textContent =
        "Your personal report shows where your retirement income could fall short, what Medicare's IRMAA surcharge could cost you, and how each illustration compares with doing nothing, including the tradeoffs. Save it, share it with your spouse, or bring it to your no-obligation review with " +
        name.split(" ")[0] +
        ".";
    }
    if ($("lead-consent-text")) {
      $("lead-consent-text").textContent = (lead && lead.PHONE_CONSENT_TEXT) || $("lead-consent-text").textContent;
    }
    if ($("lead-privacy")) {
      $("lead-privacy").textContent = (lead && lead.PRIVACY_NOTE) || $("lead-privacy").textContent;
    }
    var privacyUrl = (config.privacyPolicyUrl || "").trim();
    document.querySelectorAll(".js-privacy-policy").forEach(function (link) {
      if (privacyUrl) {
        link.hidden = false;
        link.href = privacyUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } else {
        link.hidden = true;
        link.removeAttribute("href");
      }
    });
    var leadBox = $("lead-capture");
    if (leadBox) leadBox.hidden = !(config.leadCapture && config.leadCapture.enabled);

    var showPhone = Boolean(config.phone && config.phoneTel);
    document.querySelectorAll(".js-phone").forEach(function (phone) {
      if (showPhone) {
        phone.hidden = false;
        phone.textContent = "Call " + config.phone;
        phone.href = "tel:" + config.phoneTel;
      } else {
        phone.hidden = true;
      }
    });

    var irmaa = config.irmaa || {};
    $("irmaa-source").textContent =
      "IRMAA figures on this page are the " +
      (irmaa.year || 2027) +
      " Medicare income-related amounts. " +
      (irmaa.source || "Source: CMS and SSA.") +
      " Required minimum distributions use the IRS Uniform Lifetime Table.";
  }

  function parseMoney(value) {
    if (typeof value !== "string") return Number(value);
    var cleaned = value.replace(/[^0-9.-]/g, "");
    if (cleaned === "" || cleaned === "-" || cleaned === ".") return NaN;
    return Number(cleaned);
  }

  function readMoney(id) {
    var raw = $(id).value;
    if (blankAsZero[id] && String(raw).trim() === "") return 0;
    return parseMoney(raw);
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

  function setMoneyValue(id, value) {
    $(id).value = Number(value).toLocaleString("en-US");
  }

  function filingStatus() {
    var checked = form.querySelector('input[name="filingStatus"]:checked');
    return checked ? checked.value : "single";
  }

  function livedWithSpouse() {
    var checked = form.querySelector('input[name="livedWithSpouse"]:checked');
    return !checked || checked.value !== "no";
  }

  function syncMfsFollowup() {
    var box = $("mfs-lived");
    if (box) box.hidden = filingStatus() !== "marriedSeparate";
  }

  function fillDefaults() {
    var d = config.defaults || {};
    $("currentAge").value = d.currentAge;
    $("retirementAge").value = d.retirementAge;
    $("planToAge").value = d.planToAge;
    setMoneyValue("pretaxSavings", d.pretaxSavings);
    setMoneyValue("rothSavings", d.rothSavings);
    setMoneyValue("taxableSavings", d.taxableSavings);
    setMoneyValue("cashValueSavings", d.cashValueSavings);
    setMoneyValue("annualContribution", d.annualContribution);
    $("preReturnPct").value = d.preReturnPct;
    $("postReturnPct").value = d.postReturnPct;
    setMoneyValue("desiredMonthlyIncome", d.desiredMonthlyIncome);
    setMoneyValue("ssMonthly", d.ssMonthly);
    setMoneyValue("pensionMonthly", d.pensionMonthly);
    $("inflationPct").value = d.inflationPct;
    $("annuityAllocationPct").value = d.annuityAllocationPct;
    $("annuityAllocationOut").textContent = d.annuityAllocationPct + "%";
    if ($("wholeLifePretaxSharePct")) {
      var wholeLifePct = d.wholeLifePretaxSharePct != null ? d.wholeLifePretaxSharePct : Math.round((config.wholeLifePretaxShare || 0.15) * 100);
      $("wholeLifePretaxSharePct").value = wholeLifePct;
      $("wholeLifePretaxShareOut").textContent = wholeLifePct + "%";
    }
    var filing = form.querySelector('input[name="filingStatus"][value="' + (d.filingStatus || "single") + '"]');
    if (filing) filing.checked = true;
    var lived = form.querySelector('input[name="livedWithSpouse"][value="' + (d.livedWithSpouse === false ? "no" : "yes") + '"]');
    if (lived) lived.checked = true;
    syncMfsFollowup();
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
      pretaxSavings: readMoney("pretaxSavings"),
      rothSavings: readMoney("rothSavings"),
      taxableSavings: readMoney("taxableSavings"),
      cashValueSavings: readMoney("cashValueSavings"),
      annualContribution: readMoney("annualContribution"),
      preReturn: Number($("preReturnPct").value) / 100,
      postReturn: Number($("postReturnPct").value) / 100,
      desiredMonthlyIncome: parseMoney($("desiredMonthlyIncome").value),
      ssMonthly: parseMoney($("ssMonthly").value),
      pensionMonthly: readMoney("pensionMonthly"),
      inflation: Number($("inflationPct").value) / 100,
      annuityAllocation: Number($("annuityAllocationPct").value) / 100,
      wholeLifePretaxShare: $("wholeLifePretaxSharePct") ? Number($("wholeLifePretaxSharePct").value) / 100 : config.wholeLifePretaxShare,
      payoutRate: Number($("payoutRatePct").value) / 100,
      filingStatus: filingStatus(),
      livedWithSpouse: livedWithSpouse(),
      rules: {
        illustrationYear: config.illustrationYear,
        medicareAge: config.medicareAge,
        irmaaLookbackYears: config.irmaaLookbackYears,
      ssTaxableShare: config.ssTaxableShare,
      taxableGainShare: config.taxableGainShare,
      retirementIncomeTaxRate: config.retirementIncomeTaxRate,
      capitalGainsTaxRate: config.capitalGainsTaxRate,
      conversionTaxRate: config.conversionTaxRate,
      wholeLifeTaxRate: config.wholeLifeTaxRate,
      wholeLifePretaxShare: config.wholeLifePretaxShare,
      wholeLifeCreditRate: config.wholeLifeCreditRate,
      wholeLifePremiumReductionByYear: config.wholeLifePremiumReductionByYear,
      sampleAnnuityAllocation: config.sampleAnnuityAllocation,
      irmaa: config.irmaa,
      uniformLifetime: config.uniformLifetime,
      },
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

  function tierLabel(tier) {
    if (!tier) return "no IRMAA tier";
    return "IRMAA tier " + tier;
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
      "Guaranteed or fixed income " + guaranteed + " percent, at-risk income " + risk + " percent"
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
        '<line x1="' + pad.left + '" y1="' + yy + '" x2="' + (width - pad.right) + '" y2="' + yy + '" stroke="#e2d8c8" />';
      grid +=
        '<text x="' + (pad.left - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#5c676c">' +
        compactMoney(value) +
        "</text>";
    }

    var xLabels = "";
    var ageStep = maxAge - minAge > 30 ? 10 : 5;
    for (var age = minAge; age <= maxAge; age += ageStep) {
      xLabels +=
        '<text x="' + x(age) + '" y="' + (height - 16) + '" text-anchor="middle" font-size="11" fill="#5c676c">' + age + "</text>";
    }
    if ((maxAge - minAge) % ageStep !== 0) {
      xLabels +=
        '<text x="' + x(maxAge) + '" y="' + (height - 16) + '" text-anchor="middle" font-size="11" fill="#5c676c">' + maxAge + "</text>";
    }

    var markers = "";
    if (result.baseline.depletionAge) {
      markers += marker(result.baseline.depletionAge, "var(--chart-without)", "Without " + result.baseline.depletionAge, 12);
    }
    if (result.scenario.depletionAge) {
      markers += marker(result.scenario.depletionAge, "var(--chart-with)", "With " + result.scenario.depletionAge, 24);
    }

    function marker(age, color, label, labelOffset) {
      var xx = x(age);
      var anchor = age > maxAge - 4 ? "end" : age < minAge + 4 ? "start" : "middle";
      return (
        '<line x1="' + xx + '" y1="' + pad.top + '" x2="' + xx + '" y2="' + (pad.top + innerH) + '" stroke="' + color + '" stroke-dasharray="4 4" />' +
        '<text x="' + xx + '" y="' + (pad.top + labelOffset) + '" text-anchor="' + anchor + '" font-size="10" fill="' + color + '">' + label + "</text>"
      );
    }

    wrap.innerHTML =
      '<svg viewBox="0 0 ' + width + " " + height + '" role="img" aria-labelledby="chart-title chart-desc">' +
      '<title id="chart-title">Projected invested savings with and without the annuity illustration</title>' +
      '<desc id="chart-desc">Line chart of savings in today\'s dollars from current age to plan-to age.</desc>' +
      grid + markers +
      '<path d="' + pathFor("withoutAnnuity") + '" fill="none" stroke="var(--chart-without)" stroke-width="3" />' +
      '<path d="' + pathFor("withAnnuity") + '" fill="none" stroke="var(--chart-with)" stroke-width="3" />' +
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
        return "<tr><td>" + p.age + "</td><td>" + formatMoney(p.withoutAnnuity) + "</td><td>" + formatMoney(p.withAnnuity) + "</td></tr>";
      })
      .join("");

    $("chart-table").innerHTML =
      "<table><thead><tr><th>Age</th><th>Without annuity</th><th>With annuity</th></tr></thead><tbody>" + rows + "</tbody></table>";
  }

  function compactMoney(value) {
    if (value >= 1000000) return "$" + (value / 1000000).toFixed(1) + "m";
    if (value >= 1000) return "$" + Math.round(value / 1000) + "k";
    return "$" + Math.round(value);
  }

  function monthlyFromSavings(result, focus) {
    var guaranteed =
      result.input.ssMonthly +
      result.input.pensionMonthly +
      (focus.annuitySpendableMonthlyToday != null ? focus.annuitySpendableMonthlyToday : focus.annuityMonthlyToday || 0) +
      (focus.nonqualifiedSpendableAnnual != null
        ? focus.nonqualifiedSpendableAnnual / 12
        : focus.nonqualifiedAnnualIncome
          ? focus.nonqualifiedAnnualIncome / 12
          : 0);
    return Math.max(0, result.input.desiredMonthlyIncome - guaranteed);
  }

  function renderPain(result, focus, planToAge) {
    var gapCard = $("pain-gap-card");
    var ageCard = $("pain-age-card");
    var fromSavings = monthlyFromSavings(result, focus);

    if (fromSavings > 0.5) {
      gapCard.classList.remove("is-covered");
      $("pain-gap").textContent =
        formatMoney(fromSavings) +
        " of the monthly income you want isn't covered by guaranteed or fixed income. It has to come from your savings.";
      $("pain-gap-note").textContent = "What would you cut if the market dropped the year you retire?";
    } else {
      gapCard.classList.add("is-covered");
      $("pain-gap").textContent =
        "The monthly income you want could be covered by Social Security, pension, and any illustrated lifetime income.";
      $("pain-gap-note").textContent = "How much of your retirement income would you want guaranteed or fixed?";
    }

    if (focus.lasts) {
      ageCard.classList.add("is-covered");
      $("pain-age").textContent =
        "Your savings could last through age " +
        planToAge +
        ". About " +
        formatMoney(fromSavings) +
        " a month would still depend on your savings and the market.";
      $("pain-age-note").textContent = "How long would you want your money to last?";
    } else if (focus.depletionAge) {
      ageCard.classList.remove("is-covered");
      $("pain-age").textContent = "Your savings could run out at age " + focus.depletionAge + ".";
      $("pain-age-note").textContent = "How long would you want your money to last?";
    } else {
      ageCard.classList.remove("is-covered");
      $("pain-age").textContent = "Your savings could run out before age " + planToAge + ".";
      $("pain-age-note").textContent = "How long would you want your money to last?";
    }

    if (focus.totalShortfallToday > 0.5) {
      $("pain-total-card").classList.remove("is-covered");
      $("pain-total").textContent =
        "After that, you could be about " + formatMoney(focus.totalShortfallToday) + " short.";
      $("pain-total-note").textContent =
        "That estimated shortfall is the income savings could no longer supply through age " + planToAge + ", in today’s dollars.";
    } else {
      $("pain-total-card").classList.add("is-covered");
      $("pain-total").textContent =
        "Under these estimates, savings could keep supplying that income through age " + planToAge + ".";
      $("pain-total-note").textContent = "A different return or a longer life could change that picture.";
    }

    var irmaaTotal = focus.irmaa.totalToday;
    var peak = focus.irmaa.peakYear;
    if (irmaaTotal > 0.5) {
      $("pain-irmaa-card").classList.remove("is-covered");
      $("pain-irmaa").textContent =
        "You could pay about " + formatMoney(irmaaTotal) + " in extra Medicare premiums.";
      $("pain-irmaa-note").textContent =
        "In the highest illustrated year, that could be about " +
        formatMoney(peak.yearlyTotal) +
        " a year out of your pocket. IRMAA is a Medicare surcharge for higher incomes. This estimate is in today’s dollars, and the surcharge uses income from two years earlier." +
        mfsNote(result);
    } else {
      $("pain-irmaa-card").classList.add("is-covered");
      $("pain-irmaa").textContent =
        "Under these estimates, extra Medicare premiums could be about $0 over retirement.";
      $("pain-irmaa-note").textContent =
        "IRMAA is a Medicare surcharge for higher incomes. This estimate uses the " +
        focus.irmaa.year +
        " brackets and the income illustrated here. Actual premiums can differ." +
        mfsNote(result);
    }
  }

  function mfsNote(result) {
    if (!result || result.input.filingStatus !== "marriedSeparate") return "";
    if (result.input.livedWithSpouse) {
      return " Filing separately after living with a spouse at any time during the year could trigger a higher Medicare surcharge at a much lower income. That is worth reviewing with Heather.";
    }
    return " Because you did not live with your spouse during the year, this illustration uses the individual Medicare IRMAA brackets.";
  }

  function signedMoney(delta) {
    var amount = formatMoney(Math.abs(delta));
    if (Math.abs(delta) < 0.5) return "about the same";
    return (delta > 0 ? "about " + amount + " lower" : "about " + amount + " higher");
  }

  function strategyDifference(baseline, strategy) {
    var irmaaDelta = baseline.irmaa.totalToday - strategy.irmaa.totalToday;
    var incomeDelta = baseline.totalShortfallToday - strategy.totalShortfallToday;
    var surcharge =
      Math.abs(irmaaDelta) < 0.5
        ? "Your estimated Medicare surcharge stays about the same."
        : irmaaDelta > 0
          ? "Lowers your estimated Medicare surcharge by about " + formatMoney(irmaaDelta) + "."
          : "Raises your estimated Medicare surcharge by about " + formatMoney(Math.abs(irmaaDelta)) + ".";
    var shortfall =
      Math.abs(incomeDelta) < 0.5
        ? "The estimated shortfall after savings run out stays about the same."
        : incomeDelta > 0
          ? "The estimated shortfall after savings run out is about " + formatMoney(incomeDelta) + " lower."
          : "The estimated shortfall after savings run out is about " + formatMoney(Math.abs(incomeDelta)) + " higher.";
    return surcharge + " " + shortfall;
  }

  function neitherHelps(baseline, strategy) {
    return (
      Math.abs(baseline.irmaa.totalToday - strategy.irmaa.totalToday) < 0.5 &&
      Math.abs(baseline.totalShortfallToday - strategy.totalShortfallToday) < 0.5
    );
  }

  function renderWholeLifeFacts(baseline, wholeLife) {
    if (!$("cv-funded")) return;
    $("cv-funded").textContent = formatMoney(wholeLife.wholeLifeFunded);
    $("cv-tax").textContent = formatMoney(wholeLife.wholeLifeTaxTotal);
    var irmaaDelta = baseline.irmaa.totalToday - wholeLife.irmaa.totalToday;
    var shortfallDelta = baseline.totalShortfallToday - wholeLife.totalShortfallToday;
    $("cv-irmaa-change").textContent =
      Math.abs(irmaaDelta) < 0.5
        ? "About the same"
        : irmaaDelta > 0
          ? "About " + formatMoney(irmaaDelta) + " lower"
          : "About " + formatMoney(Math.abs(irmaaDelta)) + " higher";
    $("cv-shortfall-change").textContent =
      Math.abs(shortfallDelta) < 0.5
        ? "About the same"
        : shortfallDelta > 0
          ? "About " + formatMoney(shortfallDelta) + " lower"
          : "About " + formatMoney(Math.abs(shortfallDelta)) + " higher";

    var baseIrmaa = Math.max(0, baseline.irmaa.totalToday);
    var strategyIrmaa = Math.max(0, wholeLife.irmaa.totalToday);
    var scale = Math.max(baseIrmaa, strategyIrmaa, 1);
    $("cv-irmaa-base").textContent = formatMoney(baseIrmaa);
    $("cv-irmaa-strategy").textContent = formatMoney(strategyIrmaa);
    $("cv-irmaa-base-bar").style.width = Math.round((baseIrmaa / scale) * 100) + "%";
    $("cv-irmaa-strategy-bar").style.width = Math.round((strategyIrmaa / scale) * 100) + "%";
    $("cv-irmaa-visual").setAttribute(
      "aria-label",
      "Estimated Medicare surcharge " + formatMoney(baseIrmaa) + " with doing nothing, and " + formatMoney(strategyIrmaa) + " with this whole life illustration"
    );
  }

  function changePhrase(delta, lowerWord, higherWord) {
    if (Math.abs(delta) < 0.5) return "about the same";
    return "about " + formatMoney(Math.abs(delta)) + " " + (delta > 0 ? lowerWord : higherWord);
  }

  function tradeoffHeadline(baseline, strategy, fallback) {
    var irmaaDelta = baseline.irmaa.totalToday - strategy.irmaa.totalToday;
    var shortfallDelta = baseline.totalShortfallToday - strategy.totalShortfallToday;
    var irmaaMoved = Math.abs(irmaaDelta) >= 0.5;
    var shortfallMoved = Math.abs(shortfallDelta) >= 0.5;
    var bothImprove = irmaaDelta > 0.5 && shortfallDelta > 0.5;
    if (irmaaMoved && shortfallMoved && !bothImprove) {
      return (
        "In this illustration, the estimated Medicare surcharge is " +
        changePhrase(irmaaDelta, "lower", "higher") +
        ", while the estimated shortfall after savings run out is " +
        changePhrase(shortfallDelta, "lower", "higher") +
        "."
      );
    }
    return strategyBenefit(baseline, strategy, fallback);
  }

  function strategyBenefit(baseline, strategy, fallback) {
    var irmaaDelta = baseline.irmaa.totalToday - strategy.irmaa.totalToday;
    var shortfallDelta = baseline.totalShortfallToday - strategy.totalShortfallToday;
    if (irmaaDelta > 0.5) {
      return "Lower your estimated Medicare surcharge by about " + formatMoney(irmaaDelta);
    }
    if (shortfallDelta > 0.5) {
      return "Lower the estimated shortfall after savings run out by about " + formatMoney(shortfallDelta);
    }
    return fallback;
  }

  function visibleTradeoff(baseline, strategy) {
    var irmaaDelta = baseline.irmaa.totalToday - strategy.irmaa.totalToday;
    var shortfallDelta = baseline.totalShortfallToday - strategy.totalShortfallToday;
    var bits = [];
    if (irmaaDelta < -0.5) {
      bits.push("This illustration raises your estimated Medicare surcharge by about " + formatMoney(Math.abs(irmaaDelta)) + ".");
    }
    if (shortfallDelta < -0.5) {
      bits.push("The estimated shortfall after savings run out is about " + formatMoney(Math.abs(shortfallDelta)) + " higher.");
    }
    return bits.join(" ");
  }

  function setStrategyCard(prefix, benefit, summary, details) {
    if ($(prefix + "-benefit")) $(prefix + "-benefit").textContent = benefit;
    if ($(prefix)) $(prefix).textContent = summary;
    if ($(prefix + "-details")) $(prefix + "-details").textContent = details;
  }

  function strategyCardText(prefix) {
    var benefit = $(prefix + "-benefit");
    var risks = benefit && benefit.parentElement ? benefit.parentElement.querySelectorAll(".strategy-risk") : [];
    var parts = [benefit ? benefit.textContent.trim() : "", $(prefix) ? $(prefix).textContent.trim() : ""];
    Array.prototype.forEach.call(risks, function (risk) {
      parts.push(risk.textContent.trim());
    });
    if ($(prefix + "-details")) parts.push($(prefix + "-details").textContent.trim());
    return parts.filter(Boolean).join(" ");
  }

  function renderStrategies(result) {
    var baseline = result.baseline;
    var strategies = result.strategies;
    var annuity = strategies.annuity;
    var share = Math.round(strategies.sampleAnnuityAllocation * 100);
    var annuityMonthly = formatMoney(annuity.annuityMonthlyToday || 0);

    setStrategyCard(
      "strategy-annuity",
      "Could make more of your income guaranteed for life",
      "This illustration places " +
        share +
        "% of savings into a hypothetical lifetime income annuity, about " +
        annuityMonthly +
        " a month in today’s dollars." +
        (visibleTradeoff(baseline, annuity) ? " " + visibleTradeoff(baseline, annuity) : ""),
      strategyDifference(baseline, annuity) +
        " Payments from pre-tax savings are illustrated as taxable. The payout stays level and does not rise with inflation. Actual annuity income depends on the insurer, product, age, rates, and contract terms. This is not a quote." +
        (neitherHelps(baseline, annuity)
          ? " For these numbers, this sample annuity illustration does not change the estimated Medicare surcharge or the shortfall."
          : "")
    );

    var nq = strategies.nonqualified;
    if (nq.nonqualifiedPremium > 0) {
      setStrategyCard(
        "strategy-nq",
        strategyBenefit(baseline, nq, "Only the earnings part of each payment is generally taxable"),
        "This illustration places taxable savings into a non-qualified annuity. About " +
          Math.round((1 - nq.nonqualifiedExclusionRatio) * 100) +
          "% of the illustrated payment is the earnings part." +
          (visibleTradeoff(baseline, nq) ? " " + visibleTradeoff(baseline, nq) : ""),
        strategyDifference(baseline, nq) +
          " A non-qualified annuity is bought with after-tax money. Only the earnings portion of payments is generally taxable, using an exclusion ratio. Tax rules and contract terms vary." +
          (neitherHelps(baseline, nq)
            ? " For these numbers, this illustration does not change the estimated Medicare surcharge or the shortfall."
            : "")
      );
    } else {
      setStrategyCard(
        "strategy-nq",
        "Only the earnings part of each payment is generally taxable",
        "These numbers have no taxable savings to place in that illustration, so it does not change the estimated result.",
        "A non-qualified annuity is bought with after-tax money, and only the earnings portion of payments is generally taxable."
      );
    }

    var wholeLife = strategies.wholeLife;
    var fundingYears = result.input.retirementAge - result.input.currentAge;
    var wholeLifeShare = Math.round((result.input.wholeLifePretaxShare || 0) * 100);
    if ($("wholeLifePretaxShareOut")) $("wholeLifePretaxShareOut").textContent = wholeLifeShare + "%";
    var wholeLifeSummary = "Move the slider to choose how much pre-tax savings is illustrated as moved into whole life before retirement.";
    if (wholeLifeShare <= 0) {
      wholeLifeSummary = "The slider is at 0%, so this illustration does not move pre-tax savings into whole life.";
    } else if (fundingYears <= 0) {
      wholeLifeSummary = "Retirement is already here, so this illustration uses existing cash value only.";
    } else if (wholeLife.wholeLifeFunded <= 0 && result.input.cashValueSavings <= 0) {
      wholeLifeSummary = "There is no cash value and no illustrated after-tax amount to fund a policy, so this strategy does not change the estimated result.";
    } else {
      wholeLifeSummary =
        "At " +
        wholeLifeShare +
        "%, about " +
        formatMoney(wholeLife.wholeLifePremiumTotal || wholeLife.wholeLifeFunded) +
        " is illustrated as paid toward the policy, and about " +
        formatMoney(wholeLife.wholeLifeFunded) +
        " is illustrated as cash value after costs and charges in a whole life policy designed for cash value with paid-up additions. Policy loans used for spending then come before extra pre-tax withdrawals.";
    }
    setStrategyCard(
      "strategy-cv",
      tradeoffHeadline(baseline, wholeLife, "Policy loans used for spending could come before extra pre-tax withdrawals"),
      wholeLifeSummary,
      strategyDifference(baseline, wholeLife) +
        " The illustration uses after-tax money. When the slider is above 0%, taxable savings are also illustrated as moved into the policy. " +
        (wholeLife.wholeLifeChargeTotal > 0
          ? "Illustrated policy costs and charges are about " + formatMoney(wholeLife.wholeLifeChargeTotal) + ", so not every premium dollar becomes cash value. "
          : "") +
        "Cash value is illustrated at a " +
        ((result.input.rules.wholeLifeCreditRate || 0) * 100).toFixed(2).replace(/\.?0+$/, "") +
        "% sample crediting rate, which is not guaranteed. " +
        (wholeLife.wholeLifeTaxTotal > 0
          ? "The estimated funding tax is about " + formatMoney(wholeLife.wholeLifeTaxTotal) + ". "
          : "") +
        (wholeLife.totalShortfallToday > baseline.totalShortfallToday + 0.5
          ? "The upfront tax and the money moved into the policy can mean less total income later. "
          : "") +
        "This illustration assumes the policy stays in force and is not a modified endowment contract. Policy loans are generally not counted as income only while those conditions hold. Many whole life policies require premiums to continue after retirement; this illustration stops premiums at retirement for simplicity. Policy loans accrue interest, which this illustration does not deduct separately. This illustration does not include the policy's death benefit or any value from cash value not declining when markets fall. This is not a quote." +
        (neitherHelps(baseline, wholeLife)
          ? " For these numbers, the policy-loan illustration does not lower the estimated Medicare surcharge or the shortfall."
          : "")
    );
    renderWholeLifeFacts(baseline, wholeLife);

    var roth = strategies.roth;
    if (!roth.conversionWindowOpen || roth.conversionTotal <= 0) {
      setStrategyCard(
        "strategy-roth",
        "Roth conversions are illustrated only before the Medicare lookback",
        result.input.currentAge >= 63
          ? "At the current age entered, that conversion window has already passed, so this illustration does not change the estimated Medicare surcharge or the shortfall."
          : "These numbers do not leave room for an illustrated conversion before that window, so the estimated result does not change.",
        "Roth conversions are illustrated only in the years before the Medicare lookback, which starts two years before Medicare. Conversion taxes are not a recommendation, and a tax professional should review any conversion."
      );
    } else {
      setStrategyCard(
        "strategy-roth",
        tradeoffHeadline(baseline, roth, "Move some pre-tax savings to Roth before the Medicare lookback"),
        "About " +
          formatMoney(roth.conversionTotal) +
          " is illustrated as converted before the Medicare lookback, with an estimated conversion tax of about " +
          formatMoney(roth.conversionTaxTotal) +
          "." +
          (visibleTradeoff(baseline, roth) ? " " + visibleTradeoff(baseline, roth) : ""),
        strategyDifference(baseline, roth) +
          " This illustration keeps each conversion near the first IRMAA threshold and assumes no wages in those years, so actual conversion room may be smaller. The estimated conversion tax uses " +
          Math.round(result.input.rules.conversionTaxRate * 100) +
          "%. " +
          (roth.totalShortfallToday > baseline.totalShortfallToday + 0.5
            ? "The upfront conversion tax can mean less total income later. "
            : "A conversion can raise tax in the conversion year. ") +
          "This is not a recommendation." +
          (neitherHelps(baseline, roth)
            ? " For these numbers, the conversion illustration does not lower the estimated Medicare surcharge or the shortfall."
            : "")
      );
    }
  }

  function render(result) {
    var planToAge = result.input.planToAge;
    var baseline = result.baseline;
    var scenario = result.scenario;
    var showingAnnuity = result.input.annuityAllocation > 0;
    var focus = showingAnnuity ? scenario : baseline;

    results.hidden = false;
    showErrors([]);
    renderPain(result, focus, planToAge);
    renderStrategies(result);

    var keepBits = [];
    if (focus.irmaa.totalToday > 0.5) {
      keepBits.push("about " + formatMoney(focus.irmaa.totalToday) + " in estimated extra Medicare premiums");
    }
    if (focus.totalShortfallToday > 0.5) {
      keepBits.push("a shortfall of about " + formatMoney(focus.totalShortfallToday) + " after savings run out");
    }
    if ($("keep-more-heading")) {
      $("keep-more-heading").textContent = keepBits.length
        ? "That's money that could be yours instead of Medicare's and the market's."
        : "Let's see how much of this income you could keep.";
    }
    $("keep-more-copy").textContent = keepBits.length
      ? "You could be looking at " + keepBits.join(" and ") + ". Let's see how much you could keep. The ideas below are illustrations, not recommendations."
      : "The ideas below are illustrations, not recommendations. A call can help you see whether any of them fit you.";

    var peak = focus.irmaa.peakYear;
    $("irmaa-yearly").textContent = peak ? formatMoney(peak.yearlyTotal) : formatMoney(0);
    $("irmaa-yearly-note").textContent = peak
      ? "Highest estimated yearly IRMAA in this illustration, " + tierLabel(peak.tier) + ", using " + focus.irmaa.year + " amounts."
      : "No Medicare years are inside this illustration.";

    $("total-shortfall").textContent = formatMoney(focus.totalShortfallToday);
    $("savings-at-retirement").textContent = formatMoney(result.savingsAtRetirement);
    $("savings-note").textContent =
      "About " + formatMoney(result.savingsAtRetirementToday) + " in today’s dollars, before any annuity illustration.";

    renderShare(focus);

    $("annuityAllocationOut").textContent = Math.round(result.input.annuityAllocation * 100) + "%";
    $("annuity-premium").textContent = formatMoney(scenario.annuityPremium);
    $("annuity-income").textContent = formatMoney(scenario.annuityMonthlyIncome) + " / month at retirement";

    $("compare-without-gap").textContent =
      "Monthly income that has to come from savings: " + formatMoney(monthlyFromSavings(result, baseline));
    $("compare-without-age").textContent = "Savings could run out: " + lastsText(baseline, planToAge);
    $("compare-without-shortfall").textContent =
      "Shortfall after savings run out: " + formatMoney(baseline.totalShortfallToday);
    $("compare-without-irmaa").textContent = "Estimated IRMAA over retirement: " + formatMoney(baseline.irmaa.totalToday);

    $("compare-with-gap").textContent =
      "Monthly income that has to come from savings: " + formatMoney(monthlyFromSavings(result, scenario));
    $("compare-with-age").textContent = "Savings could run out: " + lastsText(scenario, planToAge);
    $("compare-with-shortfall").textContent =
      "Shortfall after savings run out: " + formatMoney(scenario.totalShortfallToday);
    $("compare-with-irmaa").textContent = "Estimated IRMAA over retirement: " + formatMoney(scenario.irmaa.totalToday);

    $("results-lead").textContent =
      "These estimated results use your numbers. Amounts are illustrations, not a prediction of what you will pay or receive.";

    renderChart(result);
    latestResult = result;
    renderLeadPreview(result);
    publishHeight();
  }

  function renderLeadPreview(result) {
    var list = $("lead-inside-list");
    if (!list || !lead || !lead.reportPreview) return;
    list.innerHTML = lead
      .reportPreview(result)
      .map(function (item) {
        return "<li>" + lead.escapeHtml(item) + "</li>";
      })
      .join("");
  }

  function currentSnapshot() {
    if (!latestResult) return null;
    return lead.snapshotFromResult(
      latestResult,
      {
        gap: $("pain-gap").textContent,
        age: $("pain-age").textContent,
        shortfall: $("pain-total").textContent,
        irmaa: $("pain-irmaa").textContent,
      },
      {
        annuity: strategyCardText("strategy-annuity"),
        nonqualified: strategyCardText("strategy-nq"),
        wholeLife: strategyCardText("strategy-cv"),
        roth: strategyCardText("strategy-roth"),
      }
    );
  }

  function reportDisclaimers() {
    var notes = Array.prototype.map.call(document.querySelectorAll(".disclaimer p"), function (node) {
      var clone = node.cloneNode(true);
      clone.querySelectorAll("[hidden]").forEach(function (hidden) {
        hidden.remove();
      });
      return clone.textContent.replace(/\s+/g, " ").trim();
    }).filter(Boolean);
    if (notes.length) return notes;
    return [
      "This calculator is a hypothetical illustration for educational purposes only. It is not a guarantee, a prediction, a recommendation, or an offer to sell any insurance or investment product.",
      (lead && lead.FIRM_DISCLAIMER) || "",
    ].filter(Boolean);
  }

  function logoDataUrl() {
    var img = $("brand-logo");
    if (!img || !img.naturalWidth) return "";
    try {
      var canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      var ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL("image/png");
    } catch (err) {
      return "";
    }
  }

  function buildCurrentReport(contact) {
    var snapshot = currentSnapshot();
    if (!snapshot) return "";
    return lead.buildReportHtml({
      brandName: config.brandName || "The Fiduciary Firm",
      agentName: config.agentName || "Heather Allred",
      agentTitle: config.agentTitle || "",
      logoDataUrl: logoDataUrl(),
      homeUrl: config.homeUrl || "https://www.thefiduciaryfirm.com",
      bookingUrl: config.bookingUrl || "https://calendly.com/thefiduciaryfirm-info",
      ctaHeadline: config.ctaHeadline || "",
      ctaSupport: config.ctaSupport || "",
      preparedOn: new Date().toISOString(),
      contact: contact || {},
      inputs: snapshot.inputs,
      results: snapshot.results,
      disclaimers: reportDisclaimers(),
    });
  }

  function isAppleTouchBrowser() {
    var ua = navigator.userAgent || "";
    if (/iP(hone|ad|od)/.test(ua)) return true;
    return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function openPrintableReport(html) {
    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var opened = null;
    try {
      opened = window.open(url, "_blank");
    } catch (err) {
      opened = null;
    }
    if (!opened) window.location.assign(url);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 60000);
  }

  function downloadReport(html) {
    if (isAppleTouchBrowser()) {
      openPrintableReport(html);
      return;
    }
    var blob = new Blob([html], { type: "text/html" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "retirement-medicare-report.html";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function printReport(html) {
    if (isAppleTouchBrowser()) {
      openPrintableReport(html);
      return;
    }
    var frame = document.createElement("iframe");
    frame.setAttribute("title", "Printable retirement report");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);
    var doc = frame.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(function () {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch (err) {
        downloadReport(html);
      }
      setTimeout(function () {
        frame.remove();
      }, 1000);
    }, 250);
  }

  function showLeadErrors(errors) {
    var box = $("lead-errors");
    if (!errors || !errors.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    box.hidden = false;
    box.innerHTML =
      "<p>Please check these entries:</p><ul>" +
      errors
        .map(function (msg) {
          return "<li>" + lead.escapeHtml(msg) + "</li>";
        })
        .join("") +
      "</ul>";
  }

  function showLeadThanks(note) {
    $("lead-form-panel").hidden = true;
    $("lead-thanks").hidden = false;
    if (note) $("lead-thanks-copy").textContent = note;
    $("lead-thanks-heading").focus();
    publishHeight();
  }

  function postLead(payload) {
    var leadCapture = config.leadCapture || {};
    var request = lead.buildLeadRequest(leadCapture.endpointUrl, payload);
    if (request.skip) {
      console.warn("Lead capture endpointUrl is empty. The report was created, and the lead was not sent.");
      return Promise.resolve({ skipped: true });
    }
    return fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    }).then(function (response) {
      return response.json().catch(function () {
        return {};
      }).then(function (data) {
        var interpreted = lead.interpretLeadResponse
          ? lead.interpretLeadResponse(response.ok, data)
          : { ok: response.ok, activation: false, message: "" };
        if (interpreted.activation) {
          console.warn("FormSubmit asked for form activation. The report is still available to the visitor.");
        }
        if (!interpreted.ok) {
          throw new Error(interpreted.message || "Lead endpoint returned " + response.status);
        }
        return data;
      });
    });
  }

  function bindLeadCapture() {
    var leadForm = $("lead-form");
    if (!leadForm || !lead) return;

    leadForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!latestResult || results.hidden) {
        showLeadErrors(["Enter valid calculator numbers before requesting the report."]);
        return;
      }

      var checked = lead.validateLead({
        firstName: $("lead-first-name").value,
        lastName: $("lead-last-name").value,
        email: $("lead-email").value,
        phone: $("lead-phone").value,
        phoneConsent: $("lead-consent").checked,
      });
      if (!checked.ok) {
        showLeadErrors(checked.errors);
        return;
      }
      showLeadErrors([]);
      bookingContact = {
        name: checked.values.fullName,
        email: checked.values.email,
      };
      applyBookingLinks();

      var honey = $("lead-honey").value;
      var snapshot = currentSnapshot();
      var payload = lead.buildLeadPayload({
        contact: checked.values,
        inputs: snapshot.inputs,
        results: snapshot.results,
        leadCapture: config.leadCapture || {},
        honey: honey,
        phoneConsentText: (lead && lead.PHONE_CONSENT_TEXT) || ($("lead-consent-text") ? $("lead-consent-text").textContent : ""),
        phoneConsentAt: new Date().toISOString(),
        pageUrl: window.location.href,
      });
      latestReportHtml = buildCurrentReport(checked.values);
      downloadReport(latestReportHtml);

      if (honey) {
        showLeadThanks();
        return;
      }

      postLead(payload)
        .then(function () {
          showLeadThanks();
        })
        .catch(function () {
          showLeadThanks(
            "Your report is ready to download or print. To make sure Heather sees your numbers, book a time below."
          );
        });
    });

    $("lead-download").addEventListener("click", function () {
      if (latestReportHtml) downloadReport(latestReportHtml);
    });
    $("lead-print").addEventListener("click", function () {
      if (latestReportHtml) printReport(latestReportHtml);
    });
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
      window.parent.postMessage({ type: "retirement-calculator-resize", height: height }, "*");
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
        if (blankAsZero[id] && String(input.value).trim() === "") return;
        var n = parseMoney(input.value);
        if (Number.isFinite(n)) input.value = Math.round(n).toLocaleString("en-US");
      });
    });
  }

  applyTheme();
  applyBrand();
  fillDefaults();
  bindMoneyFormatting();
  bindLeadCapture();

  form.addEventListener("input", function (event) {
    if (event.target && event.target.id === "payoutRatePct") payoutTouched = true;
    if (event.target && event.target.id === "retirementAge") syncPayoutFromAge();
    update();
  });

  form.addEventListener("change", function () {
    syncMfsFollowup();
    update();
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    update();
  });

  $("annuityAllocationPct").addEventListener("input", function (event) {
    $("annuityAllocationOut").textContent = event.target.value + "%";
    update();
  });
  if ($("wholeLifePretaxSharePct")) {
    $("wholeLifePretaxSharePct").addEventListener("input", function (event) {
      $("wholeLifePretaxShareOut").textContent = event.target.value + "%";
      update();
    });
  }
  document.querySelectorAll(".strategy-details").forEach(function (details) {
    details.addEventListener("toggle", scheduleHeight);
  });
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

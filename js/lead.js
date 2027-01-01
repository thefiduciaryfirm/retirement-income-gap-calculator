(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RetirementLead = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var PHONE_CONSENT_TEXT =
    "By checking this box and sharing your phone number, you agree that The Fiduciary Firm and Heather Allred may contact you at that number by phone call or text, including calls or texts made with automated technology, about your results and insurance products. Consent is not a condition of purchase. Message and data rates may apply. You can opt out at any time.";

  var PRIVACY_NOTE =
    "If you submit this form, your name, contact details, and the numbers and results on this page are sent through a third-party form service (FormSubmit) to The Fiduciary Firm. Heather may contact you about your results and insurance products. If you book a call, your name and email may be filled in on our scheduling page (Calendly).";

  var FIRM_DISCLAIMER =
    "The Fiduciary Firm does not provide tax or legal advice. None of the information on this site should be considered tax or legal advice. You should consult your tax or legal advisers for information concerning your own specific tax/legal situation. The Fiduciary Firm sells insurance products, we do not offer investment advisory, securities, or comprehensive financial planning services.";

  function trim(value) {
    return String(value == null ? "" : value).trim();
  }

  function digitsOnly(value) {
    return trim(value).replace(/\D/g, "");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function validateLead(fields) {
    var src = fields || {};
    var firstName = trim(src.firstName);
    var lastName = trim(src.lastName);
    var email = trim(src.email);
    var phone = trim(src.phone);
    var consent = Boolean(src.phoneConsent);
    var errors = [];

    if (!firstName) errors.push("Enter your first name.");
    else if (firstName.length > 80) errors.push("First name is too long.");

    if (!lastName) errors.push("Enter your last name.");
    else if (lastName.length > 80) errors.push("Last name is too long.");

    if (!email) errors.push("Enter your email.");
    else if (!EMAIL_PATTERN.test(email) || email.length > 120) errors.push("Enter a valid email address.");

    if (phone) {
      if (!/^[0-9+().\-\s]+$/.test(phone) || digitsOnly(phone).length < 7 || digitsOnly(phone).length > 15) {
        errors.push("Enter a valid phone number, or leave phone blank.");
      }
      if (!consent) {
        errors.push("Check the phone consent box if you share a phone number.");
      }
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      values: {
        firstName: firstName,
        lastName: lastName,
        email: email,
        phone: phone,
        phoneConsent: consent,
        fullName: (firstName + " " + lastName).trim(),
      },
    };
  }

  function money(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) return "";
    return n.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    });
  }

  function pct(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) return "";
    return Math.round(n * 1000) / 10 + "%";
  }

  function filingLabel(status, livedWithSpouse) {
    if (status === "marriedJoint") return "Married filing jointly";
    if (status === "marriedSeparate") {
      return livedWithSpouse === false
        ? "Married filing separately, did not live with spouse"
        : "Married filing separately, lived with spouse";
    }
    return "Single";
  }

  function lastsLabel(plan, planToAge) {
    if (!plan) return "";
    if (plan.lasts) return "Through age " + planToAge;
    if (plan.depletionAge) return "Age " + plan.depletionAge;
    return "Before the plan-to age";
  }

  function monthlyNotGuaranteed(result, focus) {
    var input = (result && result.input) || {};
    focus = focus || {};
    var guaranteed =
      (input.ssMonthly || 0) +
      (input.pensionMonthly || 0) +
      (focus.annuitySpendableMonthlyToday != null ? focus.annuitySpendableMonthlyToday : focus.annuityMonthlyToday || 0) +
      (focus.nonqualifiedSpendableAnnual != null
        ? focus.nonqualifiedSpendableAnnual / 12
        : focus.nonqualifiedAnnualIncome
          ? focus.nonqualifiedAnnualIncome / 12
          : 0);
    return Math.max(0, (input.desiredMonthlyIncome || 0) - guaranteed);
  }

  function pathSummary(path, planToAge) {
    path = path || {};
    return {
      lasts: Boolean(path.lasts),
      depletionAge: path.depletionAge,
      savingsLastUntil: lastsLabel(path, planToAge),
      totalShortfallToday: path.totalShortfallToday,
      irmaaTotalToday: path.irmaa ? path.irmaa.totalToday : "",
    };
  }

  function snapshotFromResult(result, headlines, strategies) {
    var input = (result && result.input) || {};
    var focus = result && result.input && result.input.annuityAllocation > 0 ? result.scenario : result && result.baseline;
    focus = focus || {};
    var peak = focus.irmaa && focus.irmaa.peakYear;
    var strategyPaths = (result && result.strategies) || {};
    return {
      inputs: {
        currentAge: input.currentAge,
        retirementAge: input.retirementAge,
        planToAge: input.planToAge,
        pretaxSavings: input.pretaxSavings,
        rothSavings: input.rothSavings,
        taxableSavings: input.taxableSavings,
        cashValueSavings: input.cashValueSavings,
        annualContribution: input.annualContribution,
        preReturn: input.preReturn,
        postReturn: input.postReturn,
        desiredMonthlyIncome: input.desiredMonthlyIncome,
        ssMonthly: input.ssMonthly,
        pensionMonthly: input.pensionMonthly,
        inflation: input.inflation,
        filingStatus: input.filingStatus,
        livedWithSpouse: input.livedWithSpouse,
        annuityAllocation: input.annuityAllocation,
        wholeLifePretaxShare: input.wholeLifePretaxShare,
        payoutRate: input.payoutRate,
      },
      results: {
        headlineGap: (headlines && headlines.gap) || "",
        headlineAge: (headlines && headlines.age) || "",
        headlineShortfall: (headlines && headlines.shortfall) || "",
        headlineIrmaa: (headlines && headlines.irmaa) || "",
        savingsAtRetirement: result ? result.savingsAtRetirement : "",
        savingsAtRetirementToday: result ? result.savingsAtRetirementToday : "",
        monthlyFromSavings: focus.monthlyGapToday,
        monthlyNotGuaranteed: monthlyNotGuaranteed(result, focus),
        lasts: Boolean(focus.lasts),
        depletionAge: focus.depletionAge,
        planToAge: input.planToAge,
        savingsLastUntil: lastsLabel(focus, input.planToAge),
        totalShortfallToday: focus.totalShortfallToday,
        irmaaTotalToday: focus.irmaa ? focus.irmaa.totalToday : "",
        irmaaPeakYearly: peak ? peak.yearlyTotal : 0,
        irmaaYear: focus.irmaa ? focus.irmaa.year : "",
        strategyAnnuity: (strategies && strategies.annuity) || "",
        strategyNonqualified: (strategies && strategies.nonqualified) || "",
        strategyWholeLife: (strategies && strategies.wholeLife) || "",
        strategyRoth: (strategies && strategies.roth) || "",
        comparison: [
          Object.assign({ id: "baseline", label: "Doing nothing" }, pathSummary(result && result.baseline, input.planToAge)),
          Object.assign({ id: "annuity", label: "Lifetime income annuity" }, pathSummary(strategyPaths.annuity, input.planToAge)),
          Object.assign({ id: "nonqualified", label: "Non-qualified annuity" }, pathSummary(strategyPaths.nonqualified, input.planToAge)),
          Object.assign({ id: "wholeLife", label: "Whole life cash value" }, pathSummary(strategyPaths.wholeLife, input.planToAge)),
          Object.assign({ id: "roth", label: "Roth conversions before Medicare" }, pathSummary(strategyPaths.roth, input.planToAge)),
        ],
      },
    };
  }

  function buildLeadPayload(options) {
    var opts = options || {};
    var contact = opts.contact || {};
    var inputs = opts.inputs || {};
    var results = opts.results || {};
    var leadCapture = opts.leadCapture || {};
    var fullName = trim(contact.fullName) || trim((contact.firstName || "") + " " + (contact.lastName || ""));
    var subjectPrefix = trim(leadCapture.subjectPrefix) || "New calculator lead";

    var payload = {
      name: fullName,
      firstName: trim(contact.firstName),
      lastName: trim(contact.lastName),
      email: trim(contact.email),
      phone: trim(contact.phone),
      phoneConsent: contact.phone ? (contact.phoneConsent ? "Yes" : "No") : "No phone provided",
      phoneConsentText: trim(opts.phoneConsentText) || PHONE_CONSENT_TEXT,
      phoneConsentAt: trim(opts.phoneConsentAt) || trim(contact.phoneConsentAt) || "",
      currentAge: inputs.currentAge,
      retirementAge: inputs.retirementAge,
      planToAge: inputs.planToAge,
      filingStatus: filingLabel(inputs.filingStatus, inputs.livedWithSpouse),
      pretaxSavings: money(inputs.pretaxSavings),
      rothSavings: money(inputs.rothSavings),
      taxableSavings: money(inputs.taxableSavings),
      cashValueSavings: money(inputs.cashValueSavings),
      annualContribution: money(inputs.annualContribution),
      preRetirementReturn: pct(inputs.preReturn),
      postRetirementReturn: pct(inputs.postReturn),
      inflation: pct(inputs.inflation),
      desiredMonthlyIncome: money(inputs.desiredMonthlyIncome),
      socialSecurityMonthly: money(inputs.ssMonthly),
      pensionMonthly: money(inputs.pensionMonthly),
      annuityAllocation: pct(inputs.annuityAllocation),
      wholeLifePretaxShare: pct(inputs.wholeLifePretaxShare),
      annuityPayoutRate: pct(inputs.payoutRate),
      headlineGap: results.headlineGap || "",
      headlineAge: results.headlineAge || "",
      headlineShortfall: results.headlineShortfall || "",
      headlineIrmaa: results.headlineIrmaa || "",
      savingsAtRetirement: money(results.savingsAtRetirement),
      savingsLastUntil: results.savingsLastUntil || "",
      totalShortfallToday: money(results.totalShortfallToday),
      irmaaTotalToday: money(results.irmaaTotalToday),
      irmaaPeakYearly: money(results.irmaaPeakYearly),
      irmaaYear: results.irmaaYear || "",
      strategyAnnuity: results.strategyAnnuity || "",
      strategyNonqualified: results.strategyNonqualified || "",
      strategyWholeLife: results.strategyWholeLife || "",
      strategyRoth: results.strategyRoth || "",
      _subject: subjectPrefix + ": " + fullName,
      _template: "table",
      _honey: trim(opts.honey),
    };

    // FormSubmit turns reCAPTCHA on by default. This AJAX post has no
    // captcha widget, so the flag is included when leadCapture.disableCaptcha is set.
    if (leadCapture.disableCaptcha) payload._captcha = "false";
    if (trim(opts.pageUrl)) payload._url = trim(opts.pageUrl);

    return payload;
  }

  function encodeLeadBody(payload) {
    var params = [];
    var src = payload || {};
    Object.keys(src).forEach(function (key) {
      var value = src[key];
      params.push(encodeURIComponent(key) + "=" + encodeURIComponent(value == null ? "" : String(value)));
    });
    return params.join("&");
  }

  function buildLeadRequest(endpointUrl, payload) {
    var url = trim(endpointUrl);
    if (!url) {
      return { skip: true, reason: "empty-endpoint" };
    }
    // Form-encoded POST is a CORS "simple" request, so the browser does not
    // send a preflight. FormSubmit's AJAX endpoint accepts this body and
    // still returns JSON when Accept is application/json.
    return {
      skip: false,
      url: url,
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json",
      },
      body: encodeLeadBody(payload || {}),
    };
  }

  function interpretLeadResponse(httpOk, data) {
    var payload = data || {};
    var success = payload.success;
    var message = trim(payload.message);
    var activation = /activat/i.test(message);
    if (activation) {
      return { ok: true, activation: true, message: message };
    }
    if (success === true || success === "true") {
      return { ok: true, activation: false, message: message };
    }
    if (!httpOk || success === false || success === "false" || message) {
      return { ok: false, activation: false, message: message || "Lead endpoint failed" };
    }
    return { ok: Boolean(httpOk), activation: false, message: message };
  }

  function row(label, value) {
    return "<tr><th>" + escapeHtml(label) + "</th><td>" + escapeHtml(value) + "</td></tr>";
  }

  function formatReportDate(value) {
    var date = value ? new Date(value) : new Date();
    if (isNaN(date.getTime())) date = new Date();
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  function displayUrl(url) {
    return trim(url).replace(/^https?:\/\//, "").replace(/\/$/, "");
  }

  function moneyOrDash(value) {
    var formatted = money(value);
    return formatted || "—";
  }

  function barWidth(value, scale) {
    var n = Math.max(0, Number(value) || 0);
    var max = Math.max(Number(scale) || 0, 1);
    return Math.max(n > 0 ? 4 : 0, Math.round((n / max) * 100));
  }

  function ageFigure(results, inputs) {
    if (results.lasts) return "Through " + (results.planToAge || inputs.planToAge || "");
    if (results.depletionAge) return String(results.depletionAge);
    if (results.savingsLastUntil) return String(results.savingsLastUntil).replace(/^Age /, "");
    return "—";
  }

  function meaningNotes(results, inputs) {
    var planToAge = results.planToAge || inputs.planToAge;
    var notes = [];
    if (results.headlineGap) notes.push(results.headlineGap);
    else if (Number(results.monthlyNotGuaranteed) > 0.5) {
      notes.push(
        money(results.monthlyNotGuaranteed) +
          " of the monthly income you want isn't covered by guaranteed or fixed income. It has to come from your savings."
      );
    } else {
      notes.push("The monthly income you want could be covered by Social Security, pension, and any illustrated lifetime income.");
    }

    if (results.headlineAge) notes.push(results.headlineAge);
    else if (results.lasts) {
      notes.push(
        "Your savings could last through age " +
          planToAge +
          ". About " +
          money(results.monthlyNotGuaranteed) +
          " a month would still depend on your savings and the market."
      );
    } else if (results.depletionAge) {
      notes.push("Your savings could run out at age " + results.depletionAge + ".");
    } else {
      notes.push("Your savings could run out before age " + planToAge + ".");
    }

    if (results.headlineShortfall) notes.push(results.headlineShortfall);
    else if (Number(results.totalShortfallToday) > 0.5) {
      notes.push("After that, you could be about " + money(results.totalShortfallToday) + " short.");
    } else {
      notes.push("Under these estimates, savings could keep supplying that income through age " + planToAge + ".");
    }
    if (Number(results.totalShortfallToday) > 0.5) {
      notes.push(
        "That estimated shortfall is the income savings could no longer supply through age " +
          planToAge +
          ", in today’s dollars."
      );
    }

    if (results.headlineIrmaa) notes.push(results.headlineIrmaa);
    else if (Number(results.irmaaTotalToday) > 0.5) {
      notes.push("You could pay about " + money(results.irmaaTotalToday) + " in extra Medicare premiums.");
    } else {
      notes.push("Under these estimates, extra Medicare premiums could be about $0 over retirement.");
    }
    if (Number(results.irmaaTotalToday) > 0.5) {
      notes.push(
        "In the highest illustrated year, that could be about " +
          money(results.irmaaPeakYearly) +
          " a year out of your pocket. IRMAA is a Medicare surcharge for higher incomes. This estimate is in today’s dollars, and the surcharge uses income from two years earlier."
      );
    } else {
      notes.push(
        "IRMAA is a Medicare surcharge for higher incomes. This estimate uses the " +
          (results.irmaaYear || "") +
          " brackets and the income illustrated here. Actual premiums can differ."
      );
    }
    return notes;
  }

  function reportPreview(result) {
    var input = (result && result.input) || {};
    var baseline = (result && result.baseline) || {};
    var focus = input.annuityAllocation > 0 ? result.scenario : baseline;
    focus = focus || {};
    var guaranteed =
      (input.ssMonthly || 0) +
      (input.pensionMonthly || 0) +
      (focus.annuityMonthlyToday || 0) +
      (focus.nonqualifiedAnnualIncome ? focus.nonqualifiedAnnualIncome / 12 : 0);
    var fromSavings = Math.max(0, (input.desiredMonthlyIncome || 0) - guaranteed);
    var items = [];

    if (fromSavings > 0.5) {
      items.push(money(fromSavings) + " a month that would have to come from savings");
    } else {
      items.push("Whether the monthly income you want could be covered by guaranteed or fixed income");
    }

    if (focus.lasts) {
      items.push("Savings could last through age " + input.planToAge);
    } else if (focus.depletionAge) {
      items.push("Savings could run out at age " + focus.depletionAge);
    } else {
      items.push("Savings could run out before age " + input.planToAge);
    }

    var irmaaTotal = focus.irmaa ? focus.irmaa.totalToday : 0;
    if (irmaaTotal > 0.5) {
      items.push("About " + money(irmaaTotal) + " in estimated IRMAA over retirement");
    } else {
      items.push("Estimated IRMAA could be about $0 over retirement");
    }

    items.push("How each illustration compares with doing nothing, including the tradeoffs.");

    return items;
  }

  function comparisonRows(results) {
    var rows = results.comparison || [];
    if (!rows.length) return "";
    var maxIrmaa = 1;
    var maxShortfall = 1;
    rows.forEach(function (item) {
      maxIrmaa = Math.max(maxIrmaa, Number(item.irmaaTotalToday) || 0);
      maxShortfall = Math.max(maxShortfall, Number(item.totalShortfallToday) || 0);
    });
    return rows
      .map(function (item) {
        var irmaa = Number(item.irmaaTotalToday) || 0;
        var shortfall = Number(item.totalShortfallToday) || 0;
        return (
          "<tr>" +
          "<th>" +
          escapeHtml(item.label || "") +
          "</th>" +
          "<td>" +
          escapeHtml(item.savingsLastUntil || "—") +
          "</td>" +
          "<td>" +
          escapeHtml(moneyOrDash(item.totalShortfallToday)) +
          '<span class="bar" aria-hidden="true"><span class="bar-fill shortfall" style="width:' +
          barWidth(shortfall, maxShortfall) +
          '%"></span></span>' +
          "</td>" +
          "<td>" +
          escapeHtml(moneyOrDash(item.irmaaTotalToday)) +
          '<span class="bar" aria-hidden="true"><span class="bar-fill irmaa" style="width:' +
          barWidth(irmaa, maxIrmaa) +
          '%"></span></span>' +
          "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function strategyBlock(title, text) {
    if (!trim(text)) return "";
    return (
      '<article class="strategy-block">' +
      "<h3>" +
      escapeHtml(title) +
      "</h3>" +
      "<p>" +
      escapeHtml(text) +
      "</p>" +
      "</article>"
    );
  }

  function buildReportHtml(options) {
    var opts = options || {};
    var brand = opts.brandName || "The Fiduciary Firm";
    var agent = opts.agentName || "Heather Allred";
    var title = opts.agentTitle || "";
    var logo = opts.logoDataUrl || "";
    var inputs = opts.inputs || {};
    var results = opts.results || {};
    var contact = opts.contact || {};
    var disclaimers = opts.disclaimers || [];
    var homeUrl = trim(opts.homeUrl) || "https://www.thefiduciaryfirm.com";
    var bookingUrl = trim(opts.bookingUrl) || "https://calendly.com/thefiduciaryfirm-info";
    var preparedFor = trim(contact.fullName) || trim((contact.firstName || "") + " " + (contact.lastName || ""));
    var preparedOn = formatReportDate(opts.preparedOn);
    var ctaHeadline = trim(opts.ctaHeadline) || "Let's review your options together.";
    var ctaSupport =
      trim(opts.ctaSupport) ||
      "A conversation can help you review this illustration alongside your full income picture, including whether any of these ideas fit your situation.";
    var monthlyFigure =
      results.monthlyNotGuaranteed != null && results.monthlyNotGuaranteed !== ""
        ? money(results.monthlyNotGuaranteed)
        : money(results.monthlyFromSavings);
    var notes = meaningNotes(results, inputs);
    var comparisonHtml = comparisonRows(results);

    var logoBlock = logo
      ? '<img class="logo" src="' + escapeHtml(logo) + '" alt="' + escapeHtml(brand) + '" />'
      : '<p class="brand-fallback">' + escapeHtml(brand) + "</p>";

    var disclaimerHtml = disclaimers
      .map(function (text) {
        return "<p>" + escapeHtml(text) + "</p>";
      })
      .join("");

    var footerHtml =
      '<div class="page-footer">' +
      "<span>" +
      escapeHtml(brand) +
      "</span>" +
      '<span class="dot" aria-hidden="true">·</span>' +
      '<a href="' +
      escapeHtml(homeUrl) +
      '">' +
      escapeHtml(displayUrl(homeUrl) === "www.thefiduciaryfirm.com" ? "www.thefiduciaryfirm.com" : displayUrl(homeUrl)) +
      "</a>" +
      '<span class="dot" aria-hidden="true">·</span>' +
      '<a href="' +
      escapeHtml(bookingUrl) +
      '">' +
      escapeHtml(displayUrl(bookingUrl)) +
      "</a>" +
      "</div>";

    return (
      "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\" />" +
      '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
      "<title>Retirement and Medicare report | " +
      escapeHtml(brand) +
      "</title><style>" +
      ":root{--navy:#1b3a4b;--navy-deep:#122a36;--gold:#b0893e;--gold-soft:#e7d3a1;--cream:#f6f1e8;--paper:#fffcf8;--ink:#1c2428;--muted:#5c676c;--line:#e2d8c8;--gap:#9c4332;--good:#1f6b56;}" +
      "*{box-sizing:border-box;}" +
      "html,body{margin:0;padding:0;}" +
      "body{color:var(--ink);background:var(--cream);font:16px/1.5 'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif;}" +
      "a{color:var(--navy);}" +
      ".sheet{width:min(820px,calc(100% - 24px));margin:18px auto 28px;background:var(--paper);border:1px solid var(--line);box-shadow:0 10px 30px rgba(18,42,54,.08);}" +
      ".sheet-inner{padding:28px 28px 18px;}" +
      ".report-header{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;padding-bottom:16px;border-bottom:3px solid var(--navy);}" +
      ".logo{width:188px;height:auto;display:block;}" +
      ".brand-fallback{margin:0;font-size:22px;font-weight:700;color:var(--navy);}" +
      ".header-copy{text-align:right;}" +
      ".kicker{margin:0 0 4px;color:var(--gold);font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;}" +
      "h1{margin:0 0 8px;color:var(--navy);font-size:24px;line-height:1.2;}" +
      ".prepared{margin:0;color:var(--ink);font-size:15px;}" +
      ".prepared strong{color:var(--navy);}" +
      ".agent-line,.date-line{margin:4px 0 0;color:var(--muted);font-size:13px;}" +
      ".note{margin:12px 0 0;color:var(--muted);font-size:13px;}" +
      "h2{margin:22px 0 10px;color:var(--navy);font-size:18px;padding-bottom:6px;border-bottom:1px solid var(--gold-soft);}" +
      "h3{margin:0 0 6px;color:var(--navy);font-size:15px;}" +
      "p{margin:0 0 8px;}" +
      ".summary{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;}" +
      ".summary-card{background:var(--cream);border:1px solid var(--line);border-top:4px solid var(--gap);padding:12px 14px 10px;}" +
      ".summary-card.is-clear{border-top-color:var(--good);}" +
      ".summary-label{margin:0 0 4px;color:var(--muted);font-size:12px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;}" +
      ".summary-figure{margin:0;color:var(--navy-deep);font-size:28px;line-height:1.15;font-weight:700;}" +
      ".summary-caption{margin:6px 0 0;color:var(--muted);font-size:12px;}" +
      "table{width:100%;border-collapse:collapse;margin:0 0 8px;}" +
      "th,td{border-bottom:1px solid var(--line);text-align:left;vertical-align:top;padding:7px 8px;}" +
      "th{color:var(--navy);font-weight:700;}" +
      ".inputs{display:grid;grid-template-columns:1fr 1fr;gap:0 18px;}" +
      ".inputs th{width:58%;font-weight:600;color:var(--ink);}" +
      ".meaning p{margin:0 0 8px;}" +
      ".support{width:100%;}" +
      ".support th{width:42%;}" +
      ".compare th,.compare td{font-size:13px;}" +
      ".compare thead th{background:var(--navy);color:#fff;border-bottom:0;}" +
      ".compare tbody th{width:28%;}" +
      ".bar{display:block;height:7px;margin-top:5px;background:#efe6d6;border-radius:99px;overflow:hidden;}" +
      ".bar-fill{display:block;height:100%;}" +
      ".bar-fill.shortfall{background:var(--gap);}" +
      ".bar-fill.irmaa{background:var(--navy);}" +
      ".strategy-block{margin:0 0 10px;padding:12px 14px;border:1px solid var(--line);background:#fff;}" +
      ".next-step{margin-top:8px;padding:16px 16px 14px;background:var(--navy);color:#fff;}" +
      ".next-step h2{margin:0 0 8px;color:#fff;border:0;padding:0;}" +
      ".next-step p{color:#f6f1e8;}" +
      ".next-step a{color:var(--gold-soft);font-weight:700;}" +
      ".disclosures{margin-top:8px;}" +
      ".disclosures h2{font-size:14px;}" +
      ".disclosures p{margin:0 0 6px;color:var(--muted);font-size:11px;line-height:1.4;}" +
      ".page-footer{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 8px;padding:10px 16px 14px;border-top:1px solid var(--line);color:var(--muted);font-size:11px;}" +
      ".page-footer a{color:var(--muted);text-decoration:none;}" +
      ".page-footer .dot{color:var(--gold);}" +
      ".sheet-table{width:100%;border-collapse:collapse;}" +
      ".sheet-table>thead,.sheet-table>tbody{display:table-row-group;}" +
      ".sheet-table>tfoot{display:table-footer-group;}" +
      ".sheet-table>tfoot td{padding:0;border:0;}" +
      "@media (max-width:640px){" +
      ".sheet{width:calc(100% - 16px);margin:8px auto 16px;}" +
      ".sheet-inner{padding:18px 14px 12px;}" +
      ".report-header{flex-direction:column;}" +
      ".header-copy{text-align:left;}" +
      "h1{font-size:22px;}" +
      ".summary,.inputs{grid-template-columns:1fr;}" +
      ".summary-figure{font-size:26px;}" +
      ".compare{display:block;overflow-x:auto;}" +
      "}" +
      "@page{size:letter;margin:0.55in 0.55in 0.7in;}" +
      "@media print{" +
      "html,body{background:#fff;print-color-adjust:exact;-webkit-print-color-adjust:exact;}" +
      ".sheet{width:auto;margin:0;border:0;box-shadow:none;}" +
      ".sheet-inner{padding:0;}" +
      ".report-header{display:block;}" +
      ".header-copy{text-align:left;margin-top:10px;}" +
      "h1{font-size:22px;}" +
      ".summary-figure{font-size:24px;}" +
      ".sheet-table>thead{display:table-header-group;}" +
      ".sheet-table>tfoot{display:table-footer-group;}" +
      ".page-footer{padding-top:8px;}" +
      ".summary,.summary-card,.strategy-block,.next-step,table,.inputs,.disclosures p{break-inside:avoid;page-break-inside:avoid;}" +
      "h2,h3{break-after:avoid;page-break-after:avoid;}" +
      ".report-header,.summary-card,.strategy-block,.next-step{print-color-adjust:exact;-webkit-print-color-adjust:exact;}" +
      "a{text-decoration:none;}" +
      "}" +
      "</style></head><body>" +
      '<div class="sheet"><table class="sheet-table"><tbody><tr><td><div class="sheet-inner">' +
      '<header class="report-header">' +
      "<div>" +
      logoBlock +
      "</div>" +
      '<div class="header-copy">' +
      '<p class="kicker">' +
      escapeHtml(brand) +
      "</p>" +
      "<h1>Retirement and Medicare (IRMAA) report</h1>" +
      '<p class="prepared">Prepared for <strong>' +
      escapeHtml(preparedFor) +
      "</strong></p>" +
      '<p class="date-line">' +
      escapeHtml(preparedOn) +
      "</p>" +
      (agent
        ? '<p class="agent-line">' + escapeHtml(agent) + (title ? " · " + escapeHtml(title) : "") + "</p>"
        : "") +
      "</div></header>" +
      '<p class="note">Hypothetical illustration for education only. Figures use the numbers entered and can differ from actual results.</p>' +
      '<section class="summary" aria-label="Summary">' +
      '<article class="summary-card' +
      (Number(results.monthlyNotGuaranteed) > 0.5 || (!results.monthlyNotGuaranteed && Number(results.monthlyFromSavings) > 0.5) ? "" : " is-clear") +
      '"><p class="summary-label">Monthly income not guaranteed</p><p class="summary-figure">' +
      escapeHtml(monthlyFigure || "—") +
      '</p><p class="summary-caption">Amount that would have to come from savings</p></article>' +
      '<article class="summary-card' +
      (results.lasts ? " is-clear" : "") +
      '"><p class="summary-label">Age savings could run out</p><p class="summary-figure">' +
      escapeHtml(ageFigure(results, inputs)) +
      '</p><p class="summary-caption">' +
      escapeHtml(results.savingsLastUntil || "Illustrated savings timeline") +
      "</p></article>" +
      '<article class="summary-card' +
      (Number(results.totalShortfallToday) > 0.5 ? "" : " is-clear") +
      '"><p class="summary-label">Estimated shortfall</p><p class="summary-figure">' +
      escapeHtml(moneyOrDash(results.totalShortfallToday)) +
      '</p><p class="summary-caption">Income savings could no longer supply, in today’s dollars</p></article>' +
      '<article class="summary-card' +
      (Number(results.irmaaTotalToday) > 0.5 ? "" : " is-clear") +
      '"><p class="summary-label">Estimated lifetime Medicare IRMAA surcharge</p><p class="summary-figure">' +
      escapeHtml(moneyOrDash(results.irmaaTotalToday)) +
      '</p><p class="summary-caption">Extra Medicare premiums over retirement, in today’s dollars</p></article>' +
      "</section>" +
      '<section class="inputs-section"><h2>Your inputs</h2><div class="inputs"><table>' +
      row("Current age", inputs.currentAge) +
      row("Retirement age", inputs.retirementAge) +
      row("Plan-to age", inputs.planToAge) +
      row("Filing status", filingLabel(inputs.filingStatus, inputs.livedWithSpouse)) +
      row("Pre-tax savings", money(inputs.pretaxSavings)) +
      row("Roth savings", money(inputs.rothSavings)) +
      row("Taxable savings", money(inputs.taxableSavings)) +
      row("Life insurance cash value", money(inputs.cashValueSavings)) +
      "</table><table>" +
      row("Annual contribution", money(inputs.annualContribution)) +
      row("Desired monthly income", money(inputs.desiredMonthlyIncome)) +
      row("Social Security", money(inputs.ssMonthly)) +
      row("Pension", money(inputs.pensionMonthly)) +
      row("Returns", pct(inputs.preReturn) + " before / " + pct(inputs.postReturn) + " after") +
      row("Inflation", pct(inputs.inflation)) +
      row("Annuity allocation", pct(inputs.annuityAllocation)) +
      row("Whole life share of pre-tax savings", pct(inputs.wholeLifePretaxShare)) +
      "</table></div></section>" +
      '<section class="meaning"><h2>What the numbers could mean</h2>' +
      notes
        .map(function (text) {
          return "<p>" + escapeHtml(text) + "</p>";
        })
        .join("") +
      '<table class="support">' +
      row("Savings at retirement", money(results.savingsAtRetirement)) +
      row("Savings last until", results.savingsLastUntil) +
      row("Shortfall after savings run out", money(results.totalShortfallToday)) +
      row("Estimated IRMAA over retirement", money(results.irmaaTotalToday)) +
      row("Highest yearly IRMAA", money(results.irmaaPeakYearly)) +
      "</table></section>" +
      '<section class="strategies"><h2>Strategy illustrations vs doing nothing</h2>' +
      "<p>Each illustration is compared with doing nothing, including the tradeoffs. These are illustrations, not recommendations.</p>" +
      (comparisonHtml
        ? '<table class="compare"><thead><tr><th>Illustration</th><th>Savings could run out</th><th>Shortfall after savings run out</th><th>Estimated IRMAA over retirement</th></tr></thead><tbody>' +
          comparisonHtml +
          "</tbody></table>"
        : "") +
      strategyBlock("Lifetime income annuity", results.strategyAnnuity) +
      strategyBlock("Non-qualified annuity", results.strategyNonqualified) +
      strategyBlock("Whole life cash value", results.strategyWholeLife) +
      strategyBlock("Roth conversions before Medicare", results.strategyRoth) +
      "</section>" +
      '<section class="next-step"><h2>' +
      escapeHtml(ctaHeadline) +
      "</h2><p>" +
      escapeHtml(ctaSupport) +
      '</p><p>If you want to review these numbers, you can book a no-obligation conversation: <a href="' +
      escapeHtml(bookingUrl) +
      '">' +
      escapeHtml(bookingUrl) +
      "</a></p></section>" +
      '<section class="disclosures"><h2>Important illustration notes</h2>' +
      disclaimerHtml +
      "</section>" +
      "</div></td></tr></tbody><tfoot><tr><td>" +
      footerHtml +
      "</td></tr></tfoot></table></div></body></html>"
    );
  }

  return {
    validateLead: validateLead,
    snapshotFromResult: snapshotFromResult,
    buildLeadPayload: buildLeadPayload,
    buildLeadRequest: buildLeadRequest,
    interpretLeadResponse: interpretLeadResponse,
    buildReportHtml: buildReportHtml,
    reportPreview: reportPreview,
    escapeHtml: escapeHtml,
    PHONE_CONSENT_TEXT: PHONE_CONSENT_TEXT,
    PRIVACY_NOTE: PRIVACY_NOTE,
    FIRM_DISCLAIMER: FIRM_DISCLAIMER,
  };
});

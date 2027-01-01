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

  function snapshotFromResult(result, headlines, strategies) {
    var input = (result && result.input) || {};
    var focus = result && result.input && result.input.annuityAllocation > 0 ? result.scenario : result && result.baseline;
    focus = focus || {};
    var peak = focus.irmaa && focus.irmaa.peakYear;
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
        savingsLastUntil: lastsLabel(focus, input.planToAge),
        totalShortfallToday: focus.totalShortfallToday,
        irmaaTotalToday: focus.irmaa ? focus.irmaa.totalToday : "",
        irmaaPeakYearly: peak ? peak.yearlyTotal : 0,
        irmaaYear: focus.irmaa ? focus.irmaa.year : "",
        strategyAnnuity: (strategies && strategies.annuity) || "",
        strategyNonqualified: (strategies && strategies.nonqualified) || "",
        strategyWholeLife: (strategies && strategies.wholeLife) || "",
        strategyRoth: (strategies && strategies.roth) || "",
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

    // FormSubmit turns reCAPTCHA on by default. This AJAX JSON post has no
    // captcha widget, so the flag is included when leadCapture.disableCaptcha is set.
    if (leadCapture.disableCaptcha) payload._captcha = "false";

    return payload;
  }

  function buildLeadRequest(endpointUrl, payload) {
    var url = trim(endpointUrl);
    if (!url) {
      return { skip: true, reason: "empty-endpoint" };
    }
    return {
      skip: false,
      url: url,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload || {}),
    };
  }

  function row(label, value) {
    return "<tr><th>" + escapeHtml(label) + "</th><td>" + escapeHtml(value) + "</td></tr>";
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

    var logoBlock = logo
      ? '<img class="logo" src="' + escapeHtml(logo) + '" alt="' + escapeHtml(brand) + '" />'
      : "<p class=\"brand\">" + escapeHtml(brand) + "</p>";

    var disclaimerHtml = disclaimers
      .map(function (text) {
        return "<p>" + escapeHtml(text) + "</p>";
      })
      .join("");

    return (
      "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\" />" +
      "<title>Retirement and Medicare report | " +
      escapeHtml(brand) +
      "</title><style>" +
      "@page { size: letter; margin: 0.5in; }" +
      "body { margin: 0; color: #1c2428; font: 11px/1.35 Georgia, 'Times New Roman', serif; }" +
      ".logo { width: 180px; height: auto; }" +
      "h1 { margin: 8px 0 2px; font-size: 18px; }" +
      "h2 { margin: 10px 0 4px; font-size: 13px; }" +
      "p { margin: 0 0 4px; }" +
      ".meta { color: #5c676c; }" +
      "table { width: 100%; border-collapse: collapse; margin: 0 0 6px; }" +
      "th, td { border-bottom: 1px solid #e2d8c8; text-align: left; vertical-align: top; padding: 2px 4px; }" +
      "th { width: 34%; font-weight: 700; }" +
      ".cols { display: table; width: 100%; }" +
      ".cols > div { display: table-cell; width: 50%; vertical-align: top; padding-right: 10px; }" +
      ".note { font-size: 10px; color: #5c676c; }" +
      "</style></head><body>" +
      logoBlock +
      "<h1>Retirement and Medicare (IRMAA) report</h1>" +
      "<p class=\"meta\">Prepared for " +
      escapeHtml(contact.fullName || "") +
      " · " +
      escapeHtml(brand) +
      (agent ? " · " + escapeHtml(agent) : "") +
      (title ? ", " + escapeHtml(title) : "") +
      "</p>" +
      "<p class=\"note\">Hypothetical illustration for education only. Figures use the numbers entered and can differ from actual results.</p>" +
      "<div class=\"cols\"><div>" +
      "<h2>Your numbers</h2><table>" +
      row("Current age", inputs.currentAge) +
      row("Retirement age", inputs.retirementAge) +
      row("Plan-to age", inputs.planToAge) +
      row("Filing status", filingLabel(inputs.filingStatus, inputs.livedWithSpouse)) +
      row("Pre-tax savings", money(inputs.pretaxSavings)) +
      row("Roth savings", money(inputs.rothSavings)) +
      row("Taxable savings", money(inputs.taxableSavings)) +
      row("Life insurance cash value", money(inputs.cashValueSavings)) +
      row("Annual contribution", money(inputs.annualContribution)) +
      row("Desired monthly income", money(inputs.desiredMonthlyIncome)) +
      row("Social Security", money(inputs.ssMonthly)) +
      row("Pension", money(inputs.pensionMonthly)) +
      row("Returns", pct(inputs.preReturn) + " before / " + pct(inputs.postReturn) + " after") +
      row("Inflation", pct(inputs.inflation)) +
      row("Whole life share of pre-tax savings", pct(inputs.wholeLifePretaxShare)) +
      "</table></div><div>" +
      "<h2>Headline results</h2><table>" +
      row("Income from savings", results.headlineGap) +
      row("Savings timeline", results.headlineAge) +
      row("Later shortfall", results.headlineShortfall) +
      row("Medicare IRMAA", results.headlineIrmaa) +
      row("Savings at retirement", money(results.savingsAtRetirement)) +
      row("Savings last until", results.savingsLastUntil) +
      row("Shortfall after savings run out", money(results.totalShortfallToday)) +
      row("Estimated IRMAA over retirement", money(results.irmaaTotalToday)) +
      row("Highest yearly IRMAA", money(results.irmaaPeakYearly)) +
      "</table></div></div>" +
      "<h2>Strategy illustrations</h2>" +
      "<p><strong>Lifetime income annuity.</strong> " +
      escapeHtml(results.strategyAnnuity) +
      "</p>" +
      "<p><strong>Non-qualified annuity.</strong> " +
      escapeHtml(results.strategyNonqualified) +
      "</p>" +
      "<p><strong>Whole life cash value.</strong> " +
      escapeHtml(results.strategyWholeLife) +
      "</p>" +
      "<p><strong>Roth conversions before Medicare.</strong> " +
      escapeHtml(results.strategyRoth) +
      "</p>" +
      "<h2>Important illustration notes</h2>" +
      disclaimerHtml +
      "</body></html>"
    );
  }

  return {
    validateLead: validateLead,
    snapshotFromResult: snapshotFromResult,
    buildLeadPayload: buildLeadPayload,
    buildLeadRequest: buildLeadRequest,
    buildReportHtml: buildReportHtml,
    reportPreview: reportPreview,
    escapeHtml: escapeHtml,
    PHONE_CONSENT_TEXT: PHONE_CONSENT_TEXT,
    PRIVACY_NOTE: PRIVACY_NOTE,
    FIRM_DISCLAIMER: FIRM_DISCLAIMER,
  };
});

import test from "node:test";
import assert from "node:assert/strict";
import lead from "../js/lead.js";

const validContact = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  phone: "",
  phoneConsent: false,
};

test("lead validation requires first name, last name, and email", function () {
  var checked = lead.validateLead({ firstName: "", lastName: " ", email: "" });
  assert.equal(checked.ok, false);
  assert.equal(checked.errors.includes("Enter your first name."), true);
  assert.equal(checked.errors.includes("Enter your last name."), true);
  assert.equal(checked.errors.includes("Enter your email."), true);
});

test("lead validation rejects an invalid email and accepts a blank phone", function () {
  var bad = lead.validateLead(Object.assign({}, validContact, { email: "not-an-email" }));
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.includes("Enter a valid email address."), true);

  var good = lead.validateLead(validContact);
  assert.equal(good.ok, true);
  assert.equal(good.values.fullName, "Ada Lovelace");
  assert.equal(good.values.phone, "");
});

test("a shared phone number requires consent and a plausible number", function () {
  var missingConsent = lead.validateLead(
    Object.assign({}, validContact, { phone: "(555) 010-0148", phoneConsent: false })
  );
  assert.equal(missingConsent.ok, false);
  assert.equal(
    missingConsent.errors.includes("Check the phone consent box if you share a phone number."),
    true
  );

  var badPhone = lead.validateLead(
    Object.assign({}, validContact, { phone: "12", phoneConsent: true })
  );
  assert.equal(badPhone.ok, false);

  var good = lead.validateLead(
    Object.assign({}, validContact, { phone: "(555) 010-0148", phoneConsent: true })
  );
  assert.equal(good.ok, true);
  assert.equal(good.values.phoneConsent, true);
});

test("payload includes contact details, inputs, key results, and FormSubmit fields", function () {
  var payload = lead.buildLeadPayload({
    contact: {
      firstName: "Ada",
      lastName: "Lovelace",
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      phone: "",
      phoneConsent: false,
    },
    inputs: {
      currentAge: 60,
      retirementAge: 67,
      planToAge: 95,
      filingStatus: "single",
      pretaxSavings: 1400000,
      rothSavings: 60000,
      taxableSavings: 80000,
      cashValueSavings: 25000,
      annualContribution: 22000,
      preReturn: 0.06,
      postReturn: 0.045,
      inflation: 0.03,
      desiredMonthlyIncome: 10500,
      ssMonthly: 2900,
      pensionMonthly: 0,
      annuityAllocation: 0,
      payoutRate: 0.066,
    },
    results: {
      headlineGap: "$7,600 of the monthly income you want isn't guaranteed.",
      headlineAge: "Your savings could run out at age 94.",
      headlineShortfall: "After that, you could be about $167,528 short.",
      headlineIrmaa: "You could pay about $15,899 in extra Medicare premiums.",
      savingsAtRetirement: 2000000,
      savingsLastUntil: "Age 94",
      totalShortfallToday: 167528,
      irmaaTotalToday: 15899,
      irmaaPeakYearly: 1189,
      irmaaYear: 2027,
      strategyAnnuity: "Lifetime annuity summary",
      strategyNonqualified: "Non-qualified summary",
      strategyWholeLife: "Whole life summary",
      strategyRoth: "Roth summary",
    },
    leadCapture: {
      subjectPrefix: "New calculator lead",
      disableCaptcha: true,
    },
    honey: "",
    phoneConsentText: lead.PHONE_CONSENT_TEXT,
    phoneConsentAt: "2027-01-01T01:41:00.000Z",
    pageUrl: "https://thefiduciaryfirm.github.io/retirement-income-gap-calculator/",
  });

  assert.equal(payload.name, "Ada Lovelace");
  assert.equal(payload.email, "ada@example.com");
  assert.equal(payload.firstName, "Ada");
  assert.equal(payload.lastName, "Lovelace");
  assert.equal(payload.currentAge, 60);
  assert.equal(payload.pretaxSavings, "$1,400,000");
  assert.equal(payload.headlineIrmaa.includes("IRMAA") || payload.headlineIrmaa.includes("Medicare"), true);
  assert.equal(payload.strategyRoth, "Roth summary");
  assert.equal(payload._subject, "New calculator lead: Ada Lovelace");
  assert.equal(payload._template, "table");
  assert.equal(payload._honey, "");
  assert.equal(payload._captcha, "false");
  assert.equal(payload._url, "https://thefiduciaryfirm.github.io/retirement-income-gap-calculator/");
  assert.equal(payload.phoneConsentText, lead.PHONE_CONSENT_TEXT);
  assert.equal(payload.phoneConsentAt, "2027-01-01T01:41:00.000Z");
  assert.equal(payload.phoneConsentText.includes("automated technology"), true);
  assert.equal(payload.phoneConsentText.includes("Heather Allred"), true);
});

test("married filing separately is labeled with the lived-with-spouse answer", function () {
  var together = lead.buildLeadPayload({
    contact: validContact,
    inputs: { filingStatus: "marriedSeparate", livedWithSpouse: true, wholeLifePretaxShare: 0.15 },
    results: {},
    leadCapture: {},
  });
  var apart = lead.buildLeadPayload({
    contact: validContact,
    inputs: { filingStatus: "marriedSeparate", livedWithSpouse: false, wholeLifePretaxShare: 0.3 },
    results: {},
    leadCapture: {},
  });
  assert.equal(together.filingStatus, "Married filing separately, lived with spouse");
  assert.equal(apart.filingStatus, "Married filing separately, did not live with spouse");
  assert.equal(together.wholeLifePretaxShare, "15%");
  assert.equal(apart.wholeLifePretaxShare, "30%");
});

test("FormSubmit request uses a form-encoded AJAX body and skips an empty endpoint", function () {
  var payload = {
    email: "ada@example.com",
    _subject: "New calculator lead: Ada Lovelace",
    _captcha: "false",
    _url: "https://thefiduciaryfirm.github.io/retirement-income-gap-calculator/",
  };
  var request = lead.buildLeadRequest(
    "https://formsubmit.co/ajax/thefiduciaryfirm@gmail.com",
    payload
  );
  assert.equal(request.skip, false);
  assert.equal(request.url, "https://formsubmit.co/ajax/thefiduciaryfirm@gmail.com");
  assert.equal(request.method, "POST");
  assert.equal(request.headers["Content-Type"], "application/x-www-form-urlencoded;charset=UTF-8");
  assert.equal(request.headers.Accept, "application/json");
  assert.equal(request.body.includes("email=ada%40example.com"), true);
  assert.equal(request.body.includes("_captcha=false"), true);
  assert.equal(request.body.includes("_url="), true);

  var skipped = lead.buildLeadRequest("", payload);
  assert.equal(skipped.skip, true);
  assert.equal(skipped.reason, "empty-endpoint");
});

test("FormSubmit activation replies are treated as a stored lead, and success false is a failure", function () {
  var activation = lead.interpretLeadResponse(true, {
    success: "false",
    message: "This form needs Activation. We've sent you an email containing an 'Activate Form' link.",
  });
  assert.equal(activation.ok, true);
  assert.equal(activation.activation, true);

  var delivered = lead.interpretLeadResponse(true, { success: "true", message: "The form was submitted successfully." });
  assert.equal(delivered.ok, true);
  assert.equal(delivered.activation, false);

  var refused = lead.interpretLeadResponse(true, {
    success: "false",
    message: "Make sure you open this page through a web server, FormSubmit will not work in pages browsed as HTML files.",
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.activation, false);
});

test("report preview lists the visitor's gap, savings age, IRMAA, and strategy tradeoffs", function () {
  var items = lead.reportPreview({
    input: {
      desiredMonthlyIncome: 10500,
      ssMonthly: 2900,
      pensionMonthly: 0,
      annuityAllocation: 0,
      planToAge: 95,
    },
    baseline: {
      lasts: false,
      depletionAge: 94,
      annuityMonthlyToday: 0,
      irmaa: { totalToday: 15899 },
      totalShortfallToday: 167528,
    },
    strategies: {
      annuity: { irmaa: { totalToday: 15899 }, totalShortfallToday: 40610 },
      nonqualified: { irmaa: { totalToday: 16347 }, totalShortfallToday: 152309 },
      wholeLife: { irmaa: { totalToday: 12858 }, totalShortfallToday: 243598 },
      roth: { irmaa: { totalToday: 12912 }, totalShortfallToday: 306810 },
    },
  });
  assert.equal(items[0], "$7,600 a month that would have to come from savings");
  assert.equal(items[1], "Savings could run out at age 94");
  assert.equal(items[2], "About $15,899 in estimated IRMAA over retirement");
  assert.equal(items[3], "How each illustration compares with doing nothing, including the tradeoffs.");
  assert.equal(items.join(" ").includes("could improve these estimated numbers"), false);
});

test("report html includes branding, headlines, strategies, and disclaimers", function () {
  var html = lead.buildReportHtml({
    brandName: "The Fiduciary Firm",
    agentName: "Heather Allred",
    contact: { fullName: "Ada Lovelace" },
    inputs: { currentAge: 60, retirementAge: 67, planToAge: 95, filingStatus: "single" },
    results: {
      headlineGap: "Savings income headline",
      headlineIrmaa: "IRMAA headline",
      strategyAnnuity: "Annuity card",
      strategyRoth: "Roth card",
    },
    disclaimers: [
      "Policy loans reduce cash value and the death benefit. This illustration assumes the policy stays in force and is not a modified endowment contract.",
      "Surrender charges and fees may apply, depending on the contract.",
      "Annuity guarantees are backed solely by the claims-paying ability of the issuing insurer.",
      "Roth conversions can raise taxable income in the conversion year. The estimated conversion tax shown uses a flat sample rate and is not a tax calculation.",
      lead.FIRM_DISCLAIMER,
    ],
  });
  assert.equal(html.includes("The Fiduciary Firm"), true);
  assert.equal(html.includes("Ada Lovelace"), true);
  assert.equal(html.includes("Savings income headline"), true);
  assert.equal(html.includes("IRMAA headline"), true);
  assert.equal(html.includes("Annuity card"), true);
  assert.equal(html.includes("Roth card"), true);
  assert.equal(html.includes("modified endowment contract"), true);
  assert.equal(html.includes("Surrender charges"), true);
  assert.equal(html.includes("claims-paying ability"), true);
  assert.equal(html.includes("flat sample rate"), true);
  assert.equal(html.includes(lead.FIRM_DISCLAIMER), true);
  assert.equal(html.includes("we do not offer investment advisory, securities, or comprehensive financial planning services."), true);
});

test("report html is a print-ready branded document with summary figures and footer links", function () {
  var html = lead.buildReportHtml({
    brandName: "The Fiduciary Firm",
    agentName: "Heather Allred",
    agentTitle: "Independent annuity and life insurance agent",
    homeUrl: "https://www.thefiduciaryfirm.com",
    bookingUrl: "https://calendly.com/thefiduciaryfirm-info",
    preparedOn: "2027-01-01T12:00:00.000Z",
    contact: { fullName: "Ada Lovelace" },
    inputs: {
      currentAge: 60,
      retirementAge: 67,
      planToAge: 95,
      filingStatus: "single",
      pretaxSavings: 1400000,
      desiredMonthlyIncome: 10500,
      ssMonthly: 2900,
    },
    results: {
      monthlyNotGuaranteed: 7600,
      lasts: false,
      depletionAge: 94,
      planToAge: 95,
      savingsLastUntil: "Age 94",
      totalShortfallToday: 167528,
      irmaaTotalToday: 15899,
      irmaaPeakYearly: 1189,
      irmaaYear: 2027,
      headlineGap: "$7,600 of the monthly income you want isn't covered by guaranteed or fixed income. It has to come from your savings.",
      headlineAge: "Your savings could run out at age 94.",
      headlineShortfall: "After that, you could be about $167,528 short.",
      headlineIrmaa: "You could pay about $15,899 in extra Medicare premiums.",
      strategyAnnuity: "Annuity card",
      strategyWholeLife: "Whole life card",
      comparison: [
        { label: "Doing nothing", savingsLastUntil: "Age 94", totalShortfallToday: 167528, irmaaTotalToday: 15899 },
        { label: "Lifetime income annuity", savingsLastUntil: "Through age 95", totalShortfallToday: 40610, irmaaTotalToday: 15899 },
      ],
    },
    disclaimers: [lead.FIRM_DISCLAIMER],
  });

  assert.equal(html.includes("Prepared for"), true);
  assert.equal(html.includes("Ada Lovelace"), true);
  assert.equal(html.includes("January 1, 2027"), true);
  assert.equal(html.includes("Monthly income not guaranteed"), true);
  assert.equal(html.includes("$7,600"), true);
  assert.equal(html.includes("Age savings could run out"), true);
  assert.equal(html.includes("Estimated shortfall"), true);
  assert.equal(html.includes("$167,528"), true);
  assert.equal(html.includes("Estimated lifetime Medicare IRMAA surcharge"), true);
  assert.equal(html.includes("$15,899"), true);
  assert.equal(html.includes("Your inputs"), true);
  assert.equal(html.includes("What the numbers could mean"), true);
  assert.equal(html.includes("Strategy illustrations vs doing nothing"), true);
  assert.equal(html.includes("Doing nothing"), true);
  assert.equal(html.includes("https://calendly.com/thefiduciaryfirm-info"), true);
  assert.equal(html.includes('href="https://www.thefiduciaryfirm.com"'), true);
  assert.equal(html.includes("www.thefiduciaryfirm.com"), true);
  assert.equal(html.includes("calendly.com/thefiduciaryfirm-info"), true);
  assert.equal(html.indexOf("Prepared for") < html.indexOf("www.thefiduciaryfirm.com"), true);
  assert.equal(html.includes("@page"), true);
  assert.equal(html.includes("@media print"), true);
  assert.equal(html.includes("print-color-adjust:exact"), true);
  assert.equal(html.includes("break-inside:avoid"), true);
  assert.equal(html.includes("size:letter"), true);
  assert.equal(html.includes(lead.FIRM_DISCLAIMER), true);
  assert.equal(html.includes("viewport"), true);
});

test("snapshot includes comparison figures used by the printable report", function () {
  var snapshot = lead.snapshotFromResult(
    {
      input: {
        currentAge: 60,
        retirementAge: 67,
        planToAge: 95,
        desiredMonthlyIncome: 10500,
        ssMonthly: 2900,
        pensionMonthly: 0,
        annuityAllocation: 0,
      },
      savingsAtRetirement: 2000000,
      baseline: {
        lasts: false,
        depletionAge: 94,
        monthlyGapToday: 7600,
        totalShortfallToday: 167528,
        irmaa: { totalToday: 15899, year: 2027, peakYear: { yearlyTotal: 1189 } },
      },
      scenario: {},
      strategies: {
        annuity: { lasts: true, totalShortfallToday: 0, irmaa: { totalToday: 12000 } },
        nonqualified: { lasts: false, depletionAge: 94, totalShortfallToday: 150000, irmaa: { totalToday: 16000 } },
        wholeLife: { lasts: false, depletionAge: 93, totalShortfallToday: 180000, irmaa: { totalToday: 14000 } },
        roth: { lasts: false, depletionAge: 94, totalShortfallToday: 170000, irmaa: { totalToday: 13000 } },
      },
    },
    { gap: "gap", age: "age", shortfall: "shortfall", irmaa: "irmaa" },
    { annuity: "a", nonqualified: "n", wholeLife: "w", roth: "r" }
  );

  assert.equal(snapshot.results.monthlyNotGuaranteed, 7600);
  assert.equal(snapshot.results.comparison.length, 5);
  assert.equal(snapshot.results.comparison[0].label, "Doing nothing");
  assert.equal(snapshot.results.comparison[1].savingsLastUntil, "Through age 95");
  assert.equal(snapshot.results.comparison[3].irmaaTotalToday, 14000);
});

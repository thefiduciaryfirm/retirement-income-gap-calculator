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

test("FormSubmit request uses the AJAX JSON headers and skips an empty endpoint", function () {
  var payload = { email: "ada@example.com", _subject: "New calculator lead: Ada Lovelace" };
  var request = lead.buildLeadRequest(
    "https://formsubmit.co/ajax/thefiduciaryfirm@gmail.com",
    payload
  );
  assert.equal(request.skip, false);
  assert.equal(request.url, "https://formsubmit.co/ajax/thefiduciaryfirm@gmail.com");
  assert.equal(request.method, "POST");
  assert.equal(request.headers["Content-Type"], "application/json");
  assert.equal(request.headers.Accept, "application/json");
  assert.equal(JSON.parse(request.body).email, "ada@example.com");

  var skipped = lead.buildLeadRequest("", payload);
  assert.equal(skipped.skip, true);
  assert.equal(skipped.reason, "empty-endpoint");
});

test("report preview lists the visitor's gap, savings age, IRMAA, and helpful strategies", function () {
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
  assert.equal(items[0], "$7,600 a month that isn't guaranteed");
  assert.equal(items[1], "Savings could run out at age 94");
  assert.equal(items[2], "About $15,899 in estimated IRMAA over retirement");
  assert.equal(items[3].includes("lifetime income annuity"), true);
  assert.equal(items[3].includes("non-qualified annuity"), true);
  assert.equal(items[3].includes("whole life cash value"), true);
  assert.equal(items[3].includes("Roth conversions before Medicare"), true);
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
    disclaimers: ["This is not tax, legal, or investment advice."],
  });
  assert.equal(html.includes("The Fiduciary Firm"), true);
  assert.equal(html.includes("Ada Lovelace"), true);
  assert.equal(html.includes("Savings income headline"), true);
  assert.equal(html.includes("IRMAA headline"), true);
  assert.equal(html.includes("Annuity card"), true);
  assert.equal(html.includes("Roth card"), true);
  assert.equal(html.includes("This is not tax, legal, or investment advice."), true);
});

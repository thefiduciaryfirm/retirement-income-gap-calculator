import test from "node:test";
import assert from "node:assert/strict";
import calc from "../js/calc.js";

function base(overrides) {
  return Object.assign(
    {
      currentAge: 62,
      retirementAge: 62,
      planToAge: 64,
      currentSavings: 20000,
      annualContribution: 0,
      preReturn: 0,
      postReturn: 0,
      desiredMonthlyIncome: 1000,
      ssMonthly: 0,
      pensionMonthly: 0,
      inflation: 0,
      annuityAllocation: 0,
      payoutRate: 0.06,
    },
    overrides
  );
}

test("accumulation compounds annually, then adds the contribution", function () {
  var result = calc.project(
    base({
      currentAge: 50,
      retirementAge: 52,
      planToAge: 54,
      currentSavings: 1000,
      annualContribution: 100,
      preReturn: 0.1,
      desiredMonthlyIncome: 0,
    })
  );
  assert.equal(result.ok, true);
  // Year 1: 1000 * 1.1 + 100 = 1200
  // Year 2: 1200 * 1.1 + 100 = 1420
  assert.equal(calc.roundMoney(result.savingsAtRetirement), 1420);
});

test("already retired: savings stay at the amount entered", function () {
  var result = calc.project(base({ currentSavings: 20000 }));
  assert.equal(result.savingsAtRetirement, 20000);
  assert.equal(result.yearsToRetirement, 0);
});

test("savings run out and the shortfall matches a hand calculation", function () {
  // Ages 62, 63, 64. Need 12,000 after tax each year. Start with 20,000 pre-tax.
  // Default sample ordinary rate is 18%, so the gross withdrawal is 12,000 / 0.82.
  // Age 62: withdraw 14,634.15, remain 5,365.85
  // Age 63: after-tax amount available is 4,400, unmet 7,600, remain 0. Depletion age 63.
  // Age 64: unmet 12,000
  // Total shortfall 19,600. Monthly gap after savings are gone: 1,000.
  var result = calc.project(base());
  var plan = result.baseline;
  assert.equal(plan.lasts, false);
  assert.equal(plan.depletionAge, 63);
  assert.equal(calc.roundMoney(plan.yearly[0].withdrawal), 14634.15);
  assert.equal(calc.roundMoney(plan.yearly[1].unmet), 7600);
  assert.equal(calc.roundMoney(plan.yearly[2].unmet), 12000);
  assert.equal(calc.roundMoney(plan.totalShortfallToday), 19600);
  assert.equal(calc.roundMoney(plan.monthlyGapToday), 1000);
  assert.equal(plan.guaranteedShare, 0);
  assert.equal(plan.atRiskShare, 1);
});

test("sufficient savings last through the plan-to age and the gap is zero", function () {
  var result = calc.project(base({ currentSavings: 100000 }));
  var plan = result.baseline;
  assert.equal(plan.lasts, true);
  assert.equal(plan.depletionAge, null);
  assert.equal(calc.roundMoney(plan.totalShortfallToday), 0);
  assert.equal(calc.roundMoney(plan.monthlyGapToday), 0);
  // 3 years * (12,000 / 0.82) withdrawn from pre-tax savings; the rest remains at 0% growth.
  assert.equal(calc.roundMoney(plan.endingBalance), 56097.56);
});

test("Social Security and pension reduce the amount drawn from savings", function () {
  var result = calc.project(
    base({
      currentSavings: 100000,
      ssMonthly: 400,
      pensionMonthly: 100,
      desiredMonthlyIncome: 1000,
    })
  );
  // Guaranteed 500/month, need 500/month = 6,000/year for 3 years.
  assert.equal(calc.roundMoney(result.baseline.yearly[0].needFromSavings), 6000);
  assert.equal(calc.roundMoney(result.baseline.guaranteedShare), 0.5);
  assert.equal(calc.roundMoney(result.baseline.atRiskShare), 0.5);
  assert.equal(result.baseline.lasts, true);
});

test("inflation raises later withdrawals and is removed when reporting today's dollars", function () {
  var result = calc.project(
    base({
      currentSavings: 10000,
      planToAge: 64,
      desiredMonthlyIncome: 1000 / 12,
      inflation: 0.1,
    })
  );
  // Desired annual income: 1,000 then 1,100 then 1,210.
  assert.equal(calc.roundMoney(result.baseline.yearly[0].desired), 1000);
  assert.equal(calc.roundMoney(result.baseline.yearly[1].desired), 1100);
  assert.equal(calc.roundMoney(result.baseline.yearly[2].desired), 1210);
  assert.equal(calc.roundMoney(result.baseline.yearly[0].withdrawal), 1219.51);
  assert.equal(calc.roundMoney(result.baseline.yearly[1].withdrawal), 1341.46);
  assert.equal(calc.roundMoney(result.baseline.yearly[2].withdrawal), 1475.61);
  assert.equal(result.baseline.lasts, true);
  assert.equal(calc.roundMoney(result.baseline.endingBalance), 5963.41);
});

test("an annuity illustration can shrink the monthly gap and the total shortfall", function () {
  // Horizon is long enough that cumulative illustrated payouts can exceed the premium.
  // Ages 62 through 80 inclusive = 19 years. Need 12,000/year. No growth, no inflation.
  var shared = {
    currentSavings: 100000,
    planToAge: 80,
    annuityAllocation: 0,
  };
  var without = calc.project(base(shared));
  var withAnnuity = calc.project(
    base(
      Object.assign({}, shared, {
        annuityAllocation: 0.5,
        payoutRate: 0.066,
      })
    )
  );
  // 50% of 100,000 = 50,000 premium. Level payout 3,300/year, all from pre-tax savings.
  // Sample ordinary tax on that payout is 18%, so 2,706 remains for spending.
  // Remaining savings 50,000. Need from savings: 12,000 - 2,706 = 9,294.
  assert.equal(calc.roundMoney(withAnnuity.scenario.annuityPremium), 50000);
  assert.equal(calc.roundMoney(withAnnuity.scenario.annuityAnnualIncome), 3300);
  assert.equal(calc.roundMoney(withAnnuity.scenario.yearly[0].needFromSavings), 9294);
  assert.equal(without.baseline.lasts, false);
  assert.equal(without.baseline.depletionAge, 68);
  assert.ok(withAnnuity.scenario.totalShortfallToday < without.baseline.totalShortfallToday);
  assert.ok(withAnnuity.scenario.monthlyGapToday < without.baseline.monthlyGapToday);
  assert.equal(calc.roundMoney(withAnnuity.scenario.monthlyGapToday), 774.5);
  assert.ok(withAnnuity.scenario.guaranteedShare > without.baseline.guaranteedShare);
});

test("a large enough annuity illustration can cover the income that savings alone cannot", function () {
  // Need 12,000/year after tax. Savings 100,000. The pre-tax payout is taxed at 18%,
  // so the illustrated payout rate is 12,000 / 0.82 / 100,000.
  var result = calc.project(
    base({
      currentSavings: 100000,
      planToAge: 80,
      annuityAllocation: 1,
      payoutRate: 12000 / 0.82 / 100000,
    })
  );
  assert.equal(result.ok, true);
  assert.equal(calc.roundMoney(result.scenario.annuityAnnualIncome), 14634.15);
  assert.equal(result.scenario.lasts, true);
  assert.equal(calc.roundMoney(result.scenario.totalShortfallToday), 0);
  assert.equal(calc.roundMoney(result.scenario.monthlyGapToday), 0);
  assert.equal(result.baseline.lasts, false);
  assert.equal(result.baseline.depletionAge, 68);
});

test("payout rates interpolate between configured ages", function () {
  var table = { 65: 0.06, 70: 0.07 };
  assert.equal(calc.payoutRateForAge(65, table), 0.06);
  assert.equal(calc.payoutRateForAge(70, table), 0.07);
  assert.equal(calc.roundMoney(calc.payoutRateForAge(67.5, table) * 1000) / 1000, 0.065);
  assert.equal(calc.payoutRateForAge(60, table), 0.06);
  assert.equal(calc.payoutRateForAge(80, table), 0.07);
});

test("validation rejects a plan-to age that is not after retirement", function () {
  var result = calc.project(base({ retirementAge: 67, planToAge: 67, currentAge: 55 }));
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(function (msg) { return /Plan-to age/.test(msg); }));
});

test("blank account balances count as zero and accounts add together", function () {
  var result = calc.project(
    base({
      currentSavings: undefined,
      pretaxSavings: 20000,
      rothSavings: "",
      taxableSavings: "",
      cashValueSavings: "",
    })
  );
  assert.equal(result.ok, true);
  assert.equal(result.input.currentSavings, 20000);
  assert.equal(result.input.rothSavings, 0);
  assert.equal(result.baseline.depletionAge, 63);
  assert.equal(calc.roundMoney(result.baseline.totalShortfallToday), 19600);
});

test("2027 IRMAA tiers match the published single and joint brackets", function () {
  var rules = { irmaa: undefined };
  var singleLow = calc.irmaaForMagi(112000, "single", { irmaa: { single: [], marriedJoint: [] } }, 1);
  assert.equal(singleLow.tier, 0);

  var projectRules = calc.project(base()).input.rules;
  var tier1 = calc.irmaaForMagi(112000.01, "single", projectRules, 1);
  assert.equal(tier1.tier, 1);
  assert.equal(calc.roundMoney(tier1.yearlyTotal), calc.roundMoney((83.7 + 15.4) * 12));

  var jointSameIncome = calc.irmaaForMagi(120000, "marriedJoint", projectRules, 1);
  assert.equal(jointSameIncome.tier, 0);

  var top = calc.irmaaForMagi(500000, "single", projectRules, 1);
  assert.equal(top.tier, 5);
  assert.equal(calc.roundMoney(top.monthlyTotal), calc.roundMoney(502.4 + 96.4));
  void rules;
});

test("required distributions use birth year and the Uniform Lifetime Table", function () {
  assert.equal(calc.rmdStartAge(1971), 75);
  assert.equal(calc.rmdStartAge(1956), 73);
  assert.equal(calc.uniformFactor(75), 24.6);

  var result = calc.project(
    base({
      currentAge: 75,
      retirementAge: 75,
      planToAge: 76,
      currentSavings: 246000,
      desiredMonthlyIncome: 0,
      ssMonthly: 0,
    })
  );
  // Age 75 in 2026 implies birth year 1951, so the SECURE 2.0 RMD age is 73.
  assert.equal(result.baseline.birthYear, 1951);
  assert.equal(result.baseline.rmdStartAge, 73);
  assert.equal(calc.roundMoney(result.baseline.yearly[0].rmd), 10000);
  assert.equal(calc.roundMoney(result.baseline.yearly[0].magi), 10000);
});

test("cash-value loans are not added to estimated MAGI", function () {
  var result = calc.project(
    base({
      currentAge: 66,
      retirementAge: 66,
      planToAge: 67,
      currentSavings: undefined,
      pretaxSavings: 0,
      rothSavings: 0,
      taxableSavings: 0,
      cashValueSavings: 50000,
      desiredMonthlyIncome: 1000,
      ssMonthly: 0,
    })
  );
  assert.equal(calc.roundMoney(result.baseline.yearly[0].cashValueLoan), 12000);
  assert.equal(calc.roundMoney(result.baseline.yearly[0].magi), 0);
});

test("a non-qualified annuity exclusion ratio leaves only the earnings portion taxable", function () {
  // Premium 100,000, payment 6,000 for 20 years: expected return 120,000.
  // Exclusion ratio = 100000/120000. Taxable share = 1 - that ratio.
  var ratio = calc.exclusionRatio(100000, 6000, 20);
  assert.equal(calc.roundMoney(ratio), calc.roundMoney(100000 / 120000));
  assert.ok(ratio < 1);
});

test("pre-tax withdrawals can create estimated IRMAA, and filing jointly can change the tier", function () {
  var shared = {
    currentAge: 65,
    retirementAge: 65,
    planToAge: 70,
    currentSavings: 2000000,
    desiredMonthlyIncome: 15000,
    ssMonthly: 2000,
    inflation: 0,
    postReturn: 0,
  };
  var single = calc.project(base(Object.assign({}, shared, { filingStatus: "single" })));
  var joint = calc.project(base(Object.assign({}, shared, { filingStatus: "marriedJoint" })));
  assert.ok(single.baseline.yearly[0].magi > 112000);
  assert.ok(single.baseline.irmaa.totalToday > 0);
  assert.ok(single.baseline.irmaa.peakTier >= 1);
  assert.ok(joint.baseline.irmaa.totalToday <= single.baseline.irmaa.totalToday);
});

test("a high pre-tax saver can still show IRMAA after brackets are inflated", function () {
  var result = calc.project(
    base({
      currentAge: 60,
      retirementAge: 67,
      planToAge: 95,
      currentSavings: undefined,
      pretaxSavings: 1400000,
      rothSavings: 60000,
      taxableSavings: 80000,
      cashValueSavings: 25000,
      annualContribution: 22000,
      preReturn: 0.06,
      postReturn: 0.045,
      desiredMonthlyIncome: 10500,
      ssMonthly: 2900,
      inflation: 0.03,
      payoutRate: 0.066,
      filingStatus: "single",
    })
  );
  assert.equal(result.ok, true);
  assert.ok(result.baseline.irmaa.totalToday > 1000);
  assert.ok(result.baseline.irmaa.peakTier >= 1);
  var rmdYear = result.baseline.yearly.find(function (row) { return row.age === 75; });
  assert.ok(rmdYear.rmd > 0);
});

test("Roth conversions before the Medicare lookback reduce later pre-tax balances and include conversion tax", function () {
  var shared = {
    currentAge: 58,
    retirementAge: 67,
    planToAge: 90,
    currentSavings: undefined,
    pretaxSavings: 1400000,
    rothSavings: 0,
    taxableSavings: 100000,
    cashValueSavings: 0,
    annualContribution: 0,
    preReturn: 0.05,
    postReturn: 0.04,
    desiredMonthlyIncome: 9000,
    ssMonthly: 2800,
    inflation: 0.03,
    payoutRate: 0.066,
  };
  var result = calc.project(base(shared));
  assert.equal(result.strategies.roth.conversionWindowOpen, true);
  assert.ok(result.strategies.roth.conversionTotal > 0);
  assert.ok(result.strategies.roth.conversionTaxTotal > 0);
  assert.ok(result.strategies.roth.conversionTaxTotal < result.strategies.roth.conversionTotal);
  var baseRmd = result.baseline.yearly.find(function (row) { return row.age === 75; }).rmd;
  var rothRmd = result.strategies.roth.yearly.find(function (row) { return row.age === 75; }).rmd;
  assert.ok(rothRmd < baseRmd);
});

test("Roth conversion illustration stops once the Medicare lookback window has passed", function () {
  var result = calc.project(
    base({
      currentAge: 64,
      retirementAge: 67,
      planToAge: 80,
      currentSavings: 800000,
      desiredMonthlyIncome: 7000,
      ssMonthly: 2500,
      inflation: 0.02,
    })
  );
  assert.equal(result.strategies.roth.conversionWindowOpen, false);
  assert.equal(result.strategies.roth.conversionTotal, 0);
});

test("whole life funding adds cash value and policy loans are used before extra pre-tax withdrawals", function () {
  var result = calc.project(
    base({
      currentAge: 60,
      retirementAge: 67,
      planToAge: 85,
      currentSavings: undefined,
      pretaxSavings: 900000,
      rothSavings: 0,
      taxableSavings: 70000,
      cashValueSavings: 0,
      annualContribution: 0,
      preReturn: 0.04,
      postReturn: 0.03,
      desiredMonthlyIncome: 7000,
      ssMonthly: 2400,
      inflation: 0.02,
      payoutRate: 0.066,
    })
  );
  assert.ok(result.strategies.wholeLife.wholeLifeFunded > 0);
  assert.ok(result.strategies.wholeLife.wholeLifeTaxTotal > 0);
  var loanYear = result.strategies.wholeLife.yearly.find(function (row) { return row.cashValueLoan > 0; });
  assert.ok(loanYear);
  assert.ok(result.strategies.wholeLife.yearly[0].magi < result.baseline.yearly[0].magi || result.strategies.wholeLife.irmaa.totalToday !== result.baseline.irmaa.totalToday);
});

test("a non-qualified annuity illustration taxes only the earnings portion of payments", function () {
  var result = calc.project(
    base({
      currentAge: 67,
      retirementAge: 67,
      planToAge: 87,
      currentSavings: undefined,
      pretaxSavings: 200000,
      rothSavings: 0,
      taxableSavings: 150000,
      cashValueSavings: 0,
      desiredMonthlyIncome: 4000,
      ssMonthly: 1800,
      inflation: 0,
      postReturn: 0,
      payoutRate: 0.06,
    })
  );
  assert.ok(result.strategies.nonqualified.nonqualifiedPremium > 0);
  assert.ok(result.strategies.nonqualified.nonqualifiedExclusionRatio > 0);
  assert.ok(result.strategies.nonqualified.nonqualifiedExclusionRatio < 1);
  assert.ok(result.strategies.nonqualified.yearly[0].nonqualified > 0);
  assert.ok(result.strategies.nonqualified.yearly[0].magi < result.baseline.yearly[0].magi);
});

test("chart compares invested savings with and without the annuity allocation", function () {
  var result = calc.project(
    base({
      currentAge: 60,
      retirementAge: 62,
      planToAge: 64,
      currentSavings: 10000,
      annualContribution: 0,
      preReturn: 0,
      annuityAllocation: 0.5,
      payoutRate: 0.06,
      desiredMonthlyIncome: 0,
    })
  );
  var atRetirement = result.chart.find(function (p) { return p.age === 62 && p.phase === "retirement-start"; });
  assert.ok(atRetirement);
  assert.equal(calc.roundMoney(atRetirement.withoutAnnuity), 10000);
  assert.equal(calc.roundMoney(atRetirement.withAnnuity), 5000);
});

test("2027 married-filing-separately IRMAA uses the steep lived-with-spouse schedule", function () {
  var rules = calc.project(base()).input.rules;
  assert.equal(calc.irmaaSchedule("marriedSeparate", true), "marriedSeparate");
  assert.equal(calc.irmaaForMagi(112000, "marriedSeparate", rules, 1, true).tier, 0);

  var steep = calc.irmaaForMagi(112000.01, "marriedSeparate", rules, 1, true);
  assert.equal(steep.tier, 1);
  assert.equal(calc.roundMoney(steep.monthlyPartB), 460.6);
  assert.equal(calc.roundMoney(steep.monthlyPartD), 88.3);
  assert.equal(calc.roundMoney(steep.yearlyTotal), calc.roundMoney((460.6 + 88.3) * 12));

  var stillSteep = calc.irmaaForMagi(387999.99, "marriedSeparate", rules, 1, true);
  assert.equal(stillSteep.tier, 1);

  var top = calc.irmaaForMagi(388000, "marriedSeparate", rules, 1, true);
  assert.equal(top.tier, 2);
  assert.equal(calc.roundMoney(top.monthlyTotal), calc.roundMoney(502.4 + 96.4));
});

test("married filing separately uses individual IRMAA brackets when the spouses did not live together", function () {
  var rules = calc.project(base()).input.rules;
  assert.equal(calc.irmaaSchedule("marriedSeparate", false), "single");

  var separateApart = calc.irmaaForMagi(120000, "marriedSeparate", rules, 1, false);
  var single = calc.irmaaForMagi(120000, "single", rules, 1, false);
  assert.equal(separateApart.tier, single.tier);
  assert.equal(separateApart.monthlyTotal, single.monthlyTotal);
  assert.equal(calc.roundMoney(separateApart.monthlyPartB), 83.7);

  var separateTogether = calc.irmaaForMagi(120000, "marriedSeparate", rules, 1, true);
  assert.ok(separateTogether.monthlyTotal > separateApart.monthlyTotal);
});

test("MFS projections, RMD MAGI, and Roth conversions use the lived-with-spouse switch", function () {
  var shared = {
    currentAge: 60,
    retirementAge: 67,
    planToAge: 95,
    currentSavings: undefined,
    pretaxSavings: 1400000,
    rothSavings: 60000,
    taxableSavings: 80000,
    cashValueSavings: 25000,
    annualContribution: 22000,
    preReturn: 0.06,
    postReturn: 0.045,
    desiredMonthlyIncome: 10500,
    ssMonthly: 2900,
    inflation: 0.03,
    payoutRate: 0.066,
  };
  var single = calc.project(base(Object.assign({}, shared, { filingStatus: "single" })));
  var joint = calc.project(base(Object.assign({}, shared, { filingStatus: "marriedJoint" })));
  var together = calc.project(
    base(Object.assign({}, shared, { filingStatus: "marriedSeparate", livedWithSpouse: true }))
  );
  var apart = calc.project(
    base(Object.assign({}, shared, { filingStatus: "marriedSeparate", livedWithSpouse: false }))
  );

  assert.equal(together.input.filingStatus, "marriedSeparate");
  assert.equal(together.input.livedWithSpouse, true);
  assert.ok(together.baseline.irmaa.totalToday > single.baseline.irmaa.totalToday);
  assert.equal(calc.roundMoney(apart.baseline.irmaa.totalToday), calc.roundMoney(single.baseline.irmaa.totalToday));
  assert.ok(joint.baseline.irmaa.totalToday <= single.baseline.irmaa.totalToday);

  var rmdYear = together.baseline.yearly.find(function (row) { return row.age === 75; });
  assert.ok(rmdYear.rmd > 0);
  assert.ok(rmdYear.magi > 112000);
  var charged = together.baseline.irmaa.years.find(function (row) { return row.tier >= 1; });
  assert.ok(charged);
  assert.ok(charged.magi > 112000);
  assert.ok(charged.monthlyTotal >= 460.6 + 88.3 - 0.01);

  assert.ok(together.strategies.roth.conversionTotal > 0);
  assert.ok(together.strategies.roth.conversionTotal <= joint.strategies.roth.conversionTotal);
  assert.equal(
    calc.roundMoney(together.strategies.roth.conversionTotal),
    calc.roundMoney(single.strategies.roth.conversionTotal)
  );
  assert.ok(together.strategies.annuity.irmaa.totalToday >= 0);
  assert.ok(together.strategies.wholeLife.irmaa.totalToday >= 0);
  assert.ok(together.strategies.nonqualified.irmaa.totalToday >= 0);
});

test("the whole life slider changes cash value, upfront tax, IRMAA, and the shortfall", function () {
  var shared = {
    currentAge: 60,
    retirementAge: 67,
    planToAge: 95,
    currentSavings: undefined,
    pretaxSavings: 1400000,
    rothSavings: 60000,
    taxableSavings: 80000,
    cashValueSavings: 25000,
    annualContribution: 22000,
    preReturn: 0.06,
    postReturn: 0.045,
    desiredMonthlyIncome: 10500,
    ssMonthly: 2900,
    inflation: 0.03,
    payoutRate: 0.066,
  };
  var none = calc.project(base(Object.assign({}, shared, { wholeLifePretaxShare: 0 })));
  var modest = calc.project(base(Object.assign({}, shared, { wholeLifePretaxShare: 0.15 })));
  var larger = calc.project(base(Object.assign({}, shared, { wholeLifePretaxShare: 0.3 })));

  assert.equal(none.strategies.wholeLife.wholeLifeFunded, 0);
  assert.equal(calc.roundMoney(none.strategies.wholeLife.irmaa.totalToday), calc.roundMoney(none.baseline.irmaa.totalToday));
  assert.equal(
    calc.roundMoney(none.strategies.wholeLife.totalShortfallToday),
    calc.roundMoney(none.baseline.totalShortfallToday)
  );
  assert.ok(modest.strategies.wholeLife.wholeLifeFunded > 0);
  assert.ok(modest.strategies.wholeLife.wholeLifeTaxTotal > 0);
  assert.ok(larger.strategies.wholeLife.wholeLifeFunded > modest.strategies.wholeLife.wholeLifeFunded);
  assert.ok(larger.strategies.wholeLife.wholeLifeTaxTotal > modest.strategies.wholeLife.wholeLifeTaxTotal);
  assert.ok(modest.strategies.wholeLife.wholeLifeChargeTotal > 0);
  assert.ok(modest.strategies.wholeLife.wholeLifeFunded < modest.strategies.wholeLife.wholeLifePremiumTotal);
  assert.notEqual(
    calc.roundMoney(larger.strategies.wholeLife.totalShortfallToday),
    calc.roundMoney(modest.strategies.wholeLife.totalShortfallToday)
  );
  assert.notEqual(
    calc.roundMoney(modest.strategies.wholeLife.irmaa.totalToday),
    calc.roundMoney(modest.baseline.irmaa.totalToday)
  );
});

test("whole life charges are higher in early years and cash value grows at the crediting rate", function () {
  var shared = {
    currentAge: 60,
    retirementAge: 62,
    planToAge: 64,
    currentSavings: undefined,
    pretaxSavings: 10000,
    rothSavings: 0,
    taxableSavings: 0,
    cashValueSavings: 1000,
    annualContribution: 0,
    preReturn: 0.1,
    postReturn: 0,
    desiredMonthlyIncome: 0,
    ssMonthly: 0,
    inflation: 0,
    payoutRate: 0.06,
    wholeLifePretaxShare: 1,
    rules: {
      wholeLifeTaxRate: 0,
      wholeLifeCreditRate: 0.04,
      wholeLifePremiumReductionByYear: [0.3, 0.15, 0.1, 0.1, 0.1, 0.05],
    },
  };
  var result = calc.project(base(shared));
  // Two funding years, $5,000 premium each year, no tax.
  // Year 1 reduction 30% credits $3,500. Year 2 reduction 15% credits $4,250.
  assert.equal(calc.roundMoney(result.strategies.wholeLife.wholeLifePremiumTotal), 10000);
  assert.equal(calc.roundMoney(result.strategies.wholeLife.wholeLifeChargeTotal), 2250);
  assert.equal(calc.roundMoney(result.strategies.wholeLife.wholeLifeFunded), 7750);

  var baseline = calc.project(
    base(
      Object.assign({}, shared, {
        wholeLifePretaxShare: 0,
        retirementAge: 62,
      })
    )
  );
  // Existing cash value grows at 4%, not the 10% investment return.
  // Pretax 10,000 * 1.1^2 = 12,100. Cash 1,000 * 1.04^2 = 1,081.60. Total 13,181.60.
  assert.equal(calc.roundMoney(baseline.baseline.savingsAtRetirement), 13181.6);

  var marketCash = calc.project(
    base(
      Object.assign({}, shared, {
        wholeLifePretaxShare: 0,
        rules: Object.assign({}, shared.rules, { wholeLifeCreditRate: 0.1 }),
      })
    )
  );
  assert.equal(calc.roundMoney(marketCash.baseline.savingsAtRetirement), 13310);
});

test("PUA-heavy whole life cash value follows the published year-by-year premium schedule", function () {
  var rows = calc.illustratePuaCashValue(10000, 8, 0.0425, [0.3, 0.15, 0.1, 0.1, 0.1, 0.05]);
  var expected = [0.73, 0.82, 0.89, 0.93, 0.96];
  expected.forEach(function (ratio, index) {
    assert.ok(Math.abs(rows[index].ratio - ratio) < 0.015, "year " + (index + 1) + " ratio " + rows[index].ratio);
  });
  assert.ok(rows[5].ratio < 1.02);
  assert.ok(rows[6].ratio >= 1);
  assert.ok(rows[0].ratio < rows[1].ratio);
  assert.ok(rows[4].ratio < 1);
});

test("pre-tax withdrawals are grossed up so after-tax spending meets the need", function () {
  var result = calc.project(
    base({
      currentSavings: 100000,
      planToAge: 63,
      rules: { retirementIncomeTaxRate: 0.2, capitalGainsTaxRate: 0 },
    })
  );
  var row = result.baseline.yearly[0];
  // Need 12,000 after a 20% sample tax. Gross withdrawal 15,000. Tax paid 3,000.
  assert.equal(calc.roundMoney(row.needFromSavings), 12000);
  assert.equal(calc.roundMoney(row.withdrawal), 15000);
  assert.equal(calc.roundMoney(row.unmet), 0);
  assert.equal(calc.roundMoney(result.baseline.endingBalance), 70000);
});

test("estimated MAGI counts the gross pre-tax withdrawal once", function () {
  var result = calc.project(
    base({
      currentSavings: 100000,
      planToAge: 63,
      ssMonthly: 0,
      pensionMonthly: 0,
      rules: { retirementIncomeTaxRate: 0.2, capitalGainsTaxRate: 0.15 },
    })
  );
  var row = result.baseline.yearly[0];
  assert.equal(calc.roundMoney(row.withdrawal), 15000);
  assert.equal(calc.roundMoney(row.magi), 15000);
  assert.notEqual(calc.roundMoney(row.magi), 18000);
});

test("taxable withdrawals tax only the gain share, and Roth withdrawals are not taxed", function () {
  var taxable = calc.project(
    base({
      currentSavings: undefined,
      pretaxSavings: 0,
      rothSavings: 0,
      taxableSavings: 100000,
      cashValueSavings: 0,
      planToAge: 63,
      rules: {
        retirementIncomeTaxRate: 0.18,
        capitalGainsTaxRate: 0.2,
        taxableGainShare: 0.5,
      },
    })
  );
  // Effective tax is 0.5 * 0.2 = 10%. Need 12,000. Gross withdrawal 13,333.33.
  // MAGI counts only the gain share of the gross withdrawal.
  assert.equal(calc.roundMoney(taxable.baseline.yearly[0].withdrawal), 13333.33);
  assert.equal(calc.roundMoney(taxable.baseline.yearly[0].magi), 6666.67);
  assert.equal(calc.roundMoney(taxable.baseline.yearly[0].unmet), 0);

  var roth = calc.project(
    base({
      currentSavings: undefined,
      pretaxSavings: 0,
      rothSavings: 100000,
      taxableSavings: 0,
      cashValueSavings: 0,
      planToAge: 63,
      rules: { retirementIncomeTaxRate: 0.2, capitalGainsTaxRate: 0.15 },
    })
  );
  assert.equal(calc.roundMoney(roth.baseline.yearly[0].withdrawal), 12000);
  assert.equal(calc.roundMoney(roth.baseline.yearly[0].magi), 0);
});

test("an RMD is taxed, the after-tax excess is saved, and MAGI uses the gross distribution", function () {
  var result = calc.project(
    base({
      currentAge: 75,
      retirementAge: 75,
      planToAge: 76,
      currentSavings: 246000,
      desiredMonthlyIncome: 0,
      ssMonthly: 0,
      postReturn: 0,
      rules: { retirementIncomeTaxRate: 0.2 },
    })
  );
  var row = result.baseline.yearly[0];
  assert.equal(calc.roundMoney(row.rmd), 10000);
  assert.equal(calc.roundMoney(row.magi), 10000);
  assert.equal(calc.roundMoney(row.withdrawal), 0);
  // After-tax excess 8,000 is moved to taxable savings. Pre-tax remainder 236,000.
  assert.equal(calc.roundMoney(row.endBalance), 244000);
});

test("taxable annuity payments reduce spendable income and stay in MAGI once", function () {
  var result = calc.project(
    base({
      currentSavings: 100000,
      planToAge: 63,
      annuityAllocation: 0.5,
      payoutRate: 0.066,
      rules: { retirementIncomeTaxRate: 0.2, capitalGainsTaxRate: 0 },
    })
  );
  var row = result.scenario.yearly[0];
  // Premium 50,000. Payout 3,300, all from pre-tax savings. Tax 660. Spendable 2,640.
  assert.equal(calc.roundMoney(result.scenario.annuityAnnualIncome), 3300);
  assert.equal(calc.roundMoney(row.needFromSavings), 9360);
  assert.equal(calc.roundMoney(row.magi - row.withdrawal), 3300);
});

test("a non-qualified annuity taxes only the earnings portion for spending", function () {
  var result = calc.project(
    base({
      currentSavings: undefined,
      pretaxSavings: 0,
      rothSavings: 0,
      taxableSavings: 100000,
      cashValueSavings: 0,
      currentAge: 67,
      retirementAge: 67,
      planToAge: 86,
      desiredMonthlyIncome: 1000,
      ssMonthly: 0,
      inflation: 0,
      postReturn: 0,
      payoutRate: 0.06,
      rules: { retirementIncomeTaxRate: 0.2, capitalGainsTaxRate: 0 },
    })
  );
  var plan = result.strategies.nonqualified;
  var paymentYears = 86 - 67 + 1;
  var ratio = calc.exclusionRatio(100000, 6000, paymentYears);
  var taxable = 6000 * (1 - ratio);
  var spendable = 6000 - taxable * 0.2;
  assert.equal(calc.roundMoney(plan.nonqualifiedAnnualIncome), 6000);
  assert.equal(calc.roundMoney(plan.yearly[0].needFromSavings), calc.roundMoney(Math.max(0, 12000 - spendable)));
  assert.equal(calc.roundMoney(plan.yearly[0].magi), calc.roundMoney(taxable));
});

test("baseline and strategy paths use the same retirement withdrawal tax", function () {
  var shared = {
    currentAge: 60,
    retirementAge: 67,
    planToAge: 80,
    currentSavings: undefined,
    pretaxSavings: 800000,
    rothSavings: 20000,
    taxableSavings: 40000,
    cashValueSavings: 0,
    annualContribution: 0,
    preReturn: 0.04,
    postReturn: 0.03,
    desiredMonthlyIncome: 7000,
    ssMonthly: 2200,
    inflation: 0.02,
    payoutRate: 0.066,
  };
  var taxed = calc.project(base(Object.assign({}, shared, { rules: { retirementIncomeTaxRate: 0.18 } })));
  var untaxed = calc.project(base(Object.assign({}, shared, { rules: { retirementIncomeTaxRate: 0, capitalGainsTaxRate: 0 } })));
  assert.ok(taxed.baseline.yearly[0].withdrawal > untaxed.baseline.yearly[0].withdrawal);
  assert.ok(taxed.strategies.roth.yearly[0].withdrawal > untaxed.strategies.roth.yearly[0].withdrawal);
  assert.ok(taxed.strategies.wholeLife.yearly[0].withdrawal >= untaxed.strategies.wholeLife.yearly[0].withdrawal);
  assert.ok(taxed.baseline.totalShortfallToday > untaxed.baseline.totalShortfallToday);
});

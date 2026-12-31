/**
 * Retirement income gap illustration.
 * Pure functions: no DOM, no storage, no network.
 *
 * Method (annual steps, educational illustration only):
 * 1. Accumulation runs from current age up to retirement age.
 *    Each year, savings grow at the pre-retirement return, then the annual
 *    contribution is added. If current age is already retirement age, savings
 *    stay at the amount entered.
 * 2. Desired income, Social Security, and pension/other guaranteed income are
 *    entered in today's dollars. Each is inflated from today to the year being
 *    projected. Social Security and pension are assumed to rise with the
 *    inflation rate entered (a simplified COLA).
 * 3. In retirement, income not covered by Social Security, pension, and any
 *    illustrated annuity is withdrawn from savings at the start of the year.
 *    Remaining savings then grow at the post-retirement return.
 * 4. Plan-to age is inclusive: income is illustrated through the year the
 *    person is that age.
 * 5. An annuity illustration moves a chosen share of savings at retirement into
 *    a level lifetime payout. The payout does not rise with inflation. The
 *    payout rate is an editable illustration, not a quote.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RetirementCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LIMITS = {
    currentAge: { min: 18, max: 90 },
    retirementAge: { min: 40, max: 85 },
    planToAge: { min: 50, max: 110 },
    money: { min: 0, max: 50000000 },
    returnPct: { min: -20, max: 20 },
    inflationPct: { min: 0, max: 15 },
    allocationPct: { min: 0, max: 100 },
    payoutPct: { min: 0, max: 20 },
  };

  function toNumber(value) {
    if (typeof value === "number") return value;
    if (typeof value === "string" && value.trim() !== "") return Number(value);
    return NaN;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function roundMoney(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function payoutRateForAge(age, table) {
    var rates = table || {};
    var ages = Object.keys(rates)
      .map(Number)
      .filter(function (a) {
        return Number.isFinite(a) && Number.isFinite(rates[a]);
      })
      .sort(function (a, b) {
        return a - b;
      });
    if (!ages.length) return 0.06;
    if (age <= ages[0]) return rates[ages[0]];
    if (age >= ages[ages.length - 1]) return rates[ages[ages.length - 1]];
    for (var i = 0; i < ages.length - 1; i++) {
      var lo = ages[i];
      var hi = ages[i + 1];
      if (age >= lo && age <= hi) {
        var t = (age - lo) / (hi - lo);
        return rates[lo] + t * (rates[hi] - rates[lo]);
      }
    }
    return rates[ages[ages.length - 1]];
  }

  function readInputs(raw) {
    var src = raw || {};
    return {
      currentAge: toNumber(src.currentAge),
      retirementAge: toNumber(src.retirementAge),
      planToAge: toNumber(src.planToAge),
      currentSavings: toNumber(src.currentSavings),
      annualContribution: toNumber(src.annualContribution),
      preReturn: toNumber(src.preReturn),
      postReturn: toNumber(src.postReturn),
      desiredMonthlyIncome: toNumber(src.desiredMonthlyIncome),
      ssMonthly: toNumber(src.ssMonthly),
      pensionMonthly: toNumber(src.pensionMonthly),
      inflation: toNumber(src.inflation),
      annuityAllocation: toNumber(src.annuityAllocation),
      payoutRate: toNumber(src.payoutRate),
    };
  }

  function validate(raw) {
    var input = readInputs(raw);
    var errors = [];

    function requireRange(key, label, min, max, integer) {
      var value = input[key];
      if (!Number.isFinite(value)) {
        errors.push(label + " needs a number.");
        return;
      }
      if (integer && Math.round(value) !== value) {
        errors.push(label + " needs a whole number.");
      }
      if (value < min || value > max) {
        errors.push(label + " should be between " + min + " and " + max + ".");
      }
    }

    requireRange("currentAge", "Current age", LIMITS.currentAge.min, LIMITS.currentAge.max, true);
    requireRange("retirementAge", "Retirement age", LIMITS.retirementAge.min, LIMITS.retirementAge.max, true);
    requireRange("planToAge", "Plan-to age", LIMITS.planToAge.min, LIMITS.planToAge.max, true);
    requireRange("currentSavings", "Current retirement savings", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("annualContribution", "Annual contributions", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("desiredMonthlyIncome", "Desired monthly retirement income", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("ssMonthly", "Expected monthly Social Security", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("pensionMonthly", "Monthly pension or other guaranteed income", LIMITS.money.min, LIMITS.money.max, false);

    if (Number.isFinite(input.preReturn) && (input.preReturn < LIMITS.returnPct.min / 100 || input.preReturn > LIMITS.returnPct.max / 100)) {
      errors.push("Pre-retirement return should be between " + LIMITS.returnPct.min + "% and " + LIMITS.returnPct.max + "%.");
    } else if (!Number.isFinite(input.preReturn)) {
      errors.push("Pre-retirement return needs a number.");
    }

    if (Number.isFinite(input.postReturn) && (input.postReturn < LIMITS.returnPct.min / 100 || input.postReturn > LIMITS.returnPct.max / 100)) {
      errors.push("Post-retirement return should be between " + LIMITS.returnPct.min + "% and " + LIMITS.returnPct.max + "%.");
    } else if (!Number.isFinite(input.postReturn)) {
      errors.push("Post-retirement return needs a number.");
    }

    if (Number.isFinite(input.inflation) && (input.inflation < LIMITS.inflationPct.min / 100 || input.inflation > LIMITS.inflationPct.max / 100)) {
      errors.push("Inflation should be between " + LIMITS.inflationPct.min + "% and " + LIMITS.inflationPct.max + "%.");
    } else if (!Number.isFinite(input.inflation)) {
      errors.push("Inflation needs a number.");
    }

    if (Number.isFinite(input.annuityAllocation) && (input.annuityAllocation < 0 || input.annuityAllocation > 1)) {
      errors.push("The annuity portion should be between 0% and 100%.");
    } else if (!Number.isFinite(input.annuityAllocation)) {
      errors.push("The annuity portion needs a number.");
    }

    if (Number.isFinite(input.payoutRate) && (input.payoutRate < 0 || input.payoutRate > LIMITS.payoutPct.max / 100)) {
      errors.push("The illustrative payout rate should be between 0% and " + LIMITS.payoutPct.max + "%.");
    } else if (!Number.isFinite(input.payoutRate)) {
      errors.push("The illustrative payout rate needs a number.");
    }

    if (Number.isFinite(input.currentAge) && Number.isFinite(input.retirementAge) && input.retirementAge < input.currentAge) {
      errors.push("Retirement age should be the same as or later than current age.");
    }
    if (Number.isFinite(input.retirementAge) && Number.isFinite(input.planToAge) && input.planToAge <= input.retirementAge) {
      errors.push("Plan-to age should be later than retirement age.");
    }
    if (Number.isFinite(input.currentAge) && Number.isFinite(input.planToAge) && input.planToAge <= input.currentAge) {
      errors.push("Plan-to age should be later than current age.");
    }

    return { ok: errors.length === 0, errors: errors, input: input };
  }

  function inflate(amountToday, inflation, yearsFromNow) {
    return amountToday * Math.pow(1 + inflation, yearsFromNow);
  }

  function toToday(amountNominal, inflation, yearsFromNow) {
    var factor = Math.pow(1 + inflation, yearsFromNow);
    if (factor === 0) return amountNominal;
    return amountNominal / factor;
  }

  function accumulate(input) {
    var balance = input.currentSavings;
    var points = [{ age: input.currentAge, balance: balance, phase: "today" }];
    var age;
    for (age = input.currentAge; age < input.retirementAge; age++) {
      balance = balance * (1 + input.preReturn) + input.annualContribution;
      points.push({ age: age + 1, balance: balance, phase: "accumulation" });
    }
    return { savingsAtRetirement: balance, points: points };
  }

  function incomeAtAge(input, age, annuityAnnual) {
    var yearsFromNow = age - input.currentAge;
    var desired = inflate(input.desiredMonthlyIncome * 12, input.inflation, yearsFromNow);
    var socialSecurity = inflate(input.ssMonthly * 12, input.inflation, yearsFromNow);
    var pension = inflate(input.pensionMonthly * 12, input.inflation, yearsFromNow);
    var annuity = annuityAnnual;
    var guaranteed = socialSecurity + pension + annuity;
    var needFromSavings = Math.max(0, desired - guaranteed);
    return {
      yearsFromNow: yearsFromNow,
      desired: desired,
      socialSecurity: socialSecurity,
      pension: pension,
      annuity: annuity,
      guaranteed: guaranteed,
      needFromSavings: needFromSavings,
    };
  }

  function runRetirement(input, savingsAtRetirement, annuityAllocation) {
    var allocation = clamp(annuityAllocation, 0, 1);
    var premium = savingsAtRetirement * allocation;
    var balance = savingsAtRetirement - premium;
    var annuityAnnual = premium * input.payoutRate;
    var yearly = [];
    var totalShortfallToday = 0;
    var depletionAge = null;
    var firstShortfallAge = null;
    var age;

    for (age = input.retirementAge; age <= input.planToAge; age++) {
      var income = incomeAtAge(input, age, annuityAnnual);
      var startBalance = balance;
      var withdrawal = Math.min(income.needFromSavings, Math.max(0, balance));
      var unmet = Math.max(0, income.needFromSavings - withdrawal);
      balance = Math.max(0, balance - withdrawal);
      var endBalanceBeforeGrowth = balance;
      if (balance > 0) {
        balance = balance * (1 + input.postReturn);
      }

      var unmetToday = toToday(unmet, input.inflation, income.yearsFromNow);
      totalShortfallToday += unmetToday;
      if (unmet > 0.005 && firstShortfallAge === null) firstShortfallAge = age;
      if (endBalanceBeforeGrowth <= 0.005 && income.needFromSavings > 0.005 && depletionAge === null) {
        depletionAge = age;
      }

      yearly.push({
        age: age,
        startBalance: startBalance,
        desired: income.desired,
        socialSecurity: income.socialSecurity,
        pension: income.pension,
        annuity: income.annuity,
        guaranteed: income.guaranteed,
        needFromSavings: income.needFromSavings,
        withdrawal: withdrawal,
        unmet: unmet,
        unmetToday: unmetToday,
        endBalance: balance,
        startBalanceToday: toToday(startBalance, input.inflation, income.yearsFromNow),
        endBalanceToday: toToday(balance, input.inflation, income.yearsFromNow + 1),
      });
    }

    var retirementYears = input.retirementAge - input.currentAge;
    var desiredAtRetirement = inflate(input.desiredMonthlyIncome * 12, input.inflation, retirementYears);
    var guaranteedAtRetirement =
      inflate((input.ssMonthly + input.pensionMonthly) * 12, input.inflation, retirementYears) + annuityAnnual;
    var guaranteedShare = desiredAtRetirement > 0 ? clamp(guaranteedAtRetirement / desiredAtRetirement, 0, 1) : guaranteedAtRetirement > 0 ? 1 : 0;
    var atRiskShare = desiredAtRetirement > 0 ? clamp(1 - guaranteedShare, 0, 1) : 0;

    var lasts = depletionAge === null && totalShortfallToday <= 0.005;
    var monthlyGapToday = 0;
    if (!lasts) {
      var gapAge = depletionAge !== null ? depletionAge : firstShortfallAge;
      var gapIncome = incomeAtAge(input, gapAge, annuityAnnual);
      var monthlyGapNominal = Math.max(
        0,
        gapIncome.desired / 12 - gapIncome.socialSecurity / 12 - gapIncome.pension / 12 - gapIncome.annuity / 12
      );
      monthlyGapToday = toToday(monthlyGapNominal, input.inflation, gapIncome.yearsFromNow);
    }

    var endingBalance = yearly.length ? yearly[yearly.length - 1].endBalance : balance;

    return {
      annuityAllocation: allocation,
      annuityPremium: premium,
      annuityAnnualIncome: annuityAnnual,
      annuityMonthlyIncome: annuityAnnual / 12,
      annuityMonthlyToday: toToday(annuityAnnual / 12, input.inflation, retirementYears),
      investedAtRetirement: savingsAtRetirement - premium,
      lasts: lasts,
      depletionAge: lasts ? null : depletionAge,
      firstShortfallAge: firstShortfallAge,
      monthlyGapToday: monthlyGapToday,
      totalShortfallToday: totalShortfallToday,
      guaranteedShare: guaranteedShare,
      atRiskShare: atRiskShare,
      desiredAnnualAtRetirement: desiredAtRetirement,
      guaranteedAnnualAtRetirement: guaranteedAtRetirement,
      endingBalance: endingBalance,
      endingBalanceToday: toToday(endingBalance, input.inflation, input.planToAge - input.currentAge + 1),
      yearly: yearly,
    };
  }

  function buildChart(input, accumulation, baseline, withAnnuity) {
    var points = [];
    var i;
    for (i = 0; i < accumulation.points.length; i++) {
      var acc = accumulation.points[i];
      var yearsFromNow = acc.age - input.currentAge;
      var todayValue = toToday(acc.balance, input.inflation, yearsFromNow);
      points.push({
        age: acc.age,
        withoutAnnuity: todayValue,
        withAnnuity: todayValue,
        phase: acc.phase,
      });
    }

    var retirementIndex = points.length - 1;
    if (retirementIndex >= 0) {
      points[retirementIndex] = {
        age: input.retirementAge,
        withoutAnnuity: toToday(baseline.yearly[0].startBalance, input.inflation, input.retirementAge - input.currentAge),
        withAnnuity: toToday(withAnnuity.yearly[0].startBalance, input.inflation, input.retirementAge - input.currentAge),
        phase: "retirement-start",
      };
    }

    for (i = 0; i < baseline.yearly.length; i++) {
      var age = baseline.yearly[i].age;
      if (age === input.retirementAge) continue;
      var years = age - input.currentAge;
      points.push({
        age: age,
        withoutAnnuity: toToday(baseline.yearly[i].startBalance, input.inflation, years),
        withAnnuity: toToday(withAnnuity.yearly[i].startBalance, input.inflation, years),
        phase: "retirement",
      });
    }

    points.push({
      age: input.planToAge,
      withoutAnnuity: baseline.endingBalanceToday,
      withAnnuity: withAnnuity.endingBalanceToday,
      phase: "plan-end",
    });

    return points;
  }

  function project(raw) {
    var checked = validate(raw);
    if (!checked.ok) {
      return { ok: false, errors: checked.errors };
    }
    var input = checked.input;
    var accumulation = accumulate(input);
    var baseline = runRetirement(input, accumulation.savingsAtRetirement, 0);
    var withAnnuity = runRetirement(input, accumulation.savingsAtRetirement, input.annuityAllocation);
    var chart = buildChart(input, accumulation, baseline, withAnnuity);

    return {
      ok: true,
      errors: [],
      input: input,
      yearsToRetirement: input.retirementAge - input.currentAge,
      savingsAtRetirement: accumulation.savingsAtRetirement,
      savingsAtRetirementToday: toToday(
        accumulation.savingsAtRetirement,
        input.inflation,
        input.retirementAge - input.currentAge
      ),
      baseline: baseline,
      scenario: withAnnuity,
      chart: chart,
    };
  }

  return {
    LIMITS: LIMITS,
    payoutRateForAge: payoutRateForAge,
    validate: validate,
    project: project,
    roundMoney: roundMoney,
    toToday: toToday,
    inflate: inflate,
  };
});

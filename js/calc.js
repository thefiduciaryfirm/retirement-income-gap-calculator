/**
 * Retirement income gap illustration.
 * Pure functions: no DOM, no storage, no network.
 *
 * Method (annual steps, educational illustration only):
 * 1. Each account grows until retirement. Contributions are added to pre-tax savings.
 * 2. Desired income, Social Security, and pension are inflated from today.
 * 3. In retirement, required minimum distributions come out of pre-tax savings
 *    first. The distribution is taxed at a sample ordinary rate. The after-tax
 *    amount can cover spending, and any after-tax excess is treated as moved to
 *    taxable savings. The gross distribution is counted once in estimated MAGI.
 * 4. Remaining spending need is withdrawn in a disclosed order and grossed up
 *    when that withdrawal is taxed, so the after-tax amount can meet the need.
 *    Pre-tax withdrawals use the sample ordinary rate. Taxable-account
 *    withdrawals tax only a sample gain share, at a sample capital-gains rate.
 *    Roth withdrawals and cash-value amounts illustrated as policy loans are not
 *    taxed. Cash-value loans are not added to MAGI. Cash value grows at a
 *    separate crediting rate. Illustrated whole life funding uses a year-by-year
 *    premium reduction schedule, so not every premium dollar becomes cash value.
 *    These sample rates are a simplification, not a tax calculation, and they
 *    do not include state tax. Social Security and pension are left untaxed in
 *    the spending step.
 * 5. IRMAA uses estimated MAGI from two years earlier and the published brackets
 *    supplied in the rules. MAGI uses the gross withdrawal, not the withdrawal
 *    plus the tax. Future brackets are grown with the inflation entered.
 * 6. An annuity illustration moves a chosen share of investable savings into a
 *    level lifetime payout. The payout rate is an illustration, not a quote.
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

  var DEFAULT_UNIFORM_LIFETIME = {
    72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0,
    79: 21.1, 80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0,
    86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8,
    93: 10.1, 94: 9.5, 95: 8.9, 96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8,
    100: 6.4, 101: 6.0, 102: 5.6, 103: 5.2, 104: 4.9, 105: 4.6, 106: 4.3,
    107: 4.1, 108: 3.9, 109: 3.7, 110: 3.5, 111: 3.4, 112: 3.3, 113: 3.1,
    114: 3.0, 115: 2.9, 116: 2.8, 117: 2.7, 118: 2.5, 119: 2.3, 120: 2.0,
  };

  var DEFAULT_IRMAA = {
    year: 2027,
    single: [
      { magiOver: 112000, magiAtOrBelow: 141000, partB: 83.7, partD: 15.4 },
      { magiOver: 141000, magiAtOrBelow: 177000, partB: 209.4, partD: 39.7 },
      { magiOver: 177000, magiAtOrBelow: 212000, partB: 335.0, partD: 64.0 },
      { magiOver: 212000, magiBelow: 500000, partB: 460.6, partD: 88.3 },
      { magiAtOrAbove: 500000, partB: 502.4, partD: 96.4 },
    ],
    marriedJoint: [
      { magiOver: 224000, magiAtOrBelow: 282000, partB: 83.7, partD: 15.4 },
      { magiOver: 282000, magiAtOrBelow: 354000, partB: 209.4, partD: 39.7 },
      { magiOver: 354000, magiAtOrBelow: 424000, partB: 335.0, partD: 64.0 },
      { magiOver: 424000, magiBelow: 750000, partB: 460.6, partD: 88.3 },
      { magiAtOrAbove: 750000, partB: 502.4, partD: 96.4 },
    ],
    marriedSeparate: [
      { magiOver: 112000, magiBelow: 388000, partB: 460.6, partD: 88.3 },
      { magiAtOrAbove: 388000, partB: 502.4, partD: 96.4 },
    ],
  };

  function toNumber(value) {
    if (typeof value === "number") return value;
    if (typeof value === "string" && value.trim() !== "") return Number(value);
    return NaN;
  }

  function moneyOrZero(value) {
    if (value === "" || value === null || value === undefined) return 0;
    var n = toNumber(value);
    return Number.isFinite(n) ? n : NaN;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function sampleTaxRate(value, fallback) {
    var n = toNumber(value);
    if (!Number.isFinite(n)) return fallback;
    return clamp(n, 0, 0.99);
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

  var DEFAULT_PREMIUM_REDUCTION = [0.3, 0.15, 0.1, 0.1, 0.1, 0.05];

  function premiumReductionSchedule(raw) {
    var source = Array.isArray(raw) && raw.length ? raw : DEFAULT_PREMIUM_REDUCTION;
    return source.map(function (value) {
      var n = toNumber(value);
      return Number.isFinite(n) ? clamp(n, 0, 1) : 0;
    });
  }

  function rulesFrom(raw) {
    var src = (raw && raw.rules) || {};
    return {
      illustrationYear: Number.isFinite(toNumber(src.illustrationYear)) ? toNumber(src.illustrationYear) : 2026,
      medicareAge: Number.isFinite(toNumber(src.medicareAge)) ? toNumber(src.medicareAge) : 65,
      irmaaLookbackYears: Number.isFinite(toNumber(src.irmaaLookbackYears)) ? toNumber(src.irmaaLookbackYears) : 2,
      ssTaxableShare: Number.isFinite(toNumber(src.ssTaxableShare)) ? toNumber(src.ssTaxableShare) : 0.85,
      taxableGainShare: Number.isFinite(toNumber(src.taxableGainShare)) ? toNumber(src.taxableGainShare) : 0.4,
      retirementIncomeTaxRate: sampleTaxRate(src.retirementIncomeTaxRate, 0.18),
      capitalGainsTaxRate: sampleTaxRate(src.capitalGainsTaxRate, 0.15),
      conversionTaxRate: Number.isFinite(toNumber(src.conversionTaxRate)) ? toNumber(src.conversionTaxRate) : 0.24,
      wholeLifeTaxRate: Number.isFinite(toNumber(src.wholeLifeTaxRate)) ? toNumber(src.wholeLifeTaxRate) : 0.24,
      wholeLifePretaxShare: Number.isFinite(toNumber(src.wholeLifePretaxShare)) ? toNumber(src.wholeLifePretaxShare) : 0.15,
      wholeLifeCreditRate: Number.isFinite(toNumber(src.wholeLifeCreditRate)) ? toNumber(src.wholeLifeCreditRate) : 0.0425,
      wholeLifePremiumReductionByYear: premiumReductionSchedule(src.wholeLifePremiumReductionByYear),
      sampleAnnuityAllocation: Number.isFinite(toNumber(src.sampleAnnuityAllocation)) ? toNumber(src.sampleAnnuityAllocation) : 0.4,
      irmaa: src.irmaa || DEFAULT_IRMAA,
      uniformLifetime: src.uniformLifetime || DEFAULT_UNIFORM_LIFETIME,
    };
  }

  function hasAccountFields(src) {
    return (
      src.pretaxSavings !== undefined ||
      src.rothSavings !== undefined ||
      src.taxableSavings !== undefined ||
      src.cashValueSavings !== undefined
    );
  }

  function readInputs(raw) {
    var src = raw || {};
    var accounts = hasAccountFields(src);
    var pretax = accounts ? moneyOrZero(src.pretaxSavings) : moneyOrZero(src.currentSavings);
    var roth = accounts ? moneyOrZero(src.rothSavings) : 0;
    var taxable = accounts ? moneyOrZero(src.taxableSavings) : 0;
    var cashValue = accounts ? moneyOrZero(src.cashValueSavings) : 0;
    var filing =
      src.filingStatus === "marriedJoint" || src.filingStatus === "marriedSeparate" ? src.filingStatus : "single";
    var livedWithSpouse = src.livedWithSpouse !== false && src.livedWithSpouse !== "no";
    return {
      currentAge: toNumber(src.currentAge),
      retirementAge: toNumber(src.retirementAge),
      planToAge: toNumber(src.planToAge),
      pretaxSavings: pretax,
      rothSavings: roth,
      taxableSavings: taxable,
      cashValueSavings: cashValue,
      currentSavings: pretax + roth + taxable + cashValue,
      annualContribution: moneyOrZero(src.annualContribution),
      preReturn: toNumber(src.preReturn),
      postReturn: toNumber(src.postReturn),
      desiredMonthlyIncome: toNumber(src.desiredMonthlyIncome),
      ssMonthly: toNumber(src.ssMonthly),
      pensionMonthly: moneyOrZero(src.pensionMonthly),
      inflation: toNumber(src.inflation),
      annuityAllocation: toNumber(src.annuityAllocation),
      payoutRate: toNumber(src.payoutRate),
      filingStatus: filing,
      livedWithSpouse: livedWithSpouse,
      wholeLifePretaxShare: (function () {
        var rules = rulesFrom(src);
        var share = toNumber(src.wholeLifePretaxShare);
        if (!Number.isFinite(share)) share = rules.wholeLifePretaxShare;
        return clamp(share, 0, 1);
      })(),
      rules: rulesFrom(src),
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
    requireRange("pretaxSavings", "Pre-tax savings", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("rothSavings", "Roth savings", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("taxableSavings", "Taxable savings", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("cashValueSavings", "Cash value", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("annualContribution", "Annual contributions", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("desiredMonthlyIncome", "Desired monthly retirement income", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("ssMonthly", "Expected monthly Social Security", LIMITS.money.min, LIMITS.money.max, false);
    requireRange("pensionMonthly", "Monthly pension or other fixed income", LIMITS.money.min, LIMITS.money.max, false);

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

  function birthYear(input) {
    return input.rules.illustrationYear - input.currentAge;
  }

  function rmdStartAge(yearOfBirth) {
    if (yearOfBirth >= 1960) return 75;
    if (yearOfBirth >= 1951) return 73;
    if (yearOfBirth >= 1949) return 72;
    return 72;
  }

  function uniformFactor(age, table) {
    var factors = table || DEFAULT_UNIFORM_LIFETIME;
    if (age >= 120) return factors[120] || 2.0;
    if (factors[age]) return factors[age];
    if (age < 72) return factors[72] || 27.4;
    return 2.0;
  }

  function emptyBuckets(input) {
    return {
      pretax: input.pretaxSavings,
      roth: input.rothSavings,
      taxable: input.taxableSavings,
      cashValue: input.cashValueSavings,
    };
  }

  function bucketTotal(buckets) {
    return buckets.pretax + buckets.roth + buckets.taxable + buckets.cashValue;
  }

  function growBuckets(buckets, rate, cashValueRate) {
    var cashRate = Number.isFinite(cashValueRate) ? cashValueRate : rate;
    buckets.pretax *= 1 + rate;
    buckets.roth *= 1 + rate;
    buckets.taxable *= 1 + rate;
    buckets.cashValue *= 1 + cashRate;
  }

  function wholeLifeChargeRate(input, policyYear) {
    var schedule = input.rules.wholeLifePremiumReductionByYear || DEFAULT_PREMIUM_REDUCTION;
    var index = Math.max(0, Math.round(policyYear) - 1);
    if (index >= schedule.length) index = schedule.length - 1;
    return schedule[index];
  }

  function illustratePuaCashValue(annualPremium, years, creditRate, schedule) {
    var reductions = premiumReductionSchedule(schedule);
    var rate = Number.isFinite(creditRate) ? creditRate : 0.0425;
    var premium = Math.max(0, annualPremium || 0);
    var cashValue = 0;
    var cumulativePremiums = 0;
    var rows = [];
    var year;
    for (year = 1; year <= years; year++) {
      var reduction = reductions[Math.min(year - 1, reductions.length - 1)];
      cashValue += premium * (1 - reduction);
      cashValue *= 1 + rate;
      cumulativePremiums += premium;
      rows.push({
        year: year,
        cashValue: cashValue,
        cumulativePremiums: cumulativePremiums,
        ratio: cumulativePremiums > 0 ? cashValue / cumulativePremiums : 0,
      });
    }
    return rows;
  }

  function takeFrom(buckets, key, amount) {
    var available = Math.max(0, buckets[key]);
    var taken = Math.min(available, Math.max(0, amount));
    buckets[key] = available - taken;
    return taken;
  }

  function accumulate(input) {
    var buckets = emptyBuckets(input);
    var points = [{ age: input.currentAge, balance: bucketTotal(buckets), phase: "today" }];
    var age;
    for (age = input.currentAge; age < input.retirementAge; age++) {
      growBuckets(buckets, input.preReturn, input.rules.wholeLifeCreditRate);
      buckets.pretax += input.annualContribution;
      points.push({ age: age + 1, balance: bucketTotal(buckets), phase: "accumulation" });
    }
    return {
      buckets: buckets,
      savingsAtRetirement: bucketTotal(buckets),
      points: points,
    };
  }

  function incomeAtAge(input, age, annuityAnnual) {
    var yearsFromNow = age - input.currentAge;
    var desired = inflate(input.desiredMonthlyIncome * 12, input.inflation, yearsFromNow);
    var socialSecurity = inflate(input.ssMonthly * 12, input.inflation, yearsFromNow);
    var pension = inflate(input.pensionMonthly * 12, input.inflation, yearsFromNow);
    var guaranteed = socialSecurity + pension + annuityAnnual;
    return {
      yearsFromNow: yearsFromNow,
      desired: desired,
      socialSecurity: socialSecurity,
      pension: pension,
      annuity: annuityAnnual,
      guaranteed: guaranteed,
      needFromSavings: Math.max(0, desired - guaranteed),
    };
  }

  function allocateAnnuity(buckets, allocation) {
    var investable = buckets.pretax + buckets.roth + buckets.taxable;
    var premium = investable * clamp(allocation, 0, 1);
    var remaining = premium;
    var fromPretax = takeFrom(buckets, "pretax", remaining);
    remaining -= fromPretax;
    var fromTaxable = takeFrom(buckets, "taxable", remaining);
    remaining -= fromTaxable;
    var fromRoth = takeFrom(buckets, "roth", remaining);
    return {
      premium: premium,
      fromPretax: fromPretax,
      fromTaxable: fromTaxable,
      fromRoth: fromRoth,
    };
  }

  function exclusionRatio(premium, annualPayment, paymentYears) {
    if (premium <= 0 || annualPayment <= 0 || paymentYears <= 0) return 0;
    var expectedReturn = annualPayment * paymentYears;
    if (expectedReturn <= 0) return 0;
    return clamp(premium / expectedReturn, 0, 1);
  }

  function annuityTaxableAmount(allocation, annualPayment, paymentYears) {
    if (annualPayment <= 0 || allocation.premium <= 0) return 0;
    var pretaxShare = allocation.fromPretax / allocation.premium;
    var taxableShare = allocation.fromTaxable / allocation.premium;
    var nqRatio = exclusionRatio(allocation.fromTaxable, annualPayment * taxableShare, paymentYears);
    var qualifiedTaxable = annualPayment * pretaxShare;
    var nonqualifiedTaxable = annualPayment * taxableShare * (1 - nqRatio);
    return qualifiedTaxable + nonqualifiedTaxable;
  }

  function irmaaSchedule(filingStatus, livedWithSpouse) {
    if (filingStatus === "marriedJoint") return "marriedJoint";
    if (filingStatus === "marriedSeparate" && livedWithSpouse !== false) return "marriedSeparate";
    return "single";
  }

  function irmaaTable(filingStatus, livedWithSpouse, rules) {
    var schedule = irmaaSchedule(filingStatus, livedWithSpouse);
    var table = rules && rules.irmaa ? rules.irmaa[schedule] : null;
    if (table && table.length) return table;
    return DEFAULT_IRMAA[schedule] || DEFAULT_IRMAA.single;
  }

  function firstIrmaaThreshold(input) {
    var table = irmaaTable(input.filingStatus, input.livedWithSpouse, input.rules);
    if (!table || !table.length) return 0;
    return table[0].magiOver;
  }

  function conversionLastAge(input) {
    return input.rules.medicareAge - input.rules.irmaaLookbackYears;
  }

  function payTax(buckets, tax) {
    var fromTaxable = takeFrom(buckets, "taxable", tax);
    return {
      fromTaxable: fromTaxable,
      unpaid: Math.max(0, tax - fromTaxable),
    };
  }

  function applyRothConversion(input, buckets, age, otherMagi) {
    if (age >= conversionLastAge(input) || buckets.pretax <= 0) {
      return { conversion: 0, tax: 0, toRoth: 0, magiAdd: 0 };
    }
    var threshold = firstIrmaaThreshold(input) * Math.pow(1 + input.inflation, age - input.currentAge);
    var room = Math.max(0, threshold - otherMagi);
    var conversion = Math.min(buckets.pretax, room);
    if (conversion <= 0) return { conversion: 0, tax: 0, toRoth: 0, magiAdd: 0 };
    takeFrom(buckets, "pretax", conversion);
    var tax = conversion * input.rules.conversionTaxRate;
    var paid = payTax(buckets, tax);
    var toRoth = Math.max(0, conversion - paid.unpaid);
    buckets.roth += toRoth;
    return {
      conversion: conversion,
      tax: tax,
      toRoth: toRoth,
      magiAdd: conversion + paid.fromTaxable * input.rules.taxableGainShare,
    };
  }

  function applyWholeLifeFunding(input, buckets, annualTaxable, annualPretaxGross, policyYear) {
    var magiAdd = 0;
    var funded = 0;
    var premium = 0;
    var charges = 0;
    var chargeRate = wholeLifeChargeRate(input, policyYear);
    var fromTaxable = takeFrom(buckets, "taxable", annualTaxable);
    var taxableCredit = fromTaxable * (1 - chargeRate);
    buckets.cashValue += taxableCredit;
    funded += taxableCredit;
    premium += fromTaxable;
    charges += fromTaxable - taxableCredit;
    magiAdd += fromTaxable * input.rules.taxableGainShare;

    var gross = takeFrom(buckets, "pretax", annualPretaxGross);
    var tax = gross * input.rules.wholeLifeTaxRate;
    var paid = payTax(buckets, tax);
    var net = Math.max(0, gross - paid.unpaid);
    var pretaxCredit = net * (1 - chargeRate);
    buckets.cashValue += pretaxCredit;
    funded += pretaxCredit;
    premium += net;
    charges += net - pretaxCredit;
    magiAdd += gross + paid.fromTaxable * input.rules.taxableGainShare;
    return { funded: funded, premium: premium, charges: charges, magiAdd: magiAdd, pretaxWithdrawn: gross, tax: tax };
  }

  function irmaaForMagi(magi, filingStatus, rules, inflationFactor, livedWithSpouse) {
    var table = irmaaTable(filingStatus, livedWithSpouse, rules);
    var factor = inflationFactor || 1;
    var tier = 0;
    var partB = 0;
    var partD = 0;
    var i;
    for (i = 0; i < table.length; i++) {
      var row = table[i];
      var over = row.magiOver != null ? row.magiOver * factor : null;
      var atOrBelow = row.magiAtOrBelow != null ? row.magiAtOrBelow * factor : null;
      var below = row.magiBelow != null ? row.magiBelow * factor : null;
      var atOrAbove = row.magiAtOrAbove != null ? row.magiAtOrAbove * factor : null;
      var match = false;
      if (atOrAbove != null && magi >= atOrAbove) match = true;
      else if (over != null && below != null && magi > over && magi < below) match = true;
      else if (over != null && atOrBelow != null && magi > over && magi <= atOrBelow) match = true;
      if (match) {
        tier = i + 1;
        partB = row.partB;
        partD = row.partD;
      }
    }
    return {
      tier: tier,
      monthlyPartB: partB,
      monthlyPartD: partD,
      monthlyTotal: partB + partD,
      yearlyTotal: (partB + partD) * 12,
    };
  }

  function withdrawalSpendFactor(key, rules) {
    var src = rules || {};
    if (key === "pretax") return 1 - sampleTaxRate(src.retirementIncomeTaxRate, 0.18);
    if (key === "taxable") {
      var gainShare = Number.isFinite(toNumber(src.taxableGainShare)) ? clamp(toNumber(src.taxableGainShare), 0, 1) : 0.4;
      var gainsRate = sampleTaxRate(src.capitalGainsTaxRate, 0.15);
      return 1 - clamp(gainShare * gainsRate, 0, 0.99);
    }
    return 1;
  }

  function withdrawNeed(buckets, need, order, rules) {
    var left = need;
    var taken = { pretax: 0, roth: 0, taxable: 0, cashValue: 0 };
    var taxPaid = 0;
    var i;
    for (i = 0; i < order.length && left > 0.0001; i++) {
      var key = order[i];
      var factor = withdrawalSpendFactor(key, rules);
      var grossNeeded = factor > 0 ? left / factor : left;
      var got = takeFrom(buckets, key, grossNeeded);
      var net = got * factor;
      taken[key] += got;
      taxPaid += got - net;
      left -= net;
    }
    return { taken: taken, unmet: Math.max(0, left), taxPaid: taxPaid };
  }

  function runPath(input, startBuckets, options) {
    var opts = options || {};
    var buckets = {
      pretax: startBuckets.pretax,
      roth: startBuckets.roth,
      taxable: startBuckets.taxable,
      cashValue: startBuckets.cashValue,
    };
    startBuckets = buckets;
    var order = opts.withdrawalOrder || ["pretax", "taxable", "cashValue", "roth"];
    var convert = !!opts.rothConversions;
    var fundWholeLife = !!opts.wholeLifeFunding;
    var useNonqualified = !!opts.nonqualifiedAnnuity;
    var rmdAge = rmdStartAge(birthYear(input));
    var magiByAge = {};
    var yearly = [];
    var prePoints = [{ age: input.currentAge, balance: bucketTotal(buckets), phase: "today" }];
    var totalShortfallToday = 0;
    var depletionAge = null;
    var firstShortfallAge = null;
    var conversionTotal = 0;
    var conversionTaxTotal = 0;
    var wholeLifeFunded = 0;
    var wholeLifePremiumTotal = 0;
    var wholeLifeChargeTotal = 0;
    var wholeLifeTaxTotal = 0;
    var fundingYears = Math.max(0, input.retirementAge - input.currentAge);
    var annualTaxableFunding = fundWholeLife && fundingYears ? buckets.taxable / fundingYears : 0;
    var pretaxShare = Number.isFinite(input.wholeLifePretaxShare) ? input.wholeLifePretaxShare : input.rules.wholeLifePretaxShare;
    var annualPretaxFunding = fundWholeLife && fundingYears ? (buckets.pretax * pretaxShare) / fundingYears : 0;
    var age;

    for (age = input.currentAge; age < input.retirementAge; age++) {
      var preMagi = 0;
      if (fundWholeLife) {
        var funded = applyWholeLifeFunding(
          input,
          buckets,
          annualTaxableFunding,
          annualPretaxFunding,
          age - input.currentAge + 1
        );
        preMagi += funded.magiAdd;
        wholeLifeFunded += funded.funded;
        wholeLifePremiumTotal += funded.premium;
        wholeLifeChargeTotal += funded.charges;
        wholeLifeTaxTotal += funded.tax;
      }
      if (age >= rmdAge && buckets.pretax > 0) {
        var preRmd = buckets.pretax / uniformFactor(age, input.rules.uniformLifetime);
        var preTaken = takeFrom(buckets, "pretax", preRmd);
        buckets.taxable += preTaken;
        preMagi += preTaken;
      }
      if (convert) {
        var converted = applyRothConversion(input, buckets, age, preMagi);
        preMagi += converted.magiAdd;
        conversionTotal += converted.conversion;
        conversionTaxTotal += converted.tax;
      }
      magiByAge[age] = preMagi;
      growBuckets(buckets, input.preReturn, input.rules.wholeLifeCreditRate);
      buckets.pretax += input.annualContribution;
      prePoints.push({ age: age + 1, balance: bucketTotal(buckets), phase: "accumulation" });
    }

    var allocation = allocateAnnuity(buckets, opts.annuityAllocation || 0);
    var annuityAnnual = allocation.premium * input.payoutRate;
    var paymentYears = Math.max(1, input.planToAge - input.retirementAge + 1);
    var annuityTaxable = annuityTaxableAmount(allocation, annuityAnnual, paymentYears);
    var nqPremium = 0;
    var nqAnnual = 0;
    var nqTaxable = 0;
    var nqExclusion = 0;
    if (useNonqualified && buckets.taxable > 0) {
      nqPremium = buckets.taxable;
      buckets.taxable = 0;
      nqAnnual = nqPremium * input.payoutRate;
      nqExclusion = exclusionRatio(nqPremium, nqAnnual, paymentYears);
      nqTaxable = nqAnnual * (1 - nqExclusion);
    }

    var ordinaryRate = input.rules.retirementIncomeTaxRate;
    var annuityTaxAnnual = annuityTaxable * ordinaryRate;
    var nqTaxAnnual = nqTaxable * ordinaryRate;
    var annuitySpendable = Math.max(0, annuityAnnual - annuityTaxAnnual);
    var nqSpendable = Math.max(0, nqAnnual - nqTaxAnnual);

    for (age = input.retirementAge; age <= input.planToAge; age++) {
      var income = incomeAtAge(input, age, annuityAnnual + nqAnnual);
      income.needFromSavings = Math.max(
        0,
        income.desired - income.socialSecurity - income.pension - annuitySpendable - nqSpendable
      );
      var startBalance = bucketTotal(buckets);
      var rmd = 0;
      var rmdTaken = 0;
      if (age >= rmdAge && buckets.pretax > 0) {
        rmd = buckets.pretax / uniformFactor(age, input.rules.uniformLifetime);
        rmdTaken = takeFrom(buckets, "pretax", rmd);
      }

      var rmdNet = rmdTaken * (1 - ordinaryRate);
      var spendingLeft = income.needFromSavings;
      var rmdUsedForSpending = Math.min(rmdNet, spendingLeft);
      spendingLeft -= rmdUsedForSpending;
      var rmdExcessNet = rmdNet - rmdUsedForSpending;
      if (rmdExcessNet > 0) buckets.taxable += rmdExcessNet;
      var rmdGrossForSpending = ordinaryRate < 1 ? rmdUsedForSpending / (1 - ordinaryRate) : 0;

      var drawn = withdrawNeed(buckets, spendingLeft, order, input.rules);
      var withdrawal =
        rmdGrossForSpending +
        drawn.taken.pretax +
        drawn.taken.roth +
        drawn.taken.taxable +
        drawn.taken.cashValue;
      var unmet = drawn.unmet;
      var endBalanceBeforeGrowth = bucketTotal(buckets);

      var conversion = 0;
      var baseMagi =
        income.socialSecurity * input.rules.ssTaxableShare +
        income.pension +
        rmdTaken +
        drawn.taken.pretax +
        drawn.taken.taxable * input.rules.taxableGainShare +
        annuityTaxable +
        nqTaxable;
      if (convert) {
        var convertedNow = applyRothConversion(input, buckets, age, baseMagi);
        conversion = convertedNow.conversion;
        conversionTotal += convertedNow.conversion;
        conversionTaxTotal += convertedNow.tax;
        baseMagi += convertedNow.magiAdd;
      }

      var magi = baseMagi;
      magiByAge[age] = magi;

      if (bucketTotal(buckets) > 0) growBuckets(buckets, input.postReturn, input.rules.wholeLifeCreditRate);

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
        nonqualified: nqAnnual,
        guaranteed: income.guaranteed,
        needFromSavings: income.needFromSavings,
        rmd: rmdTaken,
        withdrawal: withdrawal,
        cashValueLoan: drawn.taken.cashValue,
        conversion: conversion,
        magi: magi,
        unmet: unmet,
        unmetToday: unmetToday,
        endBalance: bucketTotal(buckets),
        startBalanceToday: toToday(startBalance, input.inflation, income.yearsFromNow),
        endBalanceToday: toToday(bucketTotal(buckets), input.inflation, income.yearsFromNow + 1),
      });
    }

    var irmaa = summarizeIrmaa(input, magiByAge);
    var retirementYears = input.retirementAge - input.currentAge;
    var desiredAtRetirement = inflate(input.desiredMonthlyIncome * 12, input.inflation, retirementYears);
    var guaranteedAtRetirement =
      inflate((input.ssMonthly + input.pensionMonthly) * 12, input.inflation, retirementYears) +
      annuitySpendable +
      nqSpendable;
    var guaranteedShare = desiredAtRetirement > 0 ? clamp(guaranteedAtRetirement / desiredAtRetirement, 0, 1) : guaranteedAtRetirement > 0 ? 1 : 0;
    var lasts = depletionAge === null && totalShortfallToday <= 0.005;
    var monthlyGapToday = 0;
    if (!lasts) {
      var gapAge = depletionAge !== null ? depletionAge : firstShortfallAge;
      var gapIncome = incomeAtAge(input, gapAge, annuityAnnual + nqAnnual);
      var monthlyGapNominal = Math.max(
        0,
        gapIncome.desired / 12 -
          gapIncome.socialSecurity / 12 -
          gapIncome.pension / 12 -
          (annuitySpendable + nqSpendable) / 12
      );
      monthlyGapToday = toToday(monthlyGapNominal, input.inflation, gapIncome.yearsFromNow);
    }

    var endingBalance = yearly.length ? yearly[yearly.length - 1].endBalance : bucketTotal(buckets);
    var sliderNqPremium = allocation.fromTaxable;
    var sliderNqPayment = allocation.premium > 0 ? annuityAnnual * (allocation.fromTaxable / allocation.premium) : 0;

    return {
      annuityAllocation: clamp(opts.annuityAllocation || 0, 0, 1),
      annuityPremium: allocation.premium,
      annuityAnnualIncome: annuityAnnual,
      annuityMonthlyIncome: annuityAnnual / 12,
      annuityMonthlyToday: toToday(annuityAnnual / 12, input.inflation, retirementYears),
      annuitySpendableMonthlyToday: toToday(annuitySpendable / 12, input.inflation, retirementYears),
      annuityTaxAnnual: annuityTaxAnnual,
      nonqualifiedSpendableAnnual: nqSpendable,
      nonqualifiedTaxAnnual: nqTaxAnnual,
      annuityFromPretax: allocation.fromPretax,
      annuityFromTaxable: allocation.fromTaxable,
      annuityFromRoth: allocation.fromRoth,
      exclusionRatio: useNonqualified ? nqExclusion : exclusionRatio(sliderNqPremium, sliderNqPayment, paymentYears),
      nonqualifiedPremium: nqPremium,
      nonqualifiedAnnualIncome: nqAnnual,
      nonqualifiedExclusionRatio: nqExclusion,
      conversionTotal: conversionTotal,
      conversionTaxTotal: conversionTaxTotal,
      wholeLifeFunded: wholeLifeFunded,
      wholeLifePremiumTotal: wholeLifePremiumTotal,
      wholeLifeChargeTotal: wholeLifeChargeTotal,
      wholeLifeTaxTotal: wholeLifeTaxTotal,
      conversionWindowOpen: input.currentAge < conversionLastAge(input),
      investedAtRetirement: bucketTotal(startBuckets) - allocation.premium,
      lasts: lasts,
      depletionAge: lasts ? null : depletionAge,
      firstShortfallAge: firstShortfallAge,
      monthlyGapToday: monthlyGapToday,
      totalShortfallToday: totalShortfallToday,
      guaranteedShare: guaranteedShare,
      atRiskShare: desiredAtRetirement > 0 ? clamp(1 - guaranteedShare, 0, 1) : 0,
      desiredAnnualAtRetirement: desiredAtRetirement,
      guaranteedAnnualAtRetirement: guaranteedAtRetirement,
      endingBalance: endingBalance,
      endingBalanceToday: toToday(endingBalance, input.inflation, input.planToAge - input.currentAge + 1),
      yearly: yearly,
      magiByAge: magiByAge,
      irmaa: irmaa,
      rmdStartAge: rmdAge,
      birthYear: birthYear(input),
      prePoints: prePoints,
      savingsAtRetirement: prePoints[prePoints.length - 1].balance,
    };
  }

  function summarizeIrmaa(input, magiByAge) {
    var years = [];
    var totalToday = 0;
    var totalNominal = 0;
    var peak = null;
    var first = null;
    var age;
    for (age = Math.max(input.retirementAge, input.rules.medicareAge); age <= input.planToAge; age++) {
      if (age < input.rules.medicareAge) continue;
      var lookbackAge = age - input.rules.irmaaLookbackYears;
      var magi = magiByAge[lookbackAge];
      if (!Number.isFinite(magi)) magi = 0;
      var magiYear = input.rules.illustrationYear + (lookbackAge - input.currentAge);
      var premiumYear = magiYear + input.rules.irmaaLookbackYears;
      var inflationFactor = Math.pow(1 + input.inflation, Math.max(0, premiumYear - input.rules.irmaa.year));
      var tier = irmaaForMagi(magi, input.filingStatus, input.rules, inflationFactor, input.livedWithSpouse);
      var yearlyToday = toToday(tier.yearlyTotal, input.inflation, age - input.currentAge);
      totalNominal += tier.yearlyTotal;
      totalToday += yearlyToday;
      var row = {
        age: age,
        lookbackAge: lookbackAge,
        magi: magi,
        tier: tier.tier,
        monthlyTotal: tier.monthlyTotal,
        yearlyTotal: tier.yearlyTotal,
        yearlyToday: yearlyToday,
      };
      years.push(row);
      if (!first) first = row;
      if (!peak || row.yearlyTotal > peak.yearlyTotal) peak = row;
    }
    return {
      year: input.rules.irmaa.year,
      totalToday: totalToday,
      totalNominal: totalNominal,
      firstYear: first,
      peakYear: peak,
      peakTier: peak ? peak.tier : 0,
      years: years,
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
    if (retirementIndex >= 0 && baseline.yearly.length) {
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

    if (baseline.yearly.length) {
      points.push({
        age: input.planToAge,
        withoutAnnuity: baseline.endingBalanceToday,
        withAnnuity: withAnnuity.endingBalanceToday,
        phase: "plan-end",
      });
    }

    return points;
  }

  function project(raw) {
    var checked = validate(raw);
    if (!checked.ok) {
      return { ok: false, errors: checked.errors };
    }
    var input = checked.input;
    var todayBuckets = emptyBuckets(input);
    var baseline = runPath(input, todayBuckets, {
      annuityAllocation: 0,
      withdrawalOrder: ["pretax", "taxable", "cashValue", "roth"],
    });
    var withAnnuity = runPath(input, todayBuckets, {
      annuityAllocation: input.annuityAllocation,
      withdrawalOrder: ["pretax", "taxable", "cashValue", "roth"],
    });
    var sampleAllocation = input.annuityAllocation > 0 ? input.annuityAllocation : input.rules.sampleAnnuityAllocation;
    var annuityStrategy = runPath(input, todayBuckets, {
      annuityAllocation: sampleAllocation,
      withdrawalOrder: ["pretax", "taxable", "cashValue", "roth"],
    });
    var nonqualified = runPath(input, todayBuckets, {
      annuityAllocation: 0,
      withdrawalOrder: ["pretax", "taxable", "cashValue", "roth"],
      nonqualifiedAnnuity: true,
    });
    var wholeLife = runPath(input, todayBuckets, {
      annuityAllocation: 0,
      withdrawalOrder: input.wholeLifePretaxShare > 0 ? ["cashValue", "taxable", "pretax", "roth"] : ["pretax", "taxable", "cashValue", "roth"],
      wholeLifeFunding: input.wholeLifePretaxShare > 0,
    });
    var converted = runPath(input, todayBuckets, {
      annuityAllocation: 0,
      withdrawalOrder: ["pretax", "taxable", "cashValue", "roth"],
      rothConversions: true,
    });
    var accumulation = {
      savingsAtRetirement: baseline.savingsAtRetirement,
      points: baseline.prePoints,
    };
    var chart = buildChart(input, accumulation, baseline, withAnnuity);
    var yearsToRetirement = input.retirementAge - input.currentAge;
    var taxableAtRetirement = input.taxableSavings * Math.pow(1 + input.preReturn, yearsToRetirement);
    var sampleNqPayment = taxableAtRetirement * input.payoutRate;
    var paymentYears = Math.max(1, input.planToAge - input.retirementAge + 1);
    var sampleExclusion = exclusionRatio(taxableAtRetirement, sampleNqPayment, paymentYears);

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
      accountsAtRetirement: null,
      baseline: baseline,
      scenario: withAnnuity,
      converted: converted,
      chart: chart,
      strategies: {
        annuity: annuityStrategy,
        nonqualified: nonqualified,
        wholeLife: wholeLife,
        roth: converted,
        sampleAnnuityAllocation: sampleAllocation,
      },
      sampleNonqualified: {
        taxableAtRetirement: taxableAtRetirement,
        annualPayment: sampleNqPayment,
        exclusionRatio: sampleExclusion,
        taxableShare: taxableAtRetirement > 0 ? 1 - sampleExclusion : 0,
      },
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
    irmaaForMagi: irmaaForMagi,
    irmaaSchedule: irmaaSchedule,
    rmdStartAge: rmdStartAge,
    uniformFactor: uniformFactor,
    exclusionRatio: exclusionRatio,
    illustratePuaCashValue: illustratePuaCashValue,
    birthYear: function (currentAge, illustrationYear) {
      return (illustrationYear || 2026) - currentAge;
    },
  };
});

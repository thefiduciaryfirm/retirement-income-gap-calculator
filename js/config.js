/**
 * Heather's calculator settings
 * --------------------------------
 * Edit this one block to brand the calculator and connect the booking button.
 * Save the file, then refresh the page.
 *
 * Yearly updates:
 *   irmaa.year, irmaa tables, and the source note should be replaced when CMS
 *   publishes the next Medicare premium year.
 *
 * Leave phone and phoneTel empty to hide the call button.
 *
 * Lead capture:
 *   leadCapture.endpointUrl is the FormSubmit AJAX address below.
 *   After FormSubmit's activation email is confirmed, FormSubmit provides a
 *   random alias. Replace the email address in endpointUrl with that alias
 *   to hide thefiduciaryfirm@gmail.com from the page source.
 *   Example after activation: "https://formsubmit.co/ajax/your-random-alias"
 *   Leave endpointUrl empty to keep the report download and skip sending the lead.
 */
window.CALC_CONFIG = {
  agentName: "Heather Allred",
  agentTitle: "Independent annuity and life insurance agent",
  brandName: "The Fiduciary Firm",

  // HOME link in the page header. Opens in the same tab.
  homeUrl: "https://www.thefiduciaryfirm.com",

  // Browser tab and link-preview title.
  pageTitle: "Will Your Retirement Savings Last? | The Fiduciary Firm",

  // Calendly booking page. Book a call buttons open this in a new tab.
  bookingUrl: "https://calendly.com/thefiduciaryfirm-info",

  // Privacy policy page. Leave empty to hide the "See our Privacy Policy" link.
  privacyPolicyUrl: "",

  // Leave both empty to hide the call button.
  // To show it later, set phone to the display number, for example "(555) 010-0148",
  // and phoneTel to the dialable number, digits with a leading + if needed, for example "+15550100148".
  phone: "",
  phoneTel: "",

  // Business logo. Use a full https URL, or a path relative to this site.
  logoUrl: "assets/fiduciary-firm-logo.png",

  leadCapture: {
    enabled: true,
    // FormSubmit AJAX endpoint. The page POSTs form-encoded fields with Accept: application/json.
    // After the activation email is confirmed, swap the address for FormSubmit's random alias.
    endpointUrl: "https://formsubmit.co/ajax/thefiduciaryfirm@gmail.com",
    recipientNotes:
      "Leads are emailed to thefiduciaryfirm@gmail.com through FormSubmit. Confirm FormSubmit's activation email after the first real submission. Then replace the email in endpointUrl with the random alias FormSubmit provides.",
    subjectPrefix: "New calculator lead",
    // AJAX JSON posts have no reCAPTCHA widget, so captcha is turned off for this endpoint.
    // Spam is filtered with the hidden _honey field.
    disableCaptcha: true,
  },

  ctaHeadline: "Let's review your options together.",
  ctaButton: "Book a call",
  ctaSupport:
    "A conversation can help you review this illustration alongside your full income picture, including whether any of these ideas fit your situation.",

  colors: {
    navy: "#1B3A4B",
    navyDeep: "#122A36",
    gold: "#B0893E",
    goldSoft: "#E7D3A1",
    cream: "#F6F1E8",
    paper: "#FFFCF8",
    ink: "#1C2428",
    muted: "#5C676C",
    line: "#E2D8C8",
    gap: "#9C4332",
    good: "#1F6B56",
    chartWithout: "#1B3A4B",
    chartWith: "#B0893E",
  },

  defaults: {
    currentAge: 60,
    retirementAge: 67,
    planToAge: 95,
    pretaxSavings: 1400000,
    rothSavings: 60000,
    taxableSavings: 80000,
    cashValueSavings: 25000,
    annualContribution: 22000,
    preReturnPct: 6,
    postReturnPct: 4.5,
    desiredMonthlyIncome: 10500,
    ssMonthly: 2900,
    pensionMonthly: 0,
    inflationPct: 3,
    filingStatus: "single",
    annuityAllocationPct: 0,
    wholeLifePretaxSharePct: 15,
  },

  /**
   * Strategy illustrations. These are sample assumptions, not recommendations.
   * Conversion and whole-life funding use the tax rate only to estimate cash
   * left after tax. They are not a tax calculation.
   *
   * Whole life cash value uses a simplified paid-up additions (PUA-heavy) model,
   * not a carrier illustration:
   * - wholeLifeCreditRate: 4.25% sample crediting/dividend rate. Non-guaranteed.
   *   Based on published PUA-heavy illustrations showing roughly 3.5-4.1% long-term
   *   IRR on current dividends. Separate from the investment returns entered on the page.
   * - wholeLifePremiumReductionByYear: share of each illustrated premium that does not
   *   become cash value. Index 0 is policy year 1. The last value continues for later years.
   *   Year 1: 30%, year 2: 15%, years 3-5: 10%, year 6 onward: 5%.
   *   These are fitted estimates from published PUA-heavy illustrations
   *   (Insurance and Estate Strategies, Apr 2024; The Insurance Pro Blog), not actual
   *   carrier charges. With the 4.25% crediting rate, the schedule is meant to produce
   *   cash value of roughly 73%, 82%, 89%, 93%, and 96% of cumulative premiums in
   *   policy years 1-5, with breakeven around year 7.
   * Existing cash value entered on the page grows at the crediting rate. The premium
   * reductions apply to newly illustrated premiums. Actual policy costs, charges, and
   * dividends vary by carrier, product, age, health, and premium, and require underwriting.
   */
  conversionTaxRate: 0.24,
  wholeLifeTaxRate: 0.24,
  /**
   * Sample rates used only to illustrate tax on retirement withdrawals.
   * These are simplifications, not a tax calculation, and they do not include state tax.
   * retirementIncomeTaxRate: 18% sample effective federal rate on pre-tax withdrawals,
   * RMDs, and the taxable part of annuity payments. Withdrawals are grossed up so the
   * after-tax amount can meet the spending need.
   * capitalGainsTaxRate: 15% sample rate applied only to the gain share of taxable-account
   * withdrawals. Roth withdrawals and whole life policy loans are not taxed here.
   */
  retirementIncomeTaxRate: 0.18,
  capitalGainsTaxRate: 0.15,
  wholeLifePretaxShare: 0.15,
  wholeLifeCreditRate: 0.0425,
  wholeLifePremiumReductionByYear: [0.3, 0.15, 0.1, 0.1, 0.1, 0.05],
  sampleAnnuityAllocation: 0.4,

  /**
   * Calendar year used to estimate birth year from current age.
   * Birth year sets the required-minimum-distribution age under SECURE 2.0.
   */
  illustrationYear: 2026,
  medicareAge: 65,
  irmaaLookbackYears: 2,

  /**
   * Simplified tax shares used only for the MAGI illustration.
   * Up to 85% of Social Security can be taxable. Taxable-account withdrawals
   * are treated as partly gain. These are estimates, not a tax calculation.
   */
  ssTaxableShare: 0.85,
  taxableGainShare: 0.4,

  /**
   * 2027 Medicare IRMAA figures published by CMS on November 17, 2026,
   * and matching SSA POMS HI 01101.020.
   * Sources:
   *   https://www.cms.gov/newsroom/fact-sheets/2027-medicare-parts-b-premiums-deductibles
   *   https://secure.ssa.gov/poms.nsf/lnx/0601101020
   * Thresholds are MAGI. partB and partD are the monthly IRMAA amounts only,
   * not the standard Part B premium or the Part D plan premium.
   * The top tier applies at or above magiAtOrAbove.
   * marriedSeparate is the 2027 schedule for a beneficiary who is married,
   * lived with a spouse at any time during the year, and filed separately.
   * If married filing separately and the beneficiary did not live with a spouse
   * at any time during the year, the single/individual schedule is used.
   */
  irmaa: {
    year: 2027,
    source:
      "CMS 2027 Medicare Parts A & B Premiums and Deductibles fact sheet, November 17, 2026, and SSA POMS HI 01101.020.",
    standardPartB: 209.4,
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
  },

  /**
   * IRS Uniform Lifetime Table, 26 CFR 1.401(a)(9)-9 and Publication 590-B.
   * Used for the required minimum distribution illustration.
   */
  uniformLifetime: {
    72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0,
    79: 21.1, 80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0,
    86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8,
    93: 10.1, 94: 9.5, 95: 8.9, 96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8,
    100: 6.4, 101: 6.0, 102: 5.6, 103: 5.2, 104: 4.9, 105: 4.6, 106: 4.3,
    107: 4.1, 108: 3.9, 109: 3.7, 110: 3.5, 111: 3.4, 112: 3.3, 113: 3.1,
    114: 3.0, 115: 2.9, 116: 2.8, 117: 2.7, 118: 2.5, 119: 2.3, 120: 2.0,
  },

  /**
   * Illustrative annual payout rates for a single-life, level (not inflation-adjusted)
   * lifetime income annuity. These are sample figures for education, not quotes.
   * Keys are ages. The calculator interpolates between the nearest ages.
   * Visitors can edit the rate on the page.
   */
  payoutRatesByAge: {
    55: 0.052,
    60: 0.056,
    62: 0.059,
    65: 0.063,
    67: 0.066,
    70: 0.072,
    75: 0.082,
    80: 0.094,
  },
};

/**
 * Heather's calculator settings
 * --------------------------------
 * Edit this one block to brand the calculator and connect the booking button.
 * Save the file, then refresh the page. No other files need to change for
 * name, phone, booking link, colors, or logo.
 *
 * Placeholders to replace before sharing the calculator publicly:
 *   bookingUrl, logoUrl (optional), and any color you want to match.
 * Leave phone and phoneTel empty to hide the call button.
 */
window.CALC_CONFIG = {
  agentName: "Heather",
  agentTitle: "Independent annuity and life insurance agent",
  brandName: "Heather",

  // Paste the full booking or contact URL, including https://
  // Example: "https://calendly.com/your-name/retirement-review"
  bookingUrl: "https://YOUR-BOOKING-LINK.example",

  // Leave both empty to hide the call button.
  // To show it later, set phone to the display number, for example "(555) 010-0148",
  // and phoneTel to the dialable number, digits with a leading + if needed, for example "+15550100148".
  phone: "",
  phoneTel: "",

  // Optional. Leave blank to use the built-in monogram.
  // Use a full https URL, or a path relative to this site such as "assets/logo.svg".
  logoUrl: "",

  ctaHeadline: "Let's close your gap",
  ctaButton: "Book a call",
  ctaSupport:
    "A conversation can help you review this illustration alongside your full income picture, including guaranteed-income options if they fit your situation.",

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
    currentAge: 55,
    retirementAge: 67,
    planToAge: 95,
    currentSavings: 250000,
    annualContribution: 12000,
    preReturnPct: 6,
    postReturnPct: 4.5,
    desiredMonthlyIncome: 6000,
    ssMonthly: 2200,
    pensionMonthly: 0,
    inflationPct: 3,
    annuityAllocationPct: 40,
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

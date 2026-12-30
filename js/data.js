/*
 * FileSure — data.js
 * Reference tables used for validation and decoding.
 *
 * Every code in these tables was checked against at least one of:
 *   - MCA's own "List of Companies 2014" (official PDF, archived copy), or
 *   - live MCA records mirrored by public directories (2026 samples), or
 *   - multiple published guides where MCA records were unavailable.
 * See README.md ("Research sources") for details and known gaps.
 */
(function (global) {
  "use strict";

  /* Character 1 of a CIN. */
  const LISTING_STATUS = {
    L: { label: "Listed", description: "Listed on a recognised stock exchange in India" },
    U: { label: "Unlisted", description: "Not listed on a stock exchange" }
  };

  /*
   * Characters 7-8 of a CIN.
   * Most codes are the state/UT postal code. A few Registrars of Companies
   * (ROCs) use their own code, and Odisha, Telangana and Uttarakhand have
   * both an earlier and a newer code in circulation.
   */
  const STATE_CODES = {
    AN: { state: "Andaman and Nicobar Islands" },
    AP: { state: "Andhra Pradesh" },
    AR: { state: "Arunachal Pradesh" },
    AS: { state: "Assam" },
    BR: { state: "Bihar" },
    CH: { state: "Chandigarh" },
    CT: { state: "Chhattisgarh" },
    DC: { state: "Delhi", roc: "RoC Delhi II" },
    DD: { state: "Daman and Diu" },
    DL: { state: "Delhi" },
    DN: { state: "Dadra and Nagar Haveli" },
    GA: { state: "Goa" },
    GJ: { state: "Gujarat" },
    HP: { state: "Himachal Pradesh" },
    HR: { state: "Haryana" },
    JH: { state: "Jharkhand" },
    JK: { state: "Jammu and Kashmir" },
    KA: { state: "Karnataka" },
    KL: { state: "Kerala" },
    LD: { state: "Lakshadweep" },
    LH: { state: "Ladakh", roc: "RoC Jammu" },
    ME: { state: "Maharashtra", roc: "RoC Nagpur" },
    MH: { state: "Maharashtra" },
    ML: { state: "Meghalaya" },
    MN: { state: "Manipur" },
    MP: { state: "Madhya Pradesh" },
    MR: { state: "Maharashtra", roc: "RoC Mumbai II" },
    MZ: { state: "Mizoram" },
    NL: { state: "Nagaland" },
    OD: { state: "Odisha" },
    OR: { state: "Odisha", note: "Earlier MCA code; newer records use OD" },
    PB: { state: "Punjab" },
    PN: { state: "Maharashtra", roc: "RoC Pune" },
    PY: { state: "Puducherry" },
    RJ: { state: "Rajasthan" },
    SK: { state: "Sikkim" },
    TG: { state: "Telangana", note: "Earlier MCA code; newer records use TS" },
    TN: { state: "Tamil Nadu" },
    TR: { state: "Tripura" },
    TS: { state: "Telangana" },
    TZ: { state: "Tamil Nadu", roc: "RoC Coimbatore" },
    UP: { state: "Uttar Pradesh" },
    UR: { state: "Uttarakhand", note: "Earlier MCA code; newer records use UT" },
    UT: { state: "Uttarakhand" },
    UW: { state: "Uttar Pradesh", roc: "RoC Uttar Pradesh II" },
    WB: { state: "West Bengal" },
    WR: { state: "West Bengal", roc: "RoC Kolkata II" }
  };

  /* Characters 13-15 of a CIN. */
  const COMPANY_TYPES = {
    PTC: { label: "Private Limited Company" },
    PLC: { label: "Public Limited Company" },
    OPC: { label: "One Person Company" },
    NPL: { label: "Not-for-Profit Company (Section 8)" },
    FTC: { label: "Subsidiary of a Foreign Company" },
    FLC: { label: "Financial Lease Company (public limited)" },
    GOI: { label: "Government of India Company" },
    SGC: { label: "State Government Company" },
    GAP: { label: "General Association (Public)" },
    GAT: { label: "General Association (Private)" },
    ULL: { label: "Public Company with Unlimited Liability" },
    ULT: { label: "Private Company with Unlimited Liability" },
    SFC: {
      label: "Unverified legacy code",
      note: "Seen once in MCA's 2014 company list; its full form is not confirmed."
    }
  };

  /*
   * Company registration in India dates back to 1850, so earlier years are
   * treated as implausible. The upper bound is the current year at runtime.
   */
  const MIN_INCORPORATION_YEAR = 1850;

  /*
   * Sample batch: format illustrations only. These identifiers are
   * fabricated for demonstration and are NOT verified MCA registrations.
   */
  const SAMPLE_LINES = [
    "U62011KA2024PTC190001",
    "L62011KA2018PLC987654",
    "U72900PN2021PTC200452",
    "U74999TS2022PTC190998",
    "U34100OD2019PTC050123",
    "U24230UR2016PTC010555",
    "U40106UW2023PTC098765",
    "U47711DC2024PTC123456",
    "U 74900 DL 2015 PTC 282029",
    "AAA-1234",
    "aab1234",
    "AAC-0456",
    "U74900DL2015PTC28202",
    "U74A00DL2015PTC282029",
    "U74900ZZ2015PTC282029",
    "U74900DL2099PTC282029",
    "U74900DL2015XYZ282029",
    "U74900DL2015PTC28202A",
    "X74900DL2015PTC282029",
    "AAA-12",
    "AAAA-1234",
    "AB1234",
    " u62011ka2024ptc190001 "
  ];

  const FileSureData = {
    LISTING_STATUS: LISTING_STATUS,
    STATE_CODES: STATE_CODES,
    COMPANY_TYPES: COMPANY_TYPES,
    MIN_INCORPORATION_YEAR: MIN_INCORPORATION_YEAR,
    SAMPLE_LINES: SAMPLE_LINES
  };

  global.FileSureData = FileSureData;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = FileSureData;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

"use strict";

/*
 * FileSure — Node test suite
 * Run with:  node --test tests/
 * Uses only Node's built-in test runner and assertions (no dependencies).
 */

const test = require("node:test");
const assert = require("node:assert/strict");

const data = require("../js/data.js");
const validator = require("../js/validator.js");
const csv = require("../js/csv.js");

const YEAR = 2026;
const opts = { referenceYear: YEAR };

function fields(result) {
  return result.errors.map((error) => error.field);
}

function combinedErrors(result) {
  return result.errors.map((error) => error.message).join(" | ");
}

test("data integrity: code tables are well formed", () => {
  Object.keys(data.STATE_CODES).forEach((code) => {
    assert.match(code, /^[A-Z]{2}$/, "state code " + code);
    assert.ok(data.STATE_CODES[code].state.length > 1, "state name for " + code);
  });
  Object.keys(data.COMPANY_TYPES).forEach((code) => {
    assert.match(code, /^[A-Z]{3}$/, "type code " + code);
    assert.ok(data.COMPANY_TYPES[code].label.length > 1, "type label for " + code);
  });
  assert.deepEqual(Object.keys(data.LISTING_STATUS).sort(), ["L", "U"]);
});

test("valid real-world CINs are accepted and decoded", () => {
  const cases = [
    {
      cin: "L85195TG1984PLC004507",
      listing: "Listed",
      industry: "85195",
      state: "Telangana",
      year: "1984",
      type: "Public Limited Company",
      reg: "004507"
    },
    {
      cin: "U14220TG2014SGC095923",
      listing: "Unlisted",
      industry: "14220",
      state: "Telangana",
      year: "2014",
      type: "State Government Company",
      reg: "095923"
    },
    {
      cin: "U27100KA2014GOI077968",
      listing: "Unlisted",
      industry: "27100",
      state: "Karnataka",
      year: "2014",
      type: "Government of India Company",
      reg: "077968"
    },
    {
      cin: "U62011ME2026OPC478229",
      listing: "Unlisted",
      industry: "62011",
      state: "Maharashtra",
      year: "2026",
      type: "One Person Company",
      reg: "478229"
    },
    {
      cin: "U15490LH2022PTC011306",
      listing: "Unlisted",
      industry: "15490",
      state: "Ladakh",
      year: "2022",
      type: "Private Limited Company",
      reg: "011306"
    },
    {
      cin: "U82300GJ2026GAP178994",
      listing: "Unlisted",
      industry: "82300",
      state: "Gujarat",
      year: "2026",
      type: "General Association (Public)",
      reg: "178994"
    },
    {
      cin: "U62013WR2026PTC296318",
      listing: "Unlisted",
      industry: "62013",
      state: "West Bengal",
      year: "2026",
      type: "Private Limited Company",
      reg: "296318"
    }
  ];

  cases.forEach((sample) => {
    const result = validator.validateIdentifier(sample.cin, opts);
    assert.equal(result.valid, true, sample.cin + " should be valid: " + combinedErrors(result));
    assert.equal(result.type, "CIN");
    assert.equal(result.identifier, sample.cin);
    assert.equal(result.errors.length, 0);
    const d = result.decoded;
    assert.equal(d.listingStatus.label, sample.listing);
    assert.equal(d.industryCode.code, sample.industry);
    assert.equal(d.state.label, sample.state);
    assert.equal(d.year.label, sample.year);
    assert.equal(d.companyType.label, sample.type);
    assert.equal(d.registrationNumber.code, sample.reg);
  });
});

test("ROC-specific codes decode with their Registrar", () => {
  const expectations = {
    "U26511PN2026PTC264219": { state: "Maharashtra", roc: "RoC Pune" },
    "U88900MR2026NPL484255": { state: "Maharashtra", roc: "RoC Mumbai II" },
    "U62011ME2026OPC478229": { state: "Maharashtra", roc: "RoC Nagpur" },
    "U62020TZ2026PTC042184": { state: "Tamil Nadu", roc: "RoC Coimbatore" },
    "U47711DC2026PTC477635": { state: "Delhi", roc: "RoC Delhi II" },
    "U70200UW2026PTC262923": { state: "Uttar Pradesh", roc: "RoC Uttar Pradesh II" },
    "U62013WR2026PTC296318": { state: "West Bengal", roc: "RoC Kolkata II" }
  };
  Object.keys(expectations).forEach((cin) => {
    const result = validator.validateCIN(cin, YEAR);
    assert.equal(result.valid, true, cin + " should be valid: " + combinedErrors(result));
    assert.equal(result.decoded.state.label, expectations[cin].state);
    assert.equal(result.decoded.state.roc, expectations[cin].roc);
  });
});

test("every documented state and company-type code is accepted", () => {
  Object.keys(data.STATE_CODES).forEach((stateCode) => {
    const cin = "U62011" + stateCode + "2020PTC123456";
    const result = validator.validateCIN(cin, YEAR);
    assert.equal(result.valid, true, "state " + stateCode + " rejected: " + combinedErrors(result));
    assert.equal(result.decoded.state.code, stateCode);
  });
  Object.keys(data.COMPANY_TYPES).forEach((typeCode) => {
    const cin = "U62011DL2020" + typeCode + "123456";
    const result = validator.validateCIN(cin, YEAR);
    assert.equal(result.valid, true, "type " + typeCode + " rejected: " + combinedErrors(result));
    assert.equal(result.decoded.companyType.code, typeCode);
  });
});

test("legacy aliases are accepted and explained", () => {
  const orissa = validator.validateCIN("U01117OR2014PTC018096", YEAR);
  assert.equal(orissa.valid, true);
  assert.equal(orissa.decoded.state.label, "Odisha");
  assert.match(orissa.decoded.state.note, /OD/);

  const odisha = validator.validateCIN("U28246OD2026PTC056795", YEAR);
  assert.equal(odisha.valid, true);
  assert.equal(odisha.decoded.state.label, "Odisha");
  assert.equal(odisha.decoded.state.note, "");

  const uttarakhandOld = validator.validateCIN("U01111UR2014PTC001037", YEAR);
  assert.equal(uttarakhandOld.valid, true);
  assert.equal(uttarakhandOld.decoded.state.label, "Uttarakhand");
  assert.match(uttarakhandOld.decoded.state.note, /UT/);

  const telanganaOld = validator.validateCIN("U01117TG2014PTC093474", YEAR);
  assert.equal(telanganaOld.valid, true);
  assert.equal(telanganaOld.decoded.state.label, "Telangana");

  const sfc = validator.validateCIN("U72900PN2014SFC151895", YEAR);
  assert.equal(sfc.valid, true, "SFC is present in MCA's 2014 list");
  assert.ok(sfc.notes.length === 1);
  assert.match(sfc.notes[0], /not confirmed/i);
});

test("lowercase, surrounding spaces and internal spaces are normalised", () => {
  const lower = validator.validateIdentifier("  l85195tg1984plc004507  ", opts);
  assert.equal(lower.valid, true);
  assert.equal(lower.identifier, "L85195TG1984PLC004507");

  const spaced = validator.validateIdentifier("U 74900 DL 2015 PTC 282029", opts);
  assert.equal(spaced.valid, true);
  assert.equal(spaced.identifier, "U74900DL2015PTC282029");

  const zeroWidth = validator.validateIdentifier("U74900\u200bDL2015PTC282029", opts);
  assert.equal(zeroWidth.valid, true);
  assert.equal(zeroWidth.identifier, "U74900DL2015PTC282029");
});

test("CIN length errors are specific", () => {
  const short = validator.validateIdentifier("U74900DL2015PTC28202", opts);
  assert.equal(short.valid, false);
  assert.equal(short.type, "CIN");
  assert.deepEqual(fields(short), ["Length"]);
  assert.match(combinedErrors(short), /exactly 21 characters.*has 20/);

  const long = validator.validateIdentifier("U74900DL2015PTC2820299", opts);
  assert.equal(long.valid, false);
  assert.equal(long.type, "CIN");
  assert.match(combinedErrors(long), /has 22/);
  assert.equal(long.decoded, null);
});

test("CIN character errors list the offending characters", () => {
  const result = validator.validateIdentifier("U74A00DL2015PTC282029", opts);
  assert.equal(result.valid, false);
  assert.deepEqual(fields(result), ["Industry code"]);
  assert.match(combinedErrors(result), /five digits.*"74A00"/);

  const punctuation = validator.validateIdentifier("U74900DL2015PTC2820#9", opts);
  assert.equal(punctuation.valid, false);
  assert.ok(fields(punctuation).includes("Characters"));
  assert.match(combinedErrors(punctuation), /"#"/);
});

test("CIN listing status must be L or U", () => {
  const result = validator.validateIdentifier("X74900DL2015PTC282029", opts);
  assert.equal(result.valid, false);
  assert.deepEqual(fields(result), ["Listing status"]);
  assert.match(combinedErrors(result), /must be "L" for listed or "U" for unlisted; found "X"/);
});

test("unsupported state and company-type codes are rejected with clear messages", () => {
  const state = validator.validateIdentifier("U74900ZZ2015PTC282029", opts);
  assert.equal(state.valid, false);
  assert.deepEqual(fields(state), ["State/ROC code"]);
  assert.match(combinedErrors(state), /"ZZ".*not a recognised MCA state or ROC code/);

  const type = validator.validateIdentifier("U74900DL2015XYZ282029", opts);
  assert.equal(type.valid, false);
  assert.deepEqual(fields(type), ["Company type"]);
  assert.match(combinedErrors(type), /"XYZ".*not a recognised MCA company type code/);

  /* CG is not an MCA code, even though some guides list it. */
  const chhattisgarh = validator.validateIdentifier("U74900CG2015PTC282029", opts);
  assert.equal(chhattisgarh.valid, false);
  assert.match(combinedErrors(chhattisgarh), /"CG"/);
});

test("year of incorporation is validated against plausible bounds", () => {
  const future = validator.validateIdentifier("U74900DL2027PTC282029", opts);
  assert.equal(future.valid, false);
  assert.match(combinedErrors(future), /2027 is in the future \(the current year is 2026\)/);

  const current = validator.validateIdentifier("U74900DL2026PTC282029", opts);
  assert.equal(current.valid, true);

  const tooOld = validator.validateIdentifier("U74900DL1849PTC282029", opts);
  assert.equal(tooOld.valid, false);
  assert.match(combinedErrors(tooOld), /before 1850/);

  const earliest = validator.validateIdentifier("U74900DL1850PTC282029", opts);
  assert.equal(earliest.valid, true);

  const notDigits = validator.validateIdentifier("U74900DL20A5PTC282029", opts);
  assert.equal(notDigits.valid, false);
  assert.match(combinedErrors(notDigits), /Year of incorporation.*four digits.*"20A5"/);
});

test("registration number must be six digits", () => {
  const letters = validator.validateIdentifier("U74900DL2015PTC28202A", opts);
  assert.equal(letters.valid, false);
  assert.deepEqual(fields(letters), ["Registration number"]);
  assert.match(combinedErrors(letters), /exactly six digits.*"28202A"/);

  const short = validator.validateIdentifier("U74900DL2015PTC28202", opts);
  /* Length handled first; this token is 20 chars so it only reports Length. */
  assert.deepEqual(fields(short), ["Length"]);

  /* A 21-character token whose last segment is short: shift one letter into the type. */
  const shifted = validator.validateIdentifier("U74900DL2015PTC2820X9", opts);
  assert.equal(shifted.valid, false);
  assert.ok(fields(shifted).includes("Registration number"));
});

test("multiple CIN errors are collected in one pass", () => {
  const result = validator.validateIdentifier("X74900ZZ2099XYZ28202A", opts);
  assert.equal(result.valid, false);
  assert.deepEqual(fields(result), [
    "Listing status",
    "State/ROC code",
    "Year of incorporation",
    "Company type",
    "Registration number"
  ]);
  assert.equal(result.decoded, null);
});

test("valid LLPINs are accepted and expose only series/number", () => {
  const result = validator.validateIdentifier("AAZ-3661", opts);
  assert.equal(result.valid, true);
  assert.equal(result.type, "LLPIN");
  assert.equal(result.identifier, "AAZ-3661");
  assert.deepEqual(result.decoded.llpin, { series: "AAZ", number: "3661" });
  assert.ok(result.decoded.notEncoded.includes("State / ROC"));
  assert.ok(result.decoded.notEncoded.includes("Year of incorporation"));

  const plain = validator.validateIdentifier("AAA1234", opts);
  assert.equal(plain.valid, true);
  assert.equal(plain.identifier, "AAA-1234");
  assert.match(plain.notes[0], /Hyphen added automatically/);

  const spacedLower = validator.validateIdentifier("  aab 1234 ", opts);
  assert.equal(spacedLower.valid, true);
  assert.equal(spacedLower.identifier, "AAB-1234");

  const leadingZeros = validator.validateIdentifier("AAA-0000", opts);
  assert.equal(leadingZeros.valid, true);
  assert.equal(leadingZeros.decoded.llpin.number, "0000");
});

test("invalid LLPINs explain the exact structural problem", () => {
  const shortDigits = validator.validateIdentifier("AAA-123", opts);
  assert.equal(shortDigits.valid, false);
  assert.equal(shortDigits.type, "LLPIN");
  assert.deepEqual(fields(shortDigits), ["Digits"]);
  assert.match(combinedErrors(shortDigits), /exactly four digits; found "123" \(3 digits\)/);

  const longDigits = validator.validateIdentifier("AAA-12345", opts);
  assert.equal(longDigits.valid, false);
  assert.match(combinedErrors(longDigits), /\(5 digits\)/);

  const fourLetters = validator.validateIdentifier("AAAA-1234", opts);
  assert.equal(fourLetters.valid, false);
  assert.deepEqual(fields(fourLetters), ["Hyphen", "Letters"]);
  assert.match(combinedErrors(fourLetters), /hyphen must come after the first three letters/);
  assert.match(combinedErrors(fourLetters), /found "AAAA" \(4 characters\)/);

  const twoLetters = validator.validateIdentifier("AA-1234", opts);
  assert.equal(twoLetters.valid, false);
  assert.deepEqual(fields(twoLetters), ["Hyphen", "Letters"]);
  assert.match(combinedErrors(twoLetters), /found "AA" \(2 characters\)/);

  const digitInLetters = validator.validateIdentifier("AA1-1234", opts);
  assert.equal(digitInLetters.valid, false);
  assert.deepEqual(fields(digitInLetters), ["Letters"]);
  assert.match(combinedErrors(digitInLetters), /must contain only letters A–Z; found "AA1"/);

  const letterInDigits = validator.validateIdentifier("AAA-12X4", opts);
  assert.equal(letterInDigits.valid, false);
  assert.deepEqual(fields(letterInDigits), ["Digits"]);
  assert.match(combinedErrors(letterInDigits), /four digits \(0–9\); found "12X4"/);

  const wrongChar = validator.validateIdentifier("AAA-12_4", opts);
  assert.equal(wrongChar.valid, false);
  assert.ok(fields(wrongChar).includes("Characters"));
  assert.match(combinedErrors(wrongChar), /"_"/);

  const doubleHyphen = validator.validateIdentifier("AAA--1234", opts);
  assert.equal(doubleHyphen.valid, false);
  assert.ok(fields(doubleHyphen).includes("Hyphen"));
  assert.match(combinedErrors(doubleHyphen), /exactly one hyphen/);
});

test("unrecognised input and FCRNs are reported as unsupported", () => {
  const word = validator.validateIdentifier("HELLO", opts);
  assert.equal(word.valid, false);
  assert.equal(word.type, "UNKNOWN");
  assert.match(combinedErrors(word), /not a CIN or an LLPIN/);

  const fcrn = validator.validateIdentifier("F03259", opts);
  assert.equal(fcrn.valid, false);
  assert.equal(fcrn.type, "UNKNOWN");
  assert.match(combinedErrors(fcrn), /FCRN.*not supported/);

  const blank = validator.validateIdentifier("   ", opts);
  assert.equal(blank.valid, false);
  assert.deepEqual(fields(blank), ["Input"]);
});

test("parseInput strips blanks, trims, upper-cases and reports duplicates", () => {
  const raw = [
    "  u74900dl2015ptc282029  ",
    "",
    "AAA-1234",
    "u74900dl2015ptc282029",
    "aaa1234",
    "   ",
    "AAB-5678"
  ].join("\r\n");

  const parsed = validator.parseInput(raw);
  assert.equal(parsed.entries.length, 3);
  assert.equal(parsed.duplicatesRemoved, 2);
  assert.equal(parsed.blankLines, 2);
  assert.equal(parsed.entries[0].cleaned, "U74900DL2015PTC282029");
  assert.equal(parsed.entries[1].cleaned, "AAA-1234");
  assert.equal(parsed.entries[2].cleaned, "AAB-5678");
});

test("parseInput handles empty and whitespace-only input", () => {
  const empty = validator.parseInput("");
  assert.equal(empty.entries.length, 0);
  assert.equal(empty.totalLines, 1);

  const whitespace = validator.parseInput("   \n\t\n  ");
  assert.equal(whitespace.entries.length, 0);
  assert.equal(whitespace.blankLines, 3);
  assert.equal(whitespace.duplicatesRemoved, 0);
});

test("parseInput treats hyphen-less and hyphenated LLPINs as duplicates", () => {
  const parsed = validator.parseInput("AAA1234\nAAA-1234\naaa-1234");
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].cleaned, "AAA1234");
  assert.equal(parsed.duplicatesRemoved, 2);
});

test("large batch: 6,000 unique identifiers validate quickly and correctly", () => {
  const lines = [];
  for (let i = 0; i < 6000; i += 1) {
    const industry = String(i).padStart(5, "0");
    const reg = String(i + 1).padStart(6, "0");
    lines.push(i % 3 === 0 ? "L" + industry + "DL2020PTC" + reg : "U" + industry + "MH2020OPC" + reg);
  }
  for (let i = 0; i < 500; i += 1) {
    lines.push("AA" + String.fromCharCode(65 + (i % 26)) + "-" + String(i).padStart(4, "0"));
  }
  /* 500 LLPINs, some collide with the 6,500 unique values only if series/number repeat — they do not. */
  lines.push("U74900ZZ2015PTC282029", "not-an-id", "aaa-1234");

  const parsed = validator.parseInput(lines.join("\n"));
  assert.equal(parsed.entries.length, 6000 + 500 + 3);

  const started = Date.now();
  const results = parsed.entries.map((entry) => validator.validateIdentifier(entry.raw, opts));
  const elapsed = Date.now() - started;

  /* 6,000 CINs + 500 LLPINs, plus "aaa-1234" which is valid after normalisation. */
  const valid = results.filter((r) => r.valid).length;
  const invalid = results.filter((r) => !r.valid).length;
  assert.equal(valid, 6501);
  assert.equal(invalid, 2);
  assert.ok(elapsed < 3000, "validation of 6,503 identifiers took " + elapsed + "ms");
});

test("CSV export: headers, row count, escaping and line endings", () => {
  const results = [
    {
      serial: 1,
      identifier: "U74900DL2015PTC282029",
      type: "CIN",
      valid: true,
      errors: [],
      notes: [],
      decoded: validator.validateCIN("U74900DL2015PTC282029", YEAR).decoded
    },
    {
      serial: 2,
      identifier: "AAA-1234",
      type: "LLPIN",
      valid: true,
      errors: [],
      notes: ["Hyphen, added automatically"],
      decoded: validator.validateLLPIN("AAA-1234").decoded
    },
    {
      serial: 3,
      identifier: "U74900ZZ2015PTC282029",
      type: "CIN",
      valid: false,
      errors: [
        { field: "State/ROC code", message: 'State/ROC code "ZZ" is not a recognised code, see "docs".' }
      ],
      notes: [],
      decoded: null
    }
  ];

  const out = csv.buildCsv(results);
  assert.ok(out.endsWith("\r\n"));
  assert.equal(out.includes("\uFEFF"), false);
  const rows = out.trimEnd().split("\r\n");
  assert.equal(rows.length, 4);

  const header = rows[0].split(",");
  assert.equal(header.length, csv.HEADERS.length);
  assert.equal(header[0], "Serial No.");
  assert.equal(header[1], "Identifier");
  assert.equal(header[3], "Validation Status");

  const first = rows[1];
  assert.match(first, /^1,U74900DL2015PTC282029,CIN,Valid,Unlisted \(U\),74900,DL/);
  assert.match(first, /Delhi,2015,PTC,Private Limited Company,282029,Not available,Not available,/);

  const second = rows[2];
  assert.ok(second.includes("AAA,1234"));
  assert.ok(second.includes('"Hyphen, added automatically; LLPINs do not encode'));

  const third = rows[3];
  assert.ok(third.includes('"State/ROC code ""ZZ"" is not a recognised code, see ""docs""."'));

  /* Escape helper edge cases */
  assert.equal(csv.escapeCell("plain"), "plain");
  assert.equal(csv.escapeCell("a,b"), '"a,b"');
  assert.equal(csv.escapeCell('a "quote"'), '"a ""quote"""');
  assert.equal(csv.escapeCell("line\nbreak"), '"line\nbreak"');
  assert.equal(csv.buildCsv([]).split("\r\n").filter(Boolean).length, 1);
});

test("CSV filename is timestamped", () => {
  const name = csv.buildFilename(new Date(2026, 11, 31, 9, 5));
  assert.equal(name, "filesure-results-20261231-0905.csv");
});

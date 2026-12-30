/*
 * FileSure — validator.js
 * Pure validation and decoding logic for CINs and LLPINs. No DOM access.
 *
 * Responsibilities:
 *   - cleaning and de-duplicating raw input lines
 *   - deciding whether an identifier is a CIN, an LLPIN or neither
 *   - validating each CIN segment and decoding the fields it carries
 *   - validating LLPIN structure (an LLPIN carries no decodable fields)
 */
(function (global) {
  "use strict";

  const data = global.FileSureData || (typeof require === "function" ? require("./data.js") : null);
  if (!data) {
    throw new Error("FileSure data.js must be loaded before validator.js");
  }

  const { LISTING_STATUS, STATE_CODES, COMPANY_TYPES, MIN_INCORPORATION_YEAR } = data;

  const CIN_LENGTH = 21;

  /* ------------------------------------------------------------------ */
  /* Text helpers                                                        */
  /* ------------------------------------------------------------------ */

  function quoteList(values) {
    return values.map((value) => '"' + value + '"').join(", ");
  }

  function uniqueChars(text) {
    return Array.from(new Set(Array.from(text)));
  }

  function plural(count, singular, pluralForm) {
    return count === 1 ? singular : pluralForm || singular + "s";
  }

  /*
   * Removes every whitespace character (including NBSP and zero-width
   * characters) and upper-cases the result. Lower-case input and accidental
   * spaces are therefore normalised before validation.
   */
  function cleanLine(raw) {
    return String(raw == null ? "" : raw)
      .replace(/[\s\u200B\u2060\uFEFF]+/g, "")
      .toUpperCase();
  }

  /*
   * Key used to detect duplicates. "AAA1234" and "AAA-1234" are the same
   * LLPIN once the missing hyphen is restored, so they share a key.
   */
  function canonicalKey(cleaned) {
    if (/^[A-Z]{3}\d{4}$/.test(cleaned)) {
      return cleaned.slice(0, 3) + "-" + cleaned.slice(3);
    }
    return cleaned;
  }

  /*
   * Splits pasted text into unique, non-empty identifiers.
   * Blank lines are ignored; repeated identifiers keep their first position
   * and are counted in duplicatesRemoved.
   */
  function parseInput(text) {
    const lines = String(text == null ? "" : text).split(/\r\n|\n|\r/);
    const seen = new Set();
    const entries = [];
    let blankLines = 0;
    let duplicatesRemoved = 0;

    for (const line of lines) {
      const cleaned = cleanLine(line);
      if (!cleaned) {
        blankLines += 1;
        continue;
      }
      const key = canonicalKey(cleaned);
      if (seen.has(key)) {
        duplicatesRemoved += 1;
        continue;
      }
      seen.add(key);
      entries.push({ raw: line.trim(), cleaned: cleaned });
    }

    return {
      entries: entries,
      duplicatesRemoved: duplicatesRemoved,
      blankLines: blankLines,
      totalLines: lines.length
    };
  }

  /* ------------------------------------------------------------------ */
  /* Type detection                                                      */
  /* ------------------------------------------------------------------ */

  /*
   * Decides which validator should handle a cleaned identifier.
   *   - Exactly 21 characters, or a truncated/extended CIN-shaped token,
   *     is treated as a CIN attempt so the user gets CIN-specific errors.
   *   - letter(s) + optional hyphen + digits is treated as an LLPIN attempt.
   *   - anything else is UNKNOWN.
   */
  function categorize(cleaned) {
    if (!cleaned) {
      return "UNKNOWN";
    }
    if (cleaned.length === CIN_LENGTH) {
      return "CIN";
    }
    /* FCRN (foreign company) — a different identifier, not a CIN or LLPIN. */
    if (/^F\d{5}$/.test(cleaned)) {
      return "UNKNOWN";
    }
    /* Unmistakably CIN-shaped even when the first letter is wrong. */
    if (/^[A-Z]\d{5}/.test(cleaned)) {
      return "CIN";
    }
    /* Truncated or extended CIN: keep CIN-specific errors. */
    if (
      cleaned.length >= 16 &&
      cleaned.length <= 26 &&
      /\d/.test(cleaned) &&
      /^[A-Z0-9]+$/.test(cleaned)
    ) {
      return "CIN";
    }
    /* Anything that starts with letters and contains a digit is an LLPIN attempt. */
    if (/^[A-Z]/.test(cleaned) && /\d/.test(cleaned)) {
      return "LLPIN";
    }
    return "UNKNOWN";
  }

  /* ------------------------------------------------------------------ */
  /* CIN validation                                                      */
  /* ------------------------------------------------------------------ */

  function failed(input, identifier, type, errors, notes) {
    return {
      input: input,
      identifier: identifier,
      type: type,
      valid: false,
      errors: errors,
      notes: notes || [],
      decoded: null
    };
  }

  /*
   * CIN layout (21 characters):
   *   1       listing status        L (listed) or U (unlisted)
   *   2-6     industry code         five digits (NIC code)
   *   7-8     state / ROC code      two letters, must be a known MCA code
   *   9-12    year of incorporation four digits, 1850..current year
   *   13-15   company type          three letters, must be a known MCA code
   *   16-21   registration number   six digits
   */
  function validateCIN(cleaned, referenceYear) {
    const currentYear = Number.isFinite(referenceYear) ? referenceYear : new Date().getFullYear();
    const errors = [];
    const notes = [];
    const length = cleaned.length;

    if (length !== CIN_LENGTH) {
      errors.push({
        field: "Length",
        message:
          "A CIN must be exactly 21 characters long, but this identifier has " +
          length +
          ". Expected layout: 1 letter (L/U) + 5 digits + 2 letters + 4 digits + 3 letters + 6 digits (e.g. U74900DL2015PTC282029)."
      });
    }

    const badChars = uniqueChars(cleaned.replace(/[A-Z0-9]/g, ""));
    if (badChars.length > 0) {
      errors.push({
        field: "Characters",
        message:
          "Invalid character" + (badChars.length > 1 ? "s" : "") + " found: " + quoteList(badChars) +
          ". A CIN may contain only letters A–Z and digits 0–9."
      });
    }

    /* Segment checks only make sense when the length is right. */
    if (length !== CIN_LENGTH) {
      return failed(cleaned, cleaned, "CIN", errors, notes);
    }

    const listingCode = cleaned.slice(0, 1);
    const industryCode = cleaned.slice(1, 6);
    const stateCode = cleaned.slice(6, 8);
    const yearCode = cleaned.slice(8, 12);
    const typeCode = cleaned.slice(12, 15);
    const registrationNumber = cleaned.slice(15, 21);

    /* 1. Listing status */
    if (!/^[LU]$/.test(listingCode)) {
      errors.push({
        field: "Listing status",
        message:
          'Listing status (character 1) must be "L" for listed or "U" for unlisted; found "' +
          listingCode + '".'
      });
    }

    /* 2. Industry (NIC) code */
    if (!/^\d{5}$/.test(industryCode)) {
      errors.push({
        field: "Industry code",
        message:
          'Industry code (characters 2–6) must be exactly five digits; found "' + industryCode + '".'
      });
    }

    /* 3. State / ROC code */
    if (!/^[A-Z]{2}$/.test(stateCode)) {
      errors.push({
        field: "State/ROC code",
        message:
          'State/ROC code (characters 7–8) must be two letters; found "' + stateCode + '".'
      });
    } else if (!Object.prototype.hasOwnProperty.call(STATE_CODES, stateCode)) {
      errors.push({
        field: "State/ROC code",
        message: 'State/ROC code "' + stateCode + '" (characters 7–8) is not a recognised MCA state or ROC code.'
      });
    }

    /* 4. Year of incorporation */
    if (!/^\d{4}$/.test(yearCode)) {
      errors.push({
        field: "Year of incorporation",
        message:
          'Year of incorporation (characters 9–12) must be four digits; found "' + yearCode + '".'
      });
    } else {
      const year = Number(yearCode);
      if (year > currentYear) {
        errors.push({
          field: "Year of incorporation",
          message:
            "Year of incorporation " + yearCode + " is in the future (the current year is " + currentYear + ")."
        });
      } else if (year < MIN_INCORPORATION_YEAR) {
        errors.push({
          field: "Year of incorporation",
          message:
            "Year of incorporation " + yearCode + " is before " + MIN_INCORPORATION_YEAR +
            "; company registration in India began in 1850, so this year is not plausible."
        });
      }
    }

    /* 5. Company type */
    if (!/^[A-Z]{3}$/.test(typeCode)) {
      errors.push({
        field: "Company type",
        message:
          'Company type (characters 13–15) must be three letters; found "' + typeCode + '".'
      });
    } else if (!Object.prototype.hasOwnProperty.call(COMPANY_TYPES, typeCode)) {
      errors.push({
        field: "Company type",
        message: 'Company type code "' + typeCode + '" (characters 13–15) is not a recognised MCA company type code.'
      });
    }

    /* 6. Registration number */
    if (!/^\d{6}$/.test(registrationNumber)) {
      errors.push({
        field: "Registration number",
        message:
          'Registration number (characters 16–21) must be exactly six digits; found "' +
          registrationNumber + '".'
      });
    }

    if (errors.length > 0) {
      return failed(cleaned, cleaned, "CIN", errors, notes);
    }

    const listingInfo = LISTING_STATUS[listingCode];
    const stateInfo = STATE_CODES[stateCode];
    const typeInfo = COMPANY_TYPES[typeCode];

    if (typeInfo.note) {
      notes.push(typeInfo.note);
    }

    return {
      input: cleaned,
      identifier: cleaned,
      type: "CIN",
      valid: true,
      errors: [],
      notes: notes,
      decoded: {
        listingStatus: {
          code: listingCode,
          label: listingInfo.label,
          description: listingInfo.description
        },
        industryCode: {
          code: industryCode
        },
        state: {
          code: stateCode,
          label: stateInfo.state,
          roc: stateInfo.roc || "",
          note: stateInfo.note || ""
        },
        year: {
          value: Number(yearCode),
          label: yearCode
        },
        companyType: {
          code: typeCode,
          label: typeInfo.label,
          note: typeInfo.note || ""
        },
        registrationNumber: {
          code: registrationNumber
        }
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* LLPIN validation                                                    */
  /* ------------------------------------------------------------------ */

  /*
   * LLPIN layout (canonical display form): three letters, a hyphen, four
   * digits — e.g. AAA-1234. It is a sequential registration identifier and
   * does not encode state, year, industry or company type.
   *
   * A token that is exactly three letters followed by four digits (e.g.
   * "aab1234") gets its missing hyphen inserted automatically and is shown
   * in canonical form.
   */
  function validateLLPIN(cleaned) {
    const errors = [];
    const notes = [];
    let candidate = cleaned;

    if (/^[A-Z]{3}\d{4}$/.test(candidate)) {
      candidate = candidate.slice(0, 3) + "-" + candidate.slice(3);
      notes.push("Hyphen added automatically: MCA displays an LLPIN as three letters, a hyphen and four digits.");
    }

    const badChars = uniqueChars(candidate.replace(/[A-Z0-9-]/g, ""));
    if (badChars.length > 0) {
      errors.push({
        field: "Characters",
        message:
          "Invalid character" + (badChars.length > 1 ? "s" : "") + " found: " + quoteList(badChars) +
          ". An LLPIN may contain only letters A–Z, digits 0–9 and a single hyphen."
      });
    }

    const hyphenCount = (candidate.match(/-/g) || []).length;
    const firstHyphen = candidate.indexOf("-");

    if (hyphenCount === 0) {
      errors.push({
        field: "Hyphen",
        message: "Missing hyphen: an LLPIN is three letters, a hyphen and four digits (e.g. AAA-1234)."
      });
    } else if (hyphenCount > 1) {
      errors.push({
        field: "Hyphen",
        message:
          "An LLPIN has exactly one hyphen, placed after the first three letters; found " +
          hyphenCount + " hyphens."
      });
    } else if (firstHyphen !== 3) {
      errors.push({
        field: "Hyphen",
        message: "The hyphen must come after the first three letters (position 4), as in AAA-1234."
      });
    }

    let letters;
    let digits;
    if (hyphenCount >= 1) {
      letters = candidate.slice(0, firstHyphen);
      digits = candidate.slice(firstHyphen + 1).replace(/-/g, "");
    } else {
      const match = candidate.match(/^([A-Z]*)(.*)$/);
      letters = match[1];
      digits = match[2];
    }

    if (!/^[A-Z]{3}$/.test(letters)) {
      if (letters.length !== 3) {
        errors.push({
          field: "Letters",
          message:
            'The first part of an LLPIN must be exactly three letters (A–Z); found "' +
            letters + '" (' + letters.length + " " + plural(letters.length, "character") + ")."
        });
      } else {
        errors.push({
          field: "Letters",
          message:
            'The first part of an LLPIN must contain only letters A–Z; found "' + letters + '".'
        });
      }
    }

    if (!/^\d{4}$/.test(digits)) {
      if (digits.length === 0) {
        errors.push({
          field: "Digits",
          message: "The last part of an LLPIN must be four digits (0–9), but no digits were found after the hyphen."
        });
      } else if (/^\d+$/.test(digits)) {
        errors.push({
          field: "Digits",
          message:
            'The last part of an LLPIN must be exactly four digits; found "' + digits + '" (' +
            digits.length + " " + plural(digits.length, "digit") + ")."
        });
      } else {
        errors.push({
          field: "Digits",
          message:
            'The last part of an LLPIN must be four digits (0–9); found "' + digits + '".'
        });
      }
    }

    if (errors.length > 0) {
      return failed(cleaned, cleaned, "LLPIN", errors, notes);
    }

    return {
      input: cleaned,
      identifier: letters + "-" + digits,
      type: "LLPIN",
      valid: true,
      errors: [],
      notes: notes,
      decoded: {
        llpin: {
          series: letters,
          number: digits
        },
        notEncoded: ["State / ROC", "Year of incorporation", "Industry", "Company type"]
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Public entry points                                                 */
  /* ------------------------------------------------------------------ */

  /*
   * Validates one raw identifier. options.referenceYear is used for the
   * "year in the future" rule and exists so tests are deterministic.
   */
  function validateIdentifier(rawInput, options) {
    const opts = options || {};
    const cleaned = cleanLine(rawInput);

    if (!cleaned) {
      return failed("", "", "UNKNOWN", [
        { field: "Input", message: "No identifier was provided." }
      ]);
    }

    const type = categorize(cleaned);

    if (type === "CIN") {
      return validateCIN(cleaned, opts.referenceYear);
    }
    if (type === "LLPIN") {
      return validateLLPIN(cleaned);
    }

    let message;
    if (/^F\d{5}$/.test(cleaned)) {
      message =
        '"' + cleaned + '" looks like an FCRN (Foreign Company Registration Number: F followed by five digits). ' +
        "FileSure validates only CINs and LLPINs; FCRNs are not supported.";
    } else {
      message =
        '"' + cleaned + '" is not a CIN or an LLPIN. A CIN is 21 characters (e.g. U74900DL2015PTC282029); ' +
        "an LLPIN is three letters, a hyphen and four digits (e.g. AAA-1234).";
    }

    return failed(cleaned, cleaned, "UNKNOWN", [{ field: "Format", message: message }]);
  }

  const api = {
    CIN_LENGTH: CIN_LENGTH,
    cleanLine: cleanLine,
    canonicalKey: canonicalKey,
    parseInput: parseInput,
    categorize: categorize,
    validateCIN: validateCIN,
    validateLLPIN: validateLLPIN,
    validateIdentifier: validateIdentifier
  };

  global.FileSureValidator = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

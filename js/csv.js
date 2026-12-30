/*
 * FileSure — csv.js
 * Converts validation results into a spreadsheet-friendly CSV string.
 * No DOM access, so it can be unit-tested in Node.
 */
(function (global) {
  "use strict";

  const NOT_AVAILABLE = "Not available";

  const HEADERS = [
    "Serial No.",
    "Identifier",
    "Identifier Type",
    "Validation Status",
    "Listing Status",
    "Industry Code (NIC)",
    "State Code",
    "State / ROC",
    "Year of Incorporation",
    "Company Type Code",
    "Company Type",
    "Registration Number",
    "LLPIN Series",
    "LLPIN Number",
    "Notes",
    "Error Message"
  ];

  /* RFC 4180-style escaping: quote cells that contain commas, quotes or line breaks. */
  function escapeCell(value) {
    const text = value == null ? "" : String(value);
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function describeState(state) {
    let text = state.label;
    if (state.roc) {
      text += " (" + state.roc + ")";
    }
    if (state.note) {
      text += " — " + state.note;
    }
    return text;
  }

  /* Flattens one result into the CSV columns. */
  function toRow(result, index) {
    const empty = {
      listing: NOT_AVAILABLE,
      industry: NOT_AVAILABLE,
      stateCode: NOT_AVAILABLE,
      stateOrRoc: NOT_AVAILABLE,
      year: NOT_AVAILABLE,
      typeCode: NOT_AVAILABLE,
      typeLabel: NOT_AVAILABLE,
      registrationNumber: NOT_AVAILABLE,
      llpinSeries: NOT_AVAILABLE,
      llpinNumber: NOT_AVAILABLE
    };
    let columns = empty;
    let extraNote = "";

    if (result.valid && result.decoded) {
      if (result.type === "CIN") {
        const d = result.decoded;
        columns = {
          listing: d.listingStatus.label + " (" + d.listingStatus.code + ")",
          industry: d.industryCode.code,
          stateCode: d.state.code,
          stateOrRoc: describeState(d.state),
          year: d.year.label,
          typeCode: d.companyType.code,
          typeLabel: d.companyType.label,
          registrationNumber: d.registrationNumber.code,
          llpinSeries: NOT_AVAILABLE,
          llpinNumber: NOT_AVAILABLE
        };
      } else if (result.type === "LLPIN") {
        columns = Object.assign({}, empty, {
          llpinSeries: result.decoded.llpin.series,
          llpinNumber: result.decoded.llpin.number
        });
        extraNote = "LLPINs do not encode state, ROC, year, industry or company type.";
      }
    }

    const notes = (result.notes || []).slice();
    if (extraNote) {
      notes.push(extraNote);
    }

    return [
      result.serial != null ? result.serial : index + 1,
      result.identifier,
      result.type === "UNKNOWN" ? "Unknown" : result.type,
      result.valid ? "Valid" : "Invalid",
      columns.listing,
      columns.industry,
      columns.stateCode,
      columns.stateOrRoc,
      columns.year,
      columns.typeCode,
      columns.typeLabel,
      columns.registrationNumber,
      columns.llpinSeries,
      columns.llpinNumber,
      notes.join("; "),
      (result.errors || []).map((error) => error.message).join("; ")
    ];
  }

  /* Builds the complete CSV document (without a byte-order mark). */
  function buildCsv(results) {
    const lines = [HEADERS.map(escapeCell).join(",")];
    (results || []).forEach((result, index) => {
      lines.push(toRow(result, index).map(escapeCell).join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }

  /* e.g. filesure-results-20261231-1435.csv */
  function buildFilename(date) {
    const d = date instanceof Date ? date : new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp =
      d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes());
    return "filesure-results-" + stamp + ".csv";
  }

  const api = {
    HEADERS: HEADERS,
    escapeCell: escapeCell,
    buildCsv: buildCsv,
    buildFilename: buildFilename
  };

  global.FileSureCSV = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

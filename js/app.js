/*
 * FileSure — app.js
 * UI controller: turns raw textarea input into validated, filterable results.
 * All validation rules live in validator.js; this file only handles state,
 * rendering and browser interactions.
 */
(function () {
  "use strict";

  const data = window.FileSureData;
  const validator = window.FileSureValidator;
  const csv = window.FileSureCSV;

  if (!data || !validator || !csv) {
    throw new Error("FileSure scripts must be loaded in order: data.js, validator.js, csv.js, app.js");
  }

  const STATS_KEY = "filesure.stats.v1";
  const PAGE_SIZE = 50;
  const CHUNK_SIZE = 400;
  const COPY_RESET_MS = 1800;
  const TOAST_MS = 3200;

  const TYPE_LABELS = { CIN: "CIN", LLPIN: "LLPIN", UNKNOWN: "Unrecognised" };
  const TYPE_CLASSES = { CIN: "type-cin", LLPIN: "type-llpin", UNKNOWN: "type-unknown" };

  const els = {
    input: document.getElementById("identifier-input"),
    inputError: document.getElementById("input-error"),
    lineMeter: document.getElementById("line-meter"),
    btnValidate: document.getElementById("btn-validate"),
    btnValidateLabel: document.getElementById("btn-validate-label"),
    btnSample: document.getElementById("btn-sample"),
    btnClear: document.getElementById("btn-clear"),

    statTotal: document.getElementById("stat-total"),
    statBatch: document.getElementById("stat-batch"),
    statValid: document.getElementById("stat-valid"),
    statValidRate: document.getElementById("stat-valid-rate"),
    statInvalid: document.getElementById("stat-invalid"),
    statInvalidNote: document.getElementById("stat-invalid-note"),

    resultsCount: document.getElementById("results-count"),
    btnExport: document.getElementById("btn-export"),
    btnExportLabel: document.getElementById("btn-export-label"),
    toolbar: document.getElementById("toolbar"),
    filterSearch: document.getElementById("filter-search"),
    filterType: document.getElementById("filter-type"),
    filterStatus: document.getElementById("filter-status"),
    btnResetFilters: document.getElementById("btn-reset-filters"),
    notice: document.getElementById("results-notice"),

    loadingState: document.getElementById("loading-state"),
    loadingText: document.getElementById("loading-text"),
    emptyState: document.getElementById("empty-state"),
    filterEmpty: document.getElementById("filter-empty"),
    btnFilterEmptyReset: document.getElementById("btn-filter-empty-reset"),
    tableWrap: document.getElementById("table-wrap"),
    resultsBody: document.getElementById("results-body"),
    pagination: document.getElementById("pagination"),
    pageInfo: document.getElementById("page-info"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),

    refListing: document.getElementById("ref-listing"),
    refTypes: document.getElementById("ref-types"),
    refTypeCount: document.getElementById("ref-type-count"),
    refStates: document.getElementById("ref-states"),
    refStateCount: document.getElementById("ref-state-count"),

    toast: document.getElementById("toast")
  };

  const state = {
    results: [],
    filtered: [],
    filters: { search: "", type: "all", status: "all" },
    page: 1,
    processing: false,
    lastBatch: null,
    stats: { total: 0, valid: 0, invalid: 0 },
    toastTimer: null
  };

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function formatNumber(value) {
    return Number(value || 0).toLocaleString("en-IN");
  }

  function plural(count, singular, pluralForm) {
    return count === 1 ? singular : pluralForm || singular + "s";
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, options) {
    const opts = options || {};
    window.clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.toggle("toast-error", Boolean(opts.error));
    els.toast.classList.add("show");
    state.toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("show");
    }, opts.duration || TOAST_MS);
  }

  /* ------------------------------------------------------------------ */
  /* Cumulative stats (stored locally; failures are non-fatal)           */
  /* ------------------------------------------------------------------ */

  function loadStats() {
    try {
      const raw = window.localStorage.getItem(STATS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const toCount = function (v) {
        return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
      };
      state.stats = {
        total: toCount(parsed.total),
        valid: toCount(parsed.valid),
        invalid: toCount(parsed.invalid)
      };
    } catch (error) {
      state.stats = { total: 0, valid: 0, invalid: 0 };
    }
  }

  function saveStats() {
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(state.stats));
    } catch (error) {
      /* Private mode or storage disabled — counters still work for this session. */
    }
  }

  function renderStats() {
    const stats = state.stats;
    els.statTotal.textContent = formatNumber(stats.total);
    els.statValid.textContent = formatNumber(stats.valid);
    els.statInvalid.textContent = formatNumber(stats.invalid);

    const rate = stats.total > 0 ? Math.round((stats.valid / stats.total) * 100) : 0;
    els.statValidRate.textContent = rate + "% of all checked";

    if (state.lastBatch) {
      const b = state.lastBatch;
      els.statBatch.textContent =
        "Last batch: " + formatNumber(b.count) + " checked · " + formatNumber(b.valid) + " valid · " +
        formatNumber(b.invalid) + " invalid";
    } else {
      els.statBatch.textContent = stats.total > 0 ? "Counts include earlier batches" : "No batch checked yet";
    }

    if (stats.total === 0) {
      els.statInvalidNote.textContent = "Nothing checked yet";
    } else if (stats.invalid === 0) {
      els.statInvalidNote.textContent = "No format errors found";
    } else {
      els.statInvalidNote.textContent = "Need correction";
    }
  }

  /* ------------------------------------------------------------------ */
  /* Input area                                                          */
  /* ------------------------------------------------------------------ */

  function updateLineMeter() {
    const parsed = validator.parseInput(els.input.value);
    let text = formatNumber(parsed.entries.length) + " " + plural(parsed.entries.length, "identifier") + " queued";
    if (parsed.duplicatesRemoved > 0) {
      text += " · " + formatNumber(parsed.duplicatesRemoved) + " " + plural(parsed.duplicatesRemoved, "duplicate") + " ignored";
    }
    els.lineMeter.textContent = text;
  }

  function showInputError(message) {
    els.inputError.textContent = message;
    els.inputError.hidden = false;
    els.input.setAttribute("aria-invalid", "true");
  }

  function hideInputError() {
    els.inputError.hidden = true;
    els.inputError.textContent = "";
    els.input.setAttribute("aria-invalid", "false");
  }

  function setProcessing(busy, count) {
    state.processing = busy;
    els.btnValidate.disabled = busy;
    els.btnSample.disabled = busy;
    els.btnClear.disabled = busy;
    els.btnValidate.classList.toggle("is-loading", busy);
    els.btnValidateLabel.textContent = busy ? "Checking…" : "Validate";
    els.input.readOnly = busy;

    if (busy) {
      const label = formatNumber(count) + " " + plural(count, "identifier");
      els.loadingText.textContent = "Checking " + label + "…";
      els.loadingState.hidden = false;
      els.emptyState.hidden = true;
      els.filterEmpty.hidden = true;
      els.tableWrap.hidden = true;
      els.toolbar.hidden = true;
      els.pagination.hidden = true;
      els.resultsCount.hidden = true;
      els.notice.hidden = true;
      els.btnExport.disabled = true;
      els.resultsBody.innerHTML = "";
    } else {
      els.loadingState.hidden = true;
      els.input.readOnly = false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Filtering                                                           */
  /* ------------------------------------------------------------------ */

  function buildSearchText(result) {
    const parts = [result.identifier, result.type, result.valid ? "valid" : "invalid"];
    /* Error field names are searchable, but not the full messages: those often
       quote example identifiers that would pollute identifier searches. */
    (result.errors || []).forEach(function (error) {
      parts.push(error.field);
    });
    if (result.decoded && result.type === "CIN") {
      const d = result.decoded;
      parts.push(
        d.listingStatus.label, d.listingStatus.code, d.listingStatus.description,
        d.industryCode.code,
        d.state.label, d.state.code, d.state.roc, d.state.note,
        d.year.label,
        d.companyType.label, d.companyType.code,
        d.registrationNumber.code
      );
    }
    if (result.decoded && result.type === "LLPIN") {
      parts.push(result.decoded.llpin.series, result.decoded.llpin.number, "not available");
    }
    return parts.join(" ").toLowerCase();
  }

  function hasActiveFilters() {
    return (
      state.filters.search.trim() !== "" ||
      state.filters.type !== "all" ||
      state.filters.status !== "all"
    );
  }

  function applyFilters() {
    const query = state.filters.search.trim().toLowerCase();
    const type = state.filters.type;
    const status = state.filters.status;

    state.filtered = state.results.filter(function (result) {
      if (type !== "all" && result.type !== type) return false;
      if (status === "valid" && !result.valid) return false;
      if (status === "invalid" && result.valid) return false;
      if (query && result.searchText.indexOf(query) === -1) return false;
      return true;
    });
  }

  function resetFilters(refresh) {
    state.filters = { search: "", type: "all", status: "all" };
    els.filterSearch.value = "";
    els.filterType.value = "all";
    els.filterStatus.value = "all";
    if (refresh) {
      state.page = 1;
      applyFilters();
      renderResults();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rendering results                                                   */
  /* ------------------------------------------------------------------ */

  function renderDecoded(result) {
    if (!result.valid || !result.decoded) {
      return '<span class="muted-dash">Not decoded — fix the errors to see decoded details.</span>';
    }

    if (result.type === "LLPIN") {
      const llp = result.decoded.llpin;
      const notes = (result.notes || []).map(function (note) {
        return '<div class="detail-note">' + escapeHtml(note) + "</div>";
      }).join("");
      return (
        '<dl class="detail-grid">' +
          '<div class="detail-item"><dt>LLPIN series</dt><dd><code>' + escapeHtml(llp.series) + "</code></dd></div>" +
          '<div class="detail-item"><dt>LLPIN number</dt><dd><code>' + escapeHtml(llp.number) + "</code></dd></div>" +
          '<div class="detail-note na">Not available: state / ROC, year of incorporation, industry and company type. ' +
          "An LLPIN is a sequential identifier and does not encode these details.</div>" +
          notes +
        "</dl>"
      );
    }

    const d = result.decoded;
    const stateText =
      escapeHtml(d.state.label) +
      (d.state.roc ? ' <span class="sub">' + escapeHtml(d.state.roc) + "</span>" : "") +
      (d.state.note ? '<span class="sub">' + escapeHtml(d.state.note) + "</span>" : "");
    const notes = (result.notes || []).map(function (note) {
      return '<div class="detail-note">' + escapeHtml(note) + "</div>";
    }).join("");

    return (
      '<dl class="detail-grid">' +
        '<div class="detail-item"><dt>Listing status</dt><dd>' +
          escapeHtml(d.listingStatus.label) + ' <code>' + escapeHtml(d.listingStatus.code) + "</code>" +
          '<span class="sub">' + escapeHtml(d.listingStatus.description) + "</span></dd></div>" +
        '<div class="detail-item"><dt>Industry code (NIC)</dt><dd><code>' + escapeHtml(d.industryCode.code) + "</code>" +
          '<span class="sub">5-digit industry division code</span></dd></div>' +
        '<div class="detail-item"><dt>State / ROC</dt><dd>' + stateText + "</dd></div>" +
        '<div class="detail-item"><dt>Year of incorporation</dt><dd>' + escapeHtml(d.year.label) + "</dd></div>" +
        '<div class="detail-item"><dt>Company type</dt><dd>' + escapeHtml(d.companyType.label) +
          " <code>" + escapeHtml(d.companyType.code) + "</code></dd></div>" +
        '<div class="detail-item"><dt>Registration number</dt><dd><code>' +
          escapeHtml(d.registrationNumber.code) + "</code></dd></div>" +
        notes +
      "</dl>"
    );
  }

  function renderErrors(result) {
    const errors = result.errors || [];
    if (result.valid || errors.length === 0) {
      return '<span class="muted-dash">No errors</span>';
    }
    const items = errors.map(function (error) {
      return (
        '<li><span class="error-field">' + escapeHtml(error.field) + "</span>" +
        escapeHtml(error.message) + "</li>"
      );
    }).join("");
    return '<ul class="error-list">' + items + "</ul>";
  }

  function renderRow(result) {
    const typeLabel = TYPE_LABELS[result.type] || "Unrecognised";
    const typeClass = TYPE_CLASSES[result.type] || "type-unknown";
    const statusLabel = result.valid ? "Valid" : "Invalid";
    const statusClass = result.valid ? "status-valid" : "status-invalid";
    const id = escapeHtml(result.identifier);

    return (
      "<tr>" +
        '<td class="cell-serial" data-label="Serial">' + escapeHtml(result.serial) + "</td>" +
        '<td data-label="Identifier"><span class="identifier">' + id + "</span></td>" +
        '<td data-label="Type"><span class="type-tag ' + typeClass + '">' + typeLabel + "</span></td>" +
        '<td data-label="Status"><span class="status-badge ' + statusClass + '">' + statusLabel + "</span></td>" +
        '<td data-label="Decoded information">' + renderDecoded(result) + "</td>" +
        '<td data-label="Error message">' + renderErrors(result) + "</td>" +
        '<td data-label="Copy"><button type="button" class="copy-btn" data-copy="' + id +
          '" aria-label="Copy ' + id + '">' +
          '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 7V5.6A1.6 1.6 0 0011.4 4H5.6A1.6 1.6 0 004 5.6v5.8A1.6 1.6 0 005.6 13H7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
          "<span>Copy</span></button></td>" +
      "</tr>"
    );
  }

  function renderResults() {
    const total = state.results.length;
    const filteredCount = state.filtered.length;

    /* Nothing has been checked yet (first run or after Clear). */
    if (total === 0) {
      if (!state.processing) {
        els.emptyState.hidden = false;
        els.toolbar.hidden = true;
        els.filterEmpty.hidden = true;
        els.tableWrap.hidden = true;
        els.pagination.hidden = true;
        els.resultsCount.hidden = true;
        els.btnExport.disabled = true;
        els.btnExportLabel.textContent = "Export CSV";
        els.resultsBody.innerHTML = "";
      }
      return;
    }

    els.emptyState.hidden = true;
    els.toolbar.hidden = false;
    els.resultsCount.hidden = false;
    els.btnResetFilters.hidden = !hasActiveFilters();

    if (filteredCount === 0) {
      els.filterEmpty.hidden = false;
      els.tableWrap.hidden = true;
      els.pagination.hidden = true;
      els.resultsBody.innerHTML = "";
      els.resultsCount.textContent = "0 of " + formatNumber(total) + " shown";
      els.btnExport.disabled = true;
      els.btnExportLabel.textContent = "Export CSV (0)";
      return;
    }

    els.filterEmpty.hidden = true;

    const totalPages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const startIndex = (state.page - 1) * PAGE_SIZE;
    const pageRows = state.filtered.slice(startIndex, startIndex + PAGE_SIZE);

    els.resultsBody.innerHTML = pageRows.map(renderRow).join("");
    els.tableWrap.hidden = false;
    els.pagination.hidden = false;
    els.resultsCount.textContent =
      filteredCount === total
        ? formatNumber(total) + " " + plural(total, "result")
        : formatNumber(filteredCount) + " of " + formatNumber(total) + " shown";

    els.pageInfo.textContent =
      "Showing " + formatNumber(startIndex + 1) + "–" + formatNumber(startIndex + pageRows.length) +
      " of " + formatNumber(filteredCount) + " " + plural(filteredCount, "result");
    els.btnPrev.disabled = state.page <= 1;
    els.btnNext.disabled = state.page >= totalPages;

    els.btnExport.disabled = false;
    els.btnExportLabel.textContent = "Export CSV (" + formatNumber(filteredCount) + ")";
  }

  function showBatchNotice(parsed, validCount, invalidCount) {
    const parts = [
      "Checked " + formatNumber(parsed.entries.length) + " unique " +
      plural(parsed.entries.length, "identifier") + ": " + formatNumber(validCount) + " valid, " +
      formatNumber(invalidCount) + " invalid."
    ];
    if (parsed.duplicatesRemoved > 0) {
      parts.push(
        formatNumber(parsed.duplicatesRemoved) + " duplicate " +
        plural(parsed.duplicatesRemoved, "entry", "entries") + " ignored (first occurrence kept)."
      );
    }
    if (parsed.blankLines > 0) {
      parts.push(formatNumber(parsed.blankLines) + " blank " + plural(parsed.blankLines, "line") + " ignored.");
    }
    els.notice.textContent = parts.join(" ");
    els.notice.classList.toggle("notice-warn", parsed.duplicatesRemoved > 0);
    els.notice.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* Validation flow                                                     */
  /* ------------------------------------------------------------------ */

  function handleValidate() {
    if (state.processing) return;

    const parsed = validator.parseInput(els.input.value);

    if (parsed.entries.length === 0) {
      showInputError(
        els.input.value === ""
          ? "Please enter at least one CIN or LLPIN, or select Sample Data to try an example."
          : "No identifiers found — your input contains only blank spaces or empty lines. Paste at least one CIN or LLPIN."
      );
      els.input.focus();
      return;
    }

    hideInputError();
    setProcessing(true, parsed.entries.length);

    const referenceYear = new Date().getFullYear();
    const results = [];
    const entries = parsed.entries;
    let cursor = 0;

    function processChunk() {
      const end = Math.min(cursor + CHUNK_SIZE, entries.length);
      for (; cursor < end; cursor += 1) {
        const result = validator.validateIdentifier(entries[cursor].raw, { referenceYear: referenceYear });
        result.serial = cursor + 1;
        result.searchText = buildSearchText(result);
        results.push(result);
      }

      if (cursor < entries.length) {
        els.loadingText.textContent =
          "Checking " + formatNumber(cursor) + " of " + formatNumber(entries.length) + " identifiers…";
        window.setTimeout(processChunk, 0);
        return;
      }

      finishBatch(results, parsed);
    }

    /* A short pause lets the loading state paint before the first chunk. */
    window.setTimeout(processChunk, entries.length > CHUNK_SIZE ? 20 : 180);
  }

  function finishBatch(results, parsed) {
    let validCount = 0;
    results.forEach(function (result) {
      if (result.valid) validCount += 1;
    });
    const invalidCount = results.length - validCount;

    state.results = results;
    state.lastBatch = {
      count: results.length,
      valid: validCount,
      invalid: invalidCount,
      duplicatesRemoved: parsed.duplicatesRemoved,
      blankLines: parsed.blankLines
    };
    state.stats.total += results.length;
    state.stats.valid += validCount;
    state.stats.invalid += invalidCount;
    saveStats();

    state.page = 1;
    resetFilters(false);
    applyFilters();

    setProcessing(false);
    renderStats();
    showBatchNotice(parsed, validCount, invalidCount);
    renderResults();
  }

  /* ------------------------------------------------------------------ */
  /* Copy & export                                                       */
  /* ------------------------------------------------------------------ */

  function fallbackCopy(text) {
    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.top = "-1000px";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(helper);
    return copied;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        /* Permission denied or unavailable — try the legacy path. */
      }
    }
    return fallbackCopy(text);
  }

  function handleTableClick(event) {
    const button = event.target.closest(".copy-btn");
    if (!button) return;

    const value = button.getAttribute("data-copy") || "";
    copyText(value).then(function (copied) {
      if (!copied) {
        showToast("Could not copy automatically. Select the identifier and copy it manually.", { error: true });
        return;
      }
      button.classList.add("copied");
      const label = button.querySelector("span");
      if (label) label.textContent = "Copied";
      window.setTimeout(function () {
        button.classList.remove("copied");
        if (label) label.textContent = "Copy";
      }, COPY_RESET_MS);
      showToast("Copied " + value + " to clipboard.", { duration: 1900 });
    });
  }

  function exportCsv() {
    const rows = state.filtered;
    if (rows.length === 0) {
      showToast("There are no results to export.", { error: true });
      return;
    }

    try {
      const csvText = csv.buildCsv(rows);
      /* The BOM helps Excel open UTF-8 CSV files correctly. */
      const blob = new Blob(["\uFEFF" + csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = csv.buildFilename(new Date());
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      showToast("Exported " + formatNumber(rows.length) + " " + plural(rows.length, "row") + " to CSV.");
    } catch (error) {
      showToast("CSV export failed in this browser. Please try again.", { error: true });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Button handlers                                                     */
  /* ------------------------------------------------------------------ */

  function handleSample() {
    if (state.processing) return;
    els.input.value = data.SAMPLE_LINES.join("\n");
    hideInputError();
    updateLineMeter();
    els.input.focus();
    showToast("Sample loaded: format examples only — not real MCA registrations.");
  }

  function handleClear() {
    if (state.processing) return;
    els.input.value = "";
    hideInputError();
    updateLineMeter();

    state.results = [];
    state.filtered = [];
    state.lastBatch = null;
    state.page = 1;
    resetFilters(false);

    els.notice.hidden = true;
    els.notice.textContent = "";
    renderStats();
    renderResults();
    els.input.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Reference tables                                                    */
  /* ------------------------------------------------------------------ */

  function renderReference() {
    const listingCodes = Object.keys(data.LISTING_STATUS);
    els.refListing.innerHTML = listingCodes.map(function (code) {
      const info = data.LISTING_STATUS[code];
      return (
        "<li><strong>" + escapeHtml(info.label) + "</strong> <code>" + escapeHtml(code) + "</code> — " +
        escapeHtml(info.description) + ".</li>"
      );
    }).join("");

    const typeCodes = Object.keys(data.COMPANY_TYPES);
    els.refTypeCount.textContent = "(" + typeCodes.length + ")";
    els.refTypes.innerHTML = typeCodes.map(function (code) {
      const info = data.COMPANY_TYPES[code];
      return (
        "<tr><td><code>" + escapeHtml(code) + "</code></td><td>" + escapeHtml(info.label) +
        (info.note ? ' <span class="code-note">' + escapeHtml(info.note) + "</span>" : "") +
        "</td></tr>"
      );
    }).join("");

    const stateCodes = Object.keys(data.STATE_CODES).sort(function (a, b) {
      const stateCompare = data.STATE_CODES[a].state.localeCompare(data.STATE_CODES[b].state);
      return stateCompare !== 0 ? stateCompare : a.localeCompare(b);
    });
    els.refStateCount.textContent = "(" + stateCodes.length + ")";
    els.refStates.innerHTML = stateCodes.map(function (code) {
      const info = data.STATE_CODES[code];
      const details = [];
      if (info.roc) details.push(info.roc);
      if (info.note) details.push(info.note);
      return (
        "<tr><td><code>" + escapeHtml(code) + "</code></td><td>" + escapeHtml(info.state) + "</td><td>" +
        (details.length ? escapeHtml(details.join(" · ")) : '<span class="muted-dash">—</span>') +
        "</td></tr>"
      );
    }).join("");
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                              */
  /* ------------------------------------------------------------------ */

  function bindEvents() {
    els.input.addEventListener("input", function () {
      if (!els.inputError.hidden) hideInputError();
      updateLineMeter();
    });

    els.input.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        handleValidate();
      }
    });

    els.btnValidate.addEventListener("click", handleValidate);
    els.btnSample.addEventListener("click", handleSample);
    els.btnClear.addEventListener("click", handleClear);

    els.filterSearch.addEventListener("input", function () {
      state.filters.search = els.filterSearch.value;
      state.page = 1;
      applyFilters();
      renderResults();
    });

    els.filterType.addEventListener("change", function () {
      state.filters.type = els.filterType.value;
      state.page = 1;
      applyFilters();
      renderResults();
    });

    els.filterStatus.addEventListener("change", function () {
      state.filters.status = els.filterStatus.value;
      state.page = 1;
      applyFilters();
      renderResults();
    });

    els.btnResetFilters.addEventListener("click", function () {
      resetFilters(true);
    });
    els.btnFilterEmptyReset.addEventListener("click", function () {
      resetFilters(true);
    });

    els.btnPrev.addEventListener("click", function () {
      if (state.page > 1) {
        state.page -= 1;
        renderResults();
      }
    });
    els.btnNext.addEventListener("click", function () {
      const totalPages = Math.max(1, Math.ceil(state.filtered.length / PAGE_SIZE));
      if (state.page < totalPages) {
        state.page += 1;
        renderResults();
      }
    });

    els.resultsBody.addEventListener("click", handleTableClick);
    els.btnExport.addEventListener("click", exportCsv);
  }

  function init() {
    loadStats();
    renderReference();
    updateLineMeter();
    renderStats();
    renderResults();
    bindEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

# FileSure — AI-assisted build notes

Date: 31 December 2026

These notes summarise the session that produced FileSure. They are written for a future maintainer who needs to know where the rules came from and what remains uncertain.

## 1. Brief

Build a complete static web app called **FileSure – CIN & LLPIN Checker** using only HTML5, CSS3 and vanilla JavaScript. It had to validate bulk CIN/LLPIN input, decode CIN fields, show clear per-identifier errors, provide search/filter/copy/CSV export, work on mobile, and never imply that a format-valid identifier is a registered entity. The app had to be deployable to GitHub Pages or Netlify and documented in a README.

## 2. Research done before coding

Direct use of some web services was blocked or rate-limited (MCA site returned 403, several search engines blocked automated requests, the web-search tool was unavailable), so research relied on directly fetchable sources:

1. **MCA “List of Companies 2014”** — official PDF retrieved from an Internet Archive snapshot. A custom Node parser extracted 69,860 CIN rows from the PDF content streams. These rows were tallied by listing letter, state/ROC code and company-type code.
2. **Companies Act 2013 references** — CIN definition and display obligation (Sections 7(3), 12(3)(c)) from public legal references.
3. **Live MCA-record mirrors** — `companies.dubleu.co` and `zaubacorp.com` were used to spot-check recent CINs and to read the registered ROC from company pages. This confirmed newer codes and real-record examples.
4. **Secondary guides** — TaxGuru, CS Pratik, IncorpX, Refogo, companysregistration.com, dev.to analysis and Wikipedia were used for the CIN/LLPIN structural rules and as corroboration where primary records were missing.

Key findings:

- **CIN** is 21 alphanumeric characters: listing letter (`L`/`U`), five-digit industry code, two-letter state/ROC code, four-digit year, three-letter company type, six-digit registration number.
- **LLPIN** is `AAA-1234`: three letters, a hyphen, four digits. It encodes no state, year, industry or company type.
- The 2014 MCA sample confirmed `PTC`, `PLC`, `OPC`, `NPL`, `FTC`, `SGC`, `GOI`, `ULT`, `GAT`, `FLC`, and one `SFC` record.
- Live 2026 records confirmed newer ROC-specific codes (`PN`, `MR`, `ME`, `TZ`, `DC`, `UW`, `WR`, `LH`) and the types `GAP`, `FLC`, `ULL`; they also showed `OD`, `TS` and `UT` replacing or coexisting with `OR`, `TG` and `UR`.
- `CG` (sometimes listed for Chhattisgarh in unofficial guides) did not appear in MCA data; MCA records use `CT`.
- `SK` for Sikkim was consistently documented in guides but was **not** independently confirmed against a live record in this session.
- The single `SFC` record (`U72900PN2014SFC151895`) has no confirmed expansion, so it is accepted with an explicit “Unverified legacy code” note.

## 3. Implementation decisions

- **Four scripts with one job each:** `data.js` (tables), `validator.js` (pure rules), `csv.js` (export formatting), `app.js` (DOM and state). Both `validator.js` and `csv.js` work in Node so tests do not need a browser or DOM shim.
- **Clean then classify:** all whitespace (including zero-width characters) is stripped and input is upper-cased. Type detection then routes tokens to the CIN validator, the LLPIN validator or an “unrecognised” result (with a special message for FCRNs).
- **Collect all errors:** for a 21-character CIN, every segment is checked independently so users see all problems at once. Wrong-length CINs report only length and character issues.
- **Strict code tables:** unknown two-letter state codes and unknown three-letter company types are rejected with exact messages. Legacy codes (`OR`, `TG`, `UR`) and ROC-specific codes are accepted and labelled.
- **Year range 1850–current year:** the lower bound is a plausibility heuristic; the upper bound uses the runtime year and can be injected in tests.
- **LLPIN auto-hyphen:** three letters followed by four digits without a hyphen is repaired and flagged in a note instead of being rejected, because users often paste LLPINs without the hyphen.
- **Deduplicate before checking:** duplicates are collapsed using a canonical key (`AAA1234` ≡ `AAA-1234`), first occurrence kept, with a visible batch notice.
- **Cumulative dashboard counters** persist in `localStorage` (`filesure.stats.v1`). The results table always shows only the latest batch.
- **Pagination and chunking:** 50 rows per rendered page, validation in chunks of 400 with a loading/progress state so very large pastes do not freeze rendering abruptly.
- **Sample data is fabricated** and labelled as format examples in the toast, the README and the build notes; real CINs are used only in tests and documentation as verified-format fixtures.
- **UI:** light dashboard with navy primary colour, green valid and red invalid badges, inline SVG icons, no external fonts or assets. On narrow screens the results table reflows into cards with labels.

## 4. Verification performed

- **Unit tests:** `node --test tests/` → 22 tests, 22 passing. Covers valid/invalid CIN and LLPIN examples, every code in both tables, legacy aliases, normalisation, duplicates, blank input, multiple errors, CSV escaping, and a 6,503-identifier batch.
- **Headless Chrome E2E checks:** 98 checks, all passing. Covered initial/empty/whitespace states, Sample Data counts, decoding cells, clipboard copy and read-back, filters/search/no-match state, CSV downloads with BOM, counter persistence and Clear behaviour, pagination (120 rows), a 2,500-row batch, mobile layout and tap interactions, console errors and basic accessibility attributes.
- **Bugs found and fixed during testing:**
  - `F03259` (an FCRN) was initially classified as a CIN-shaped token; the FCRN check was moved ahead of generic CIN-shape detection.
  - Whitespace-only input showed the “Please enter…” message instead of “No identifiers found…” because of a `trim()` check; changed to test the raw value.
  - Searching `aaa-1234` matched invalid rows whose error messages quoted `AAA-1234` as an example; error field names remain searchable but full error text is no longer indexed.
  - Mobile card rows stretched badges and the copy button; added `justify-self: start`, and made the two-row mobile header non-sticky so it does not consume screen space.

## 5. Open items / caveats for maintainers

- If MCA publishes an official CIN code master or a NIC description table, replace/extend `js/data.js` and re-run `node --test tests/`.
- Re-verify `SK` and `SFC` when a reliable primary record is available.
- Watch for new ROC codes; when one is confirmed from a real CIN, add it to `STATE_CODES` with its state and ROC label, add a test, and update the README table.
- The E2E script was kept outside the repository because it depended on a local Chrome install and `puppeteer-core`; it can be re-created from the scenarios listed in the README’s Testing section.
- Counter persistence is intentionally minimal; if a “reset counters” control is ever added, keep it clearly separate from **Clear** (which only clears the workspace).

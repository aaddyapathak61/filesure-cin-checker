# FileSure — CIN & LLPIN Checker

FileSure is a free, offline-friendly web app that **validates and decodes Indian Corporate Identification Numbers (CINs) and LLP Identification Numbers (LLPINs) in bulk**. Paste a list, click **Validate**, and get a per-identifier verdict, a breakdown of every CIN segment, and a precise explanation of what is wrong with any identifier that does not fit the official structure.

It is built with plain **HTML5, CSS3 and vanilla JavaScript** — no frameworks, no backend, no build step, no tracking, and no network calls. Everything runs in the browser.

> **Important:** FileSure performs **format validation only**. A “Valid” result means the identifier is structurally correct and uses recognised codes. It does **not** prove that a company or LLP exists, was incorporated, is registered with the Ministry of Corporate Affairs (MCA), or is currently active. Always confirm an identifier on the official MCA portal before relying on it.

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Run locally](#run-locally)
4. [How to use it](#how-to-use-it)
5. [Input normalisation](#input-normalisation)
6. [Validation rules](#validation-rules)
7. [Decoding logic](#decoding-logic)
8. [Code reference](#code-reference)
9. [Research sources and verification](#research-sources-and-verification)
10. [Limitations and known gaps](#limitations-and-known-gaps)
11. [Testing](#testing)
12. [Deployment](#deployment)
13. [Project structure](#project-structure)
14. [Privacy and browser support](#privacy-and-browser-support)

---

## Features

- **Bulk checking** — paste any number of CINs and LLPINs, one per line. Mixed lists are supported.
- **Forgiving input** — lowercase, leading/trailing spaces, accidental spaces inside a CIN and blank lines are cleaned automatically. A hyphen-less LLPIN such as `aab1234` is restored to `AAB-1234`.
- **Detailed validation** — checks length, character set, listing status, industry code, state/ROC code, incorporation year, company type and registration number in one pass, and lists **all** problems instead of stopping at the first one.
- **CIN decoding** — lists the listing status, NIC industry code, state/Union Territory (and ROC where applicable), year of incorporation, company type and registration number.
- **Honest LLPIN handling** — an LLPIN encodes only a sequential series and number; state, year, industry and company type are explicitly reported as **Not available**.
- **Dashboard counters** — total identifiers checked, valid count and invalid count, with a breakdown of the last batch.
- **Filter, search and paginate** — filter by status (valid/invalid) and type (CIN/LLPIN/unrecognised), or search by identifier, state, company type or error field.
- **Per-row copy** — copy any identifier to the clipboard with visual and screen-reader feedback.
- **CSV export** — export the rows currently shown by the filters, with proper quoting/escaping and an Excel-friendly UTF-8 BOM.
- **Loading, empty and no-match states** — including chunked processing with progress for large batches.
- **Code reference** — the built-in reference section documents every state/ROC code, company-type code and listing code the app accepts.
- **Responsive and accessible** — keyboard-operable, labelled form controls, visible focus rings, `aria-live` status messages, and a card layout for results on small screens.
- **No dependencies** — works offline, including directly from a `file://` URL.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Markup | Semantic HTML5 (`index.html`) |
| Styling | Hand-written CSS3 with custom properties, Grid/Flexbox, responsive breakpoints (`style.css`) |
| Logic | Vanilla JavaScript (ES2017+, classic scripts, no modules or bundler) |
| Persistence | `localStorage` for cumulative counters only (optional; failures are ignored) |
| Tests | Node.js built-in test runner (`node:test`, `node:assert/strict`), no external packages |
| Hosting | Any static host — GitHub Pages, Netlify, Cloudflare Pages, `file://` |

No runtime dependencies, no external fonts, no CDN assets, no analytics, no cookies.

---

## Run locally

**Option 1 — double-click.** Open `index.html` in a modern browser. That is all.

**Option 2 — tiny local server** (recommended for clipboard permissions, which need a secure context such as `http://localhost`):

```bash
# Python 3
python -m http.server 8080

# or Node.js (no install needed)
npx serve .
```

Then visit `http://localhost:8080`.

**Run the unit tests** (Node.js 18 or newer):

```bash
node --test tests/
```

There is nothing to install or build.

---

## How to use it

1. Paste identifiers into the text area, **one per line**. Mixed CINs and LLPINs are fine.
2. Click **Validate** (or press `Ctrl+Enter` / `⌘+Enter`).
3. Review the results table. Each row shows the serial number, normalised identifier, type, status, decoded information and every error found.
4. Use the toolbar to search or filter, **Copy** a row’s identifier, and **Export CSV** to download the rows currently visible after filters (all pages of the filtered set).
5. **Sample Data** loads a 23-line demonstration batch (**format examples invented for the demo — not real MCA registrations**).
6. **Clear** empties the text area and the current results. The cumulative dashboard counters are intentionally kept (see [Limitations](#limitations-and-known-gaps)).

**What the dashboard shows**

- **Total identifiers checked / Valid format / Invalid format** are cumulative for this browser, persisted in `localStorage` under `filesure.stats.v1`. The card sub-text shows the most recent batch.
- To reset the counters, clear this site’s browser storage (or run `localStorage.removeItem("filesure.stats.v1")` in the console and reload).
- The results table always reflects only the **latest batch**, after filters.

---

## Input normalisation

Raw input is processed line by line (`\r\n`, `\n` or `\r`):

1. Every whitespace character is removed — spaces, tabs, non-breaking spaces and zero-width characters (`U+200B`, `U+2060`, `U+FEFF`).
2. The text is upper-cased.
3. Lines that end up empty are counted as blank lines and ignored.
4. Duplicates are removed using a canonical key. For example, `AAA1234`, `AAA-1234` and `aaa-1234` are treated as the same LLPIN; the first occurrence and its position are kept. Duplicate lines are reported in the batch summary.

**Type detection** then classifies each cleaned token:

| Shape after cleaning | Treated as |
| --- | --- |
| Exactly 21 characters | CIN |
| Starts with any letter followed by five digits (e.g. `U74900…`, or a wrong first letter such as `X74900…`) | CIN |
| 16–26 alphanumeric characters containing a digit (truncated or extended CIN) | CIN |
| Exactly `F` + five digits (e.g. `F03259`) | Unrecognised — reported as an FCRN (foreign company), not a CIN/LLPIN |
| Starts with a letter and contains a digit | LLPIN |
| Anything else | Unrecognised |

---

## Validation rules

### CIN — 21 characters

```
U 74900 DL 2015 PTC 282029
│ │     │  │    │   └─ characters 16–21  registration number (6 digits)
│ │     │  │    └───── characters 13–15  company type code (3 letters)
│ │     │  └────────── characters 9–12   year of incorporation (4 digits)
│ │     └───────────── characters 7–8    state / ROC code (2 letters)
│ └─────────────────── characters 2–6    industry code, NIC (5 digits)
└───────────────────── character 1      listing status: L = listed, U = unlisted
```

| Check | Rule | Example error |
| --- | --- | --- |
| Length | Exactly 21 characters after cleaning | `A CIN must be exactly 21 characters long, but this identifier has 20. …` |
| Characters | Only `A–Z` and `0–9` | `Invalid character found: "#". A CIN may contain only letters A–Z and digits 0–9.` |
| Listing status | Character 1 is `L` or `U` | `Listing status (character 1) must be "L" for listed or "U" for unlisted; found "X".` |
| Industry code | Characters 2–6 are five digits | `Industry code (characters 2–6) must be exactly five digits; found "74A00".` |
| State / ROC code | Characters 7–8 are two letters **and** a recognised MCA code (see [reference](#state--roc-codes-47-codes)) | `State/ROC code "ZZ" (characters 7–8) is not a recognised MCA state or ROC code.` |
| Year | Characters 9–12 are four digits, between **1850** and the current calendar year | `Year of incorporation 2099 is in the future (the current year is 2026).` / `… before 1850; company registration in India began in 1850 …` |
| Company type | Characters 13–15 are three letters **and** a recognised code (see [reference](#company-type-codes-13-codes)) | `Company type code "XYZ" (characters 13–15) is not a recognised MCA company type code.` |
| Registration number | Characters 16–21 are six digits | `Registration number (characters 16–21) must be exactly six digits; found "28202A".` |

Notes:

- If the length is wrong, only length and character-set problems are reported; segment-level errors are skipped because the positions would be meaningless.
- Otherwise **all** segment errors are collected and shown together.
- The upper year bound uses the runtime year (`new Date().getFullYear()`); tests inject a fixed `referenceYear` for determinism.
- 1850 is used as a plausibility floor because company registration in India dates from 1850; it is not a claim that every 1850-era company carried a CIN.

### LLPIN — `AAA-1234`

Canonical display form: **three letters, a hyphen, four digits** (seven alphanumeric characters plus the hyphen).

| Check | Rule | Example error |
| --- | --- | --- |
| Auto-repair | `^[A-Z]{3}\d{4}$` after cleaning (e.g. `aab 1234` → `AAB1234`) gets its hyphen inserted and is shown as `AAB-1234`, with a note | `Hyphen added automatically: MCA displays an LLPIN as three letters, a hyphen and four digits.` |
| Characters | Only `A–Z`, `0–9` and a hyphen | `Invalid character found: "_". An LLPIN may contain only letters A–Z, digits 0–9 and a single hyphen.` |
| Hyphen | Exactly one, after the first three characters | `Missing hyphen: an LLPIN is three letters, a hyphen and four digits (e.g. AAA-1234).` / `An LLPIN has exactly one hyphen, placed after the first three letters; found 2 hyphens.` / `The hyphen must come after the first three letters (position 4), as in AAA-1234.` |
| Letters | First segment is exactly three letters `A–Z` | `The first part of an LLPIN must be exactly three letters (A–Z); found "AAAA" (4 characters).` / `… must contain only letters A–Z; found "AA1".` |
| Digits | Last segment is exactly four digits `0–9` | `The last part of an LLPIN must be exactly four digits; found "123" (3 digits).` / `… must be four digits (0–9); found "12X4".` |

### Unrecognised input

- Empty input shows an inline message and does not clear previous results.
- Input containing only blank spaces/lines shows a different message.
- `F03259`-style tokens are identified as FCRNs (foreign company registration numbers) and reported as unsupported.
- Other tokens receive: `"…" is not a CIN or an LLPIN. A CIN is 21 characters (e.g. …); an LLPIN is three letters, a hyphen and four digits (e.g. AAA-1234).`

---

## Decoding logic

### Valid CIN

| Output field | Source | Notes |
| --- | --- | --- |
| Listing status | Character 1 | `L` = Listed — “Listed on a recognised stock exchange in India”; `U` = Unlisted — “Not listed on a stock exchange”. |
| Industry code (NIC) | Characters 2–6 | The five-digit code is shown as-is. **No industry description is looked up** (see limitations). |
| State / ROC | Characters 7–8 | State or Union Territory name, plus the ROC name when the code is ROC-specific (e.g. `PN` → Maharashtra, RoC Pune). Legacy codes carry a note pointing to the newer code. |
| Year of incorporation | Characters 9–12 | Shown as a four-digit year. |
| Company type | Characters 13–15 | Full label from the company-type table plus the code. |
| Registration number | Characters 16–21 | Shown as-is, including leading zeros. |

### Valid LLPIN

| Output field | Source |
| --- | --- |
| LLPIN series | First three letters |
| LLPIN number | Last four digits |
| State / ROC, Year of incorporation, Industry, Company type | **Not available** — an LLPIN is a sequential identifier and does not encode these details |

### Invalid identifiers

No decoding is attempted. The table shows **“Not decoded — fix the errors to see decoded details.”** alongside the full error list so a partially correct identifier is never presented as if its decoded fields were trustworthy.

---

## Code reference

### Listing status (1 character)

| Code | Meaning |
| --- | --- |
| `L` | Listed on a recognised stock exchange in India |
| `U` | Unlisted |

### Company type codes (13 codes)

| Code | Label used by FileSure | Evidence / note |
| --- | --- | --- |
| `PTC` | Private Limited Company | MCA 2014 list (64,864 records); live records |
| `PLC` | Public Limited Company | MCA 2014 list (1,779 records); live records |
| `OPC` | One Person Company | MCA 2014 list (1,401 records); live records |
| `NPL` | Not-for-Profit Company (Section 8) | MCA 2014 list (989 records; includes older Section 25 companies); live records |
| `FTC` | Subsidiary of a Foreign Company | MCA 2014 list (726 records) |
| `SGC` | State Government Company | MCA 2014 list (38 records); e.g. `U14220TG2014SGC095923` |
| `GOI` | Government of India Company | MCA 2014 list (20 records); e.g. `U27100KA2014GOI077968` |
| `ULT` | Private Company with Unlimited Liability | MCA 2014 list (19 records); e.g. `U22190DL2014ULT270974` |
| `GAT` | General Association (Private) | MCA 2014 list (22 records); e.g. `U92410GJ2014GAT078584` |
| `FLC` | Financial Lease Company (public limited) | MCA 2014 list (1 record); current records include `U59130DL2026FLC467314`; full form taken from secondary guides |
| `GAP` | General Association (Public) | Not in the 2014 sample; current records include `U82300GJ2026GAP178994` and `U93120WB2024GAP273440` |
| `ULL` | Public Company with Unlimited Liability | Not in the 2014 sample; listed as an active category in MCA-record mirrors and secondary guides |
| `SFC` | **Unverified legacy code** | Appears once in MCA’s 2014 list (`U72900PN2014SFC151895`). Full form not confirmed; accepted with an on-screen note. |

### State & ROC codes (47 codes)

Sorted alphabetically by state/UT name. “ROC-specific” codes are used by certain Registrar of Companies offices in place of the state’s usual code.

| State / Union Territory | Codes | Notes |
| --- | --- | --- |
| Andaman and Nicobar Islands | `AN` | |
| Andhra Pradesh | `AP` | |
| Arunachal Pradesh | `AR` | |
| Assam | `AS` | |
| Bihar | `BR` | |
| Chandigarh | `CH` | |
| Chhattisgarh | `CT` | MCA records use `CT`; **`CG` is not accepted** (it appears in some unofficial guides but was not found in MCA data) |
| Dadra and Nagar Haveli | `DN` | |
| Daman and Diu | `DD` | Separate code still used in recent registrations |
| Delhi | `DL`, `DC` | `DC` = RoC Delhi II |
| Goa | `GA` | |
| Gujarat | `GJ` | |
| Haryana | `HR` | |
| Himachal Pradesh | `HP` | |
| Jammu and Kashmir | `JK` | |
| Jharkhand | `JH` | |
| Karnataka | `KA` | |
| Kerala | `KL` | |
| Ladakh | `LH` | Recent records show RoC Jammu |
| Lakshadweep | `LD` | |
| Madhya Pradesh | `MP` | |
| Maharashtra | `MH`, `PN`, `MR`, `ME` | `PN` = RoC Pune; `MR` = RoC Mumbai II; `ME` = RoC Nagpur |
| Manipur | `MN` | |
| Meghalaya | `ML` | |
| Mizoram | `MZ` | |
| Nagaland | `NL` | |
| Odisha | `OD`, `OR` | `OR` = earlier code seen in older CINs; newer records use `OD` |
| Puducherry | `PY` | |
| Punjab | `PB` | |
| Rajasthan | `RJ` | |
| Sikkim | `SK` | **Not independently confirmed** against a live record during research; included because it is listed consistently in every guide consulted |
| Tamil Nadu | `TN`, `TZ` | `TZ` = RoC Coimbatore |
| Telangana | `TS`, `TG` | `TG` = earlier code (many existing CINs); newer records use `TS` |
| Tripura | `TR` | |
| Uttar Pradesh | `UP`, `UW` | `UW` = RoC Uttar Pradesh II |
| Uttarakhand | `UT`, `UR` | `UR` = earlier code; newer records use `UT` |
| West Bengal | `WB`, `WR` | `WR` = RoC Kolkata II |

If MCA introduces a new ROC code that is not in this table, FileSure will reject it as an unsupported code — see [Limitations](#limitations-and-known-gaps).

---

## Research sources and verification

The project started with desk research. No code mapping was invented: every entry below was checked against at least one primary record (an official MCA list or a live MCA-record mirror) or, where no record could be obtained, flagged in the table above.

**Primary evidence**

- **MCA “List of Companies 2014”** (official PDF, archived copy retrieved via the Internet Archive). A parser extracted **69,860 CIN rows** from the file, which were used to measure which listing, state and company-type codes actually occur in MCA records. This is the source of the record counts in the company-type table and of the legacy codes (`OR`, `TG`, `UR`, `CT`, `GAT`, `ULT`, `GOI`, `SGC`, `FLC`, `SFC`).
- **Companies Act 2013** — Section 7(3) and Section 12(3)(c) require companies to display their Corporate Identity Number (CIN) on official documents. MCA allotment of CIN is the basis of the 21-character structure.

**Live MCA-record mirrors used for spot checks (2026)**

- `companies.dubleu.co` — search and company pages reproduced the registered ROC for recent CINs, which confirmed the newer ROC-specific codes `PN`, `MR`, `ME`, `TZ`, `DC`, `UW`, `WR`, `LH` and the type codes `GAP`, `FLC`, `ULL`. It also showed the `CT`, `OD`, `TS`, `UT` codes in current records.
- `zaubacorp.com` — company pages confirmed sample CINs (for example Dr. Reddy’s Laboratories, `L85195TG1984PLC004507`) and LLPINs (for example `AAZ-3661` displayed as “LLPIN: AAZ-3661” on an LLP page). State listing pages for Ladakh, Odisha, Telangana, Uttarakhand, Maharashtra and Tamil Nadu showed the `LH`, `OD`/`OR`, `TG`, `UR`/`UT`, `MH`/`PN` and `TN`/`TZ` codes in real records.

**Secondary sources (guides and references)**

- TaxGuru — “Understanding Corporate Identification Number (CIN)” (full company-type abbreviation list).
- CS Pratik — “State Codes & CIN Format”.
- IncorpX — CIN and LLPIN format explainers (LLPIN format, Section 21 display obligation).
- Refogo — LLPIN format glossary (three letters + hyphen + four digits; issued at incorporation via Form FiLLiP).
- companysregistration.com — state-code alias analysis.
- dev.to data analysis of October 2026 registrations — frequency of new ROC-specific codes.
- Wikipedia — “Corporate Identification Number” (structure overview).
- MCA “Find CIN” and “Find LLPIN” service pages — used only to confirm the official terminology and the existence of the lookup services; the direct MCA site blocked automated fetches (HTTP 403), and archived copies of the pages are dynamic search forms. The app does **not** call these services.

**Sample identifiers in the app and tests**

- Real identifiers appear only as **test fixtures** to prove the validator accepts and decodes genuine MCA record formats; they are not claims about the current status of those entities.
- The **Sample Data** button uses a deliberately **fabricated** batch. None of those identifiers should be treated as a real registration.
- The examples in error messages (`U74900DL2015PTC282029`, `AAA-1234`) are illustrative format examples.

---

## Limitations and known gaps

1. **No existence or status check.** FileSure never contacts MCA. “Valid” = format valid only. It cannot tell whether a CIN or LLPIN has actually been allotted, whether the entity is active/struck off, or whether its details are current. Use MCA’s official “Find CIN” / “Find LLPIN” services for that.
2. **No single official code table was retrievable.** MCA does not publish an easily machine-readable consolidated table of CIN state/type codes that could be fetched in this environment. The tables were compiled from the official 2014 company list and live record mirrors plus guides. MCA can add or rename ROC codes at any time; unknown codes are rejected rather than guessed.
3. **`SFC` is unverified.** It occurs once in the official 2014 list, so it is accepted, but its expansion is not confirmed. The app shows it as “Unverified legacy code” with a note.
4. **Sikkim `SK` was not independently confirmed** against a live record during research. It is included because it is documented consistently; no other code for Sikkim was found.
5. **Company-type labels are working labels**, not guaranteed verbatim MCA descriptions. `FLC` is shown as “Financial Lease Company (public limited)” following secondary guides; `GAP`/`GAT` use “General Association (Public/Private)”; `NPL` combines Section 8 and older Section 25 not-for-profit companies.
6. **NIC industry codes are not described.** The five-digit NIC code is validated for shape and displayed as a number. No NIC description table is bundled, to avoid publishing unverified mappings.
7. **Year bounds are heuristic.** Years before 1850 and future years are rejected as implausible. Mid-19th-century records are rare, and the CIN structure itself only came into use in the modern MCA era.
8. **LLPIN format relies on secondary sources plus real-record checks.** The official MCA Find LLPIN page could not be fetched directly. Real LLP pages confirm the `AAA-0000` style, and guides agree on the 3-letter + 4-digit structure. LLPINs are sequential and carry no geographic or date information; FileSure does not attempt to infer any.
9. **Hyphen-less LLPINs are auto-corrected** (e.g. `aab1234` → `AAB-1234`) with a visible note rather than rejected. If you need strict hyphen enforcement, treat that note as a warning.
10. **Duplicates are silently collapsed in the results table** (first occurrence kept) and reported in the batch summary. A duplicated line is therefore not listed as a separate row or counted twice.
11. **Search scope.** Search matches the normalised identifier, type, valid/invalid status, decoded labels and codes, and error *field names* — not the full text of error messages (which contain example identifiers that would create false matches).
12. **CSV exports the filtered view.** If filters are active, only matching rows are exported; the button label shows how many rows will be written. The CSV contains a UTF-8 BOM for Excel compatibility.
13. **Cumulative counters persist in `localStorage`** and survive **Clear** and page reloads. Clearing browser storage resets them; this is documented in the UI sub-text.
14. **Large batches.** Validation runs synchronously in chunks of 400 with progress text; rendering is paginated at 50 rows per page. Very large inputs (tens of thousands of lines) will still depend on device memory and speed.
15. **Not affiliated with MCA.** FileSure is an independent utility. It does not provide legal or compliance advice.

---

## Testing

### Automated unit tests

`tests/validator.test.js` uses only `node:test` and `node:assert/strict`.

```bash
node --test tests/
```

Current result: **22 tests, 22 passing** (0 failures).

Coverage includes:

- Data-table integrity (code shapes, names, listing codes).
- Real-world valid CINs across listed/unlisted, government, OPC, general association and newer ROC codes, with full decoding assertions.
- Every state/ROC code and every company-type code accepted.
- Legacy alias notes (`OR`/`OD`, `TG`/`TS`, `UR`/`UT`) and the unverified `SFC` note.
- Lowercase, surrounding spaces, internal spaces and zero-width characters.
- CIN errors: wrong length (short/long), invalid characters quoted by the error, listing status, unsupported state (`ZZ`), rejected `CG`, future year, year before 1850, non-digit year, unsupported company type, non-digit registration number, and **multiple errors collected in one pass**.
- LLPIN: valid forms, zero-padded numbers, leading/trailing spaces and lowercase, hyphen auto-insertion, missing/extra/misplaced hyphens, letter-group and digit-group errors, invalid characters.
- Unrecognised tokens, FCRN detection and blank input.
- `parseInput`: CRLF and LF line endings, blank lines, duplicates (including `AAA1234` ≈ `AAA-1234` ≈ `aaa-1234`), empty and whitespace-only input.
- Large batch: 6,503 identifiers (6,000 CINs, 500 LLPINs, plus valid/invalid edge cases) validated in well under the 3-second test budget.
- CSV: headers, row count, quoting/escaping of commas and double quotes, CRLF terminators, LLPIN “Not available” columns, no BOM inside the builder, timestamped filename.

### Browser verification

The app was exercised in headless Google Chrome via Puppeteer during development with a **98-check end-to-end script**; all 98 passed. Checks covered:

- Initial empty state, zeroed counters, disabled export.
- Empty and whitespace-only input errors.
- Sample Data loading (23 lines → 22 unique identifiers: 12 valid, 10 invalid, 1 duplicate ignored) and cell-level decoding assertions.
- Loading state and chunked processing.
- Clipboard copy with real clipboard read-back and button/toast feedback.
- Filters (status, type), search by state name and identifier, no-match state and reset.
- CSV download with BOM and column checks for both filtered and unfiltered exports.
- Cumulative counters persisting across reloads and across batches; Clear keeping lifetime counters.
- Pagination across 120 identifiers (50/50/20 rows, serial continuity, button states).
- A 2,500-identifier batch completing in roughly 0.1–0.2 seconds in headless Chrome.
- Desktop (1440 px) and mobile (390 px, touch) layouts with no horizontal overflow, card-style result rows on mobile, working tap-to-copy and filters.
- No console errors or uncaught exceptions; form controls labelled; all buttons have explicit `type` and accessible names.

The browser script depended on a local Chrome installation and `puppeteer-core`, so it is not part of this repository; the checks above can be repeated manually in a browser or by re-creating the script.

### Manual test checklist

| Scenario | Expected |
| --- | --- |
| Click **Validate** with an empty box | Inline error; results unchanged |
| Enter only spaces/blank lines and validate | “No identifiers found…” message |
| Enter `u62011ka2024ptc190001` | Normalised to `U62011KA2024PTC190001`, Valid |
| Enter `U 62011 KA 2024 PTC 190001` | Spaces removed, Valid |
| Enter `aab1234` | Shown as `AAB-1234`, Valid, hyphen-added note |
| Enter `U74900ZZ2015PTC282029` | Invalid — unsupported state code `ZZ` |
| Enter `U74900DL2099PTC282029` | Invalid — year in the future |
| Enter `AAA-123` | Invalid — LLPIN needs exactly four digits |
| Enter `F03259` | Invalid — FCRN not supported |
| Enter the same identifier twice in different case | One result row; summary notes one duplicate ignored |
| Press `Ctrl+Enter` / `⌘+Enter` in the text area | Same as clicking Validate |

---

## Deployment

The app is fully static: `index.html`, `style.css` and the `js/` folder are all that need to be served. The `tests/` and `ai-chats/` folders and this README are not required at runtime but can be deployed harmlessly.

### GitHub Pages

1. Create a repository on GitHub and push this folder’s contents to the `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and the `/ (root)` folder, then save.
4. Your site will be published at `https://<username>.github.io/<repository>/`. All paths in the project are relative, so it works from a sub-path.

### Netlify

- **Drag and drop:** open the Netlify dashboard, drag this whole folder onto the deploy area, and it is live.
- **Git integration:** connect the repository, leave the build command empty and set the publish directory to `.` (the project root).

### Any other static host

Upload the folder to Cloudflare Pages, Vercel (static), Surge, an S3 bucket, or any web server. No environment variables, redirects or server configuration are needed.

### Notes

- HTTPS is recommended: it enables the asynchronous Clipboard API. The app falls back to `document.execCommand("copy")` where that API is unavailable (including many `file://` contexts).
- Set a proper cache policy if you update the JavaScript files regularly (for example, a shorter `Cache-Control` for `js/`).
- Do not add analytics or third-party scripts if you want to keep the “no data leaves your browser” property.

---

## Project structure

```
filesure-cin-checker/
├── index.html              # Page structure: header, hero, stats, checker, results, reference, footer
├── style.css               # All styling and responsive rules
├── js/
│   ├── data.js             # Verified code tables, validation constants, sample lines
│   ├── validator.js        # Pure validation/decoding logic (no DOM access; also loads in Node)
│   ├── csv.js              # CSV builder and filename helper (pure, testable)
│   └── app.js              # UI state, rendering, filters, pagination, copy, export
├── tests/
│   └── validator.test.js   # Node test suite (22 tests)
├── ai-chats/
│   ├── README.md           # Purpose of this folder
│   └── build-notes.md      # Summary of the AI-assisted research and build session
└── README.md
```

**Script load order:** `data.js` → `validator.js` → `csv.js` → `app.js` (classic scripts, no bundling).

**Design notes**

- `validator.js` and `csv.js` export through `globalThis` and `module.exports`, so the same files power the browser app and the Node tests.
- Validation is pure and side-effect free; the UI never duplicates a validation rule.
- The reference tables on the page are generated from `data.js`, so the documentation and validator cannot drift apart.
- Cumulative counters are the only persisted state; no identifiers or results are stored anywhere.

---

## Privacy and browser support

- **Privacy:** no data is uploaded. All validation happens locally in the page. The only persistent data is three counters (total/valid/invalid) in `localStorage`.
- **Browser support:** current versions of Chrome, Edge, Firefox and Safari (desktop and mobile). The app relies on standard ES2017 features (`async`/`await`, `const`/`let`, template-free string building), Clipboard API with fallback, and `localStorage` in a `try/catch`.
- **Reduced motion:** animations and smooth scrolling are disabled when `prefers-reduced-motion` is set.
- **JavaScript required:** without JavaScript the page shows a notice that validation needs JS enabled.

---

*Last updated: 31 December 2026.*

# My Financial Diary — Screen Layout Instructions

## Purpose and scope

Design a responsive standalone webpage for personal financial records in India.
The dashboard preview in `dashboard-preview.html` is the visual reference for
upcoming screens. Refine screens iteratively before building the full
application; a screen may initially be a sketch or standalone HTML mockup.

The current scope is the webpage, not a mobile app. Keep layouts adaptable to
mobile screens and possible future app development without assuming conversion
will be automatic.

## Agreed product direction

- Each person signs in separately and maintains private data. Shared family
  data is a possible future enhancement, not part of the current scope.
- Intended use is personal and limited to family and friends, not a public
  commercial service. Sharing the app does not share individual diaries.
- Google sign-in and storage in each user's own Google Drive are the selected
  direction. The diary entry page (`index.html`) uses Google Identity Services
  and an encrypted Drive vault; the standalone login preview is design-only and
  its sign-in is disabled.
- Use INR and Indian number formatting for monetary amounts.
- Financial data is entered manually initially.
- Hide amounts by default and provide an explicit show/hide control.
- Hide financial charts and progress indicators while amounts are hidden.
- Payment cards live only in the Financial Vault (see Bank & cards); never add
  card fields to other screens. CVV is optional and lives only in the
  encrypted vault payload; never collect ATM PIN or OTP.
- Offer the previous full calendar month's recorded expenses as an editable
  starting value for the inflation and retirement calculators.
- OCR runs on-device with self-hosted Tesseract.js (`ocr-scan.mjs`,
  `ocr-extract.mjs`); see the OCR section below. The dashboard should show investments minus outstanding
  loans as a partial net-worth estimate; it excludes other assets and liabilities.

## Planned Google Drive storage

- Use a static website with no application backend. Browser JavaScript handles
  Google authorization, Drive operations, vault encryption and calculations.
  Google services remain external dependencies; choose a static host and a
  stable authorized HTTPS origin before implementation.
- Work in progress: `index.html` offers Google sign-in, Drive
  access and recovery-phrase creation/unlocking for the encrypted vault. The
  diary connects Expenses, Investments (except age-based PF/NPS), the
  Dashboard's monthly-expense total, and optional expense prefills in the
  retirement and inflation calculators. Other screens remain previews. An
  encrypted backup can be restored only to a Drive with no diary snapshots.
  `vault-crypto.mjs`, `drive-snapshots.mjs` and
  `vault-sync.mjs` are unreviewed. WebAuthn registration, conflict
  resolution, recovery management and a complete app are not implemented.
  Do not use any of them for real financial or personal data.
- The snapshot-sync prototype rejects detectable branching, missing parents
  and unconfirmed saves; conflict recovery and protection against an
  undetectably stale or rolled-back Drive listing are not implemented.
- Store each user's diary in their own Drive application-data folder, using
  the narrow `drive.appdata` permission. This folder is hidden from the normal
  Drive interface and is not a backup; deleting the app's Drive data removes
  its contents. Offer an encrypted export and a tested import/recovery flow.
- Encrypt the diary in the browser with a random vault key. The planned unlock
  methods are an app-specific WebAuthn passkey with PRF, where supported, and
  a separately generated strong recovery phrase. Protect the vault key for
  each unlock method without uploading the phrase or an unprotected vault key.
  Test cross-device passkey support and capability detection; use the recovery
  phrase to unlock and enroll another passkey where needed. A Google sign-in
  passkey is not automatically an app passkey. Without any working passkey or
  the recovery phrase, the diary cannot be recovered. Use established, audited
  cryptographic primitives; do not invent a scheme. Define and test enrollment,
  phrase confirmation, rotation, backup and recovery before implementation.
- Client-side encryption protects stored content from parties without the key,
  but not against a compromised app, browser or device while unlocked. File
  metadata may remain visible. Store CVV only inside the Financial Vault's
  encrypted payload, and minimize other sensitive data. Do not treat the current preview as secure storage.
- Google sign-in requests the identity scopes and `drive.appdata` in one
  consent; Drive is optional there and can be granted later from the menu.
  Use the minimum scope and handle denied, expired or revoked permissions
  explicitly. A deployed app needs an authorized web origin and may require
  Google OAuth verification. Drive data counts against the user's storage.
- Plan an online-first first version. Define and test multi-device conflict
  detection and recovery before enabling concurrent edits; a single shared file
  can otherwise overwrite changes. Do not promise conflict-free sync without
  a verified mechanism. Handle failed uploads and full storage without claiming
  changes were saved.
- The dashboard should derive investment values, loan balances, monthly EMIs
  and expenses from saved records, distinguishing assumptions from confirmed
  values. Label investments minus loans as a partial net-worth estimate, not
  complete net worth; calculator prefills still require agreement. Existing
  preview records remain fictional and in memory.
- `security-preview.html`, linked from the account menu and sign-in preview
  only when signed in, sketches recovery-phrase replacement, passkey management
  and vault key rotation as distinct actions. The working diary implements
  them in the Passkeys & recovery phrase dialog: removing passkeys removes
  all of them and changing the phrase also removes passkeys, both by key
  rotation with a Drive `generation` property.
  Deleting the whole diary (typed `DELETE` confirmation; also offered on the
  unlock screen for a lost phrase) removes every snapshot and returns to the
  create/restore step; exported backups, device passkeys and Google consent
  must be removed separately. Hiding links is not an access
  control: the standalone preview URL remains directly accessible.
  All actions are disabled: production-ready Drive storage
  and encryption are not implemented. A working unlock method is required;
  Google sign-in alone cannot recover the key. An older backup or retained
  copy may remain unlockable with its previous credentials after a change.
  Finalize confirmation, backup, rollback and lost-access handling before
  implementing any reset or destructive operation.

## Visual reference

Use the dashboard preview as the starting point:

- **Overall feel:** calm, clean, welcoming and easy to scan; avoid a dense
  financial-terminal appearance.
- **Palette:** deep green for primary emphasis, lighter greens for charts and
  highlights, white cards and a pale green-grey page background.
- **Typography:** a readable system sans-serif; clear page headings, small
  muted supporting labels and prominent financial figures.
- **Components:** rounded white cards, subtle borders, generous spacing and
  restrained iconography.
- **Charts:** simple green-toned visualizations with legible labels and
  explanatory context.

Treat these as design guidance, not rigid specifications. Discuss substantial
visual changes with the user.

## Shared page layout

1. On larger screens, use a left sidebar with the app identity and navigation.
   The current section should be visually identifiable.
2. Use a top bar for page context and the user's profile.
3. Begin each page with a clear title and a short description where useful.
4. Group related information into cards or sections, with comfortable spacing.
5. Present sensitive values hidden by default, with a clearly labelled
   show/hide control. Do not rely on colour alone to convey meaning.
6. On small screens, reflow content into fewer columns without horizontal
   overflow. At 720px and below, a ≡ (three-bar) button at the top left opens
   a left slide-in drawer with the same Your Space, Calculators and Recipes
   groups. It closes with ×, Esc, a tap on the dimmed backdrop or choosing a
   link; focus moves to × on open and back to ≡ on close.
7. Support keyboard use, visible focus states, readable contrast and meaningful
   labels.
8. Use collapsible Your Space, Calculators and Recipes navigation groups (in
   that order) with rounded, slightly darker headers and clear arrows.
   Initially Your Space and Recipes are expanded and Calculators collapsed;
   preserve the user's choice across navigation in
   the same tab, synchronizing desktop and mobile controls.
9. Show the signed-in Google user's initial in the top bar. Its account menu
   shows their name, email and a real logout action inside the diary; standalone
   previews show an honest unavailable or signed-out state. In the working
   diary (`index.html`) a switch-style "👁 Amounts" toggle (`role="switch"`)
   sits left of the avatar as the single global amounts control, and the menu
   holds every other account control: Drive and lock status, Grant Google Drive
   access, Unlock (or Create or restore) diary, Security & passkeys, Export
   encrypted backup, Lock diary, Delete my diary and Sign out. The Drive item
   becomes "Reconnect Google Drive (session expired)" when the token expires.
   The unlock confirmation is shown once (in the dialog), not repeated in the
   menu.
   Screens hide their own amount toggles and follow the global state. After
   sign-in the dashboard opens locked with amounts hidden and a banner pointing
   to the menu; Show amounts while Drive access is missing or the diary is
   locked opens the "Open your diary" dialog (grant Drive if declined, then unlock); it also opens automatically after sign-in
   and reveals amounts after unlocking.

### Shared interaction and mobile guidelines

- Dates display and are typed as dd/mm/yyyy everywhere. `date-field.js`
  (loaded before page scripts) wraps every native date input in a dd/mm/yyyy
  text box with a 📅 button that opens the browser's date picker, and adds the
  picker to text fields with a `DD/MM/YYYY` placeholder. Stored values stay
  ISO (`yyyy-mm-dd`).
- Interest, return, inflation and annuity rate fields and sliders are capped
  at 15% (calculators, retirement, inflation, investments). Loan interest is
  not capped at 15% because personal loans and cards often exceed it.

- Show each section in read-only mode first, with an Edit control at the end of
  its header. Editing is scoped to that section. Clearly distinguish unsaved
  changes from saved data.
- Offer a labelled, keyboard-accessible copy action for fields in both
  read-only and edit modes, except dropdowns, radio buttons, multi-select
  controls and calculated fields, which do not need copy actions. Show a short
  success toast only after the clipboard
  write succeeds; explain empty values or clipboard permission failures.
  Use the overlapping-squares icon (⧉) everywhere; there is no style chooser.
- Copying sensitive information exposes it to the device clipboard. Decide
  appropriate safeguards and any exceptions before implementation; never
  copy CVV. Do not copy hidden values automatically.
- Make screens feel full and immersive on mobile: show the brand/header,
  maintain usable navigation and touch targets, use the screen width, reflow
  content, and respect safe areas. Complex tables may scroll horizontally
  within their own container rather than expanding the whole page.

Use illustrative data only when it helps communicate a design. Clearly label it
as sample data, and distinguish placeholders from working functionality. For
new or empty accounts, consider useful empty states instead of implying that
sample figures are real.

## Dashboard baseline

The accepted initial dashboard direction contains:

- Cards for net worth, investment value, monthly expenses, loan balances,
  monthly EMIs and retirement progress.
- Charts for investment allocation, expense breakdown and net-worth trend.
  The trend uses `records.history`: every save upserts one point per calendar
  month (investments, loans, partial net worth; up to 120 months), and the
  dashboard replaces the current month with a live estimate. Show the line
  once two months exist; otherwise explain that history builds as you save.
- A mixture of summary cards and charts, using per-person figures.

Charts and progress graphics can convey financial information even when
amounts are hidden. Decide with the user whether the privacy control should
also hide those visualizations in the eventual application.

## Personal-details screen direction

Personal information is split across three pages that share one saved
`personal` record (each page saves only its own fields, merging with the
rest):

- `personal-details-preview.html`: personal details (with height and weight),
  contact and addresses, identity and statutory details (passport has an
  issuing country), family (no occupation column) and other important
  addresses.
- `education-career-preview.html` ("Education & career"): education as one
  full-width card per level, each with an address field, and work experience.
  There is no "Current / last employer" field.
- `bank-cards-preview.html` ("Bank & cards"): bank accounts and the Financial
  Vault: a dark panel with card tiles (last four digits only) and a detail
  panel. Locked, it offers "Unlock with fingerprint" (when added) and "Use
  master password". Opened directly, it shows a dummy card with "Simulate
  vault unlock". See `docs/financial-vault-security.md`.

Weight changes are logged with today's date when the section is saved
(`weightLog`) and shown as a dated list and trend line. A PIN code fills
city and state, and an IFSC code fills the branch; those fields are read-only.
The intro links previously on the sign-in page to the dashboard preview are
removed; sign-in leads straight to the diary. Existing family details describe the signed-in user's personal
records; they do not enable shared family access.

- Use separate father's and spouse's name fields; show spouse's name when
  marital status is married. Keep the mother's name field.
- Provide repeatable labelled important addresses, with address components
  and optional contact and notes.
- Derive work experience in years and months from employment start and end
  dates, including previous employment. The preview uses the difference
  between month/year endpoints and avoids double-counting overlaps; confirm
  the endpoint convention and handling of current roles before implementation.
- Vault cards are Credit or Debit. Credit cards show credit limit, billing day
  and payment due day.
- The preview permits temporary fictional edits and copying. Choosing Done in
  Personal details shares the date of birth via session storage in the same
  tab, including across reloads, for the investment page. It is cleared on
  logout; other fields are not saved and nothing is synced. Different tabs do
  not share it. Browser storage failures are reported. This is not a secure
  personal-data storage design. Repeat controls other than
  employment and important addresses are illustrative. Do not enter real data.
- Card numbers are stored only in the Financial Vault, encrypted under its own
  key, together with the optional CVV. ATM PIN and OTP are never stored.
- The user supplied detailed field and validation requirements for the
  personal-details screen. Revisit those requirements before implementation;
  resolve ambiguities such as marital-status options, PF number format,
  payroll applicability, and the calculated age bounds rather than silently
  choosing rules.

## Login and OCR previews

- `login-preview.html` is a design-only sign-in screen; its sign-in is
  disabled. Real sign-in happens on `index.html`.
- Every page carries the same Content Security Policy `<meta>` tag and loads
  `frame-guard.js` first. Do not add inline `<script>` blocks, inline event
  handlers or third-party scripts: put page code in a separate file (pages use
  `<page>.page.js` / `.page.mjs`) and copy the policy tag into new pages.
  If the policy changes, update the `Content-Security-Policy` header in
  `netlify.toml` to match.
- Opened standalone, the preview files use illustrative data. Inside the
  unlocked diary (`index.html`), Personal details, Investments, Expenses and
  Loans save to the encrypted Drive vault, and the Dashboard shows estimated
  totals with a clearly labelled partial net worth. The standalone files are
  not protected by sign-in; protection comes from the encrypted vault.
- `ocr-preview.html` is a scan-dialog design. In the personal-details preview,
  section-header Scan buttons appear only in edit mode: Aadhaar in Personal
  details and cheque or bank statement in Bank account details. Aadhaar and bank scans are implemented: choose a
  PNG/JPEG/WebP/BMP image (max 15 MB), OCR runs in the browser from
  `assets/ocr/` with no upload, and recognised values are listed with
  checkboxes for review before filling fields. The user presses Done to save.
  The image is never stored. Payment cards cannot be scanned.
- OCR output must be reviewed before applying it to financial or identity
  fields. Never imply scanning is accurate or that processing happens locally
  unless the implemented behaviour has been verified.

## Loan screen direction

The interactive mockup is `loan-preview.html`. It uses fictional in-memory
snapshots and simplified calculated history; it does not save records, verify
payments or make payments. The user's intended full-app direction is:

- Prominently display outstanding principal and principal paid against the
  disbursed amount. Include a loan table and a shared add/edit form.
- Support tracking from disbursement or from a lender-statement balance, then
  use repayment and historical rate information to calculate outstanding
  principal. For a past start date, ask whether all prior EMIs were paid; if
  confirmed, the mockup assumes the current rate and EMI applied throughout
  and marks generated payments as user-confirmed. Otherwise it starts from an
  entered balance snapshot. Full historical rate/repayment entry remains to
  be designed.
- Let updates to the current EMI and rate recalculate future tenure and closing
  date without retroactively changing the existing balance. EMI day is fixed
  between 1 and 27. The first EMI is assumed to fall on that day in the month
  after the loan start date. Passed EMI dates are assumed paid; users can
  optionally confirm each one. Never present an assumed payment as verified.
- Support increased principal through a dated additional disbursement or a
  manual balance adjustment. In the mockup, a dated disbursement must be on or
  after the current snapshot and no later than today. Recalculate projections
  and distinguish that simplified model from actual lender calculations.
- A selected-loan what-if calculator compares an immediate lump sum or extra
  monthly payments against the current schedule. Show estimated closing date,
  time saved and interest saved; keep the payment action non-functional until
  a real payment integration is separately designed.
- Calculate projections using a monthly reducing-balance schedule and a final
  partial instalment. Clearly identify assumptions, handle zero interest,
  overpayment and an EMI not covering interest, and avoid presenting estimates
  as lender quotes. Confirm lender-specific timing, rounding, rate changes and
  charges before implementation. The mockup does not prorate interest for
  mid-month disbursements, model under-construction pre-EMI terms, or infer
  actual payment verification.
- Hide amounts and the progress fill by default. Keep an accessible reveal
  control and do not expose real loan identifiers in a design mockup.

## Upcoming screens

For each new screen, agree on its purpose, fields, sections, important actions,
empty state and mobile layout before treating it as final. Do not assume
financial formulas, data categories, integrations or sharing rules without
confirming them.

## Expense screen direction

`expense-preview.html` is an interactive, in-memory design preview. It shows a
monthly expense total and a table with serial number, date, expense name,
amount and Edit action. A month selector, case-insensitive expense-name search as you type
within that month, and shared new/edit form support exploration. Searching
does not change the monthly total; amounts are hidden by default. Entries are fictional and are lost
on refresh. Expense categories, recurring expenses, deletion and storage are
not yet decided or implemented.

## Recipe screen direction

`recipes-preview.html` is an interactive, in-memory design preview in its own
Recipes navigation group (page link "All recipes"), below Calculators. It shows two summary cards (recipes saved, favourites), search as you
type across names, ingredients and tags, a diet filter, sorting (name, recently
added, quickest, highest rated), category chips with a Favourites chip, and a
card grid with a photo or emoji tile, diet mark, total time, servings, an
optional 1–5 star rating and cost per serving. There is no cook log.

Opening a recipe shows an optional photo banner, prep and cook time, cost per
serving, an ingredient checklist with a servings scaler and Copy shopping list,
numbered method steps, tips and tags. Recipes made in stages can split both
ingredients and method into named sections (for example Marination, Stock,
Masala, Cook curry); each section shows a heading and numbering restarts under
it. In the form, + Add section inserts a heading row among the ingredients, and
each row has a ⇄ button that switches it between ingredient and section
heading in place, keeping its text. A ⠿ handle at the start of every row moves
it: drag with mouse or finger (the dialog scrolls near its edges), or focus the
handle and press Arrow Up or Arrow Down; the new position is announced to
screen readers. On mobile the ingredient name takes its own
line above quantity, unit and the row buttons. A short method line ending in a
colon starts a method section. Empty sections
are dropped on save, and the copied shopping list keeps the section headings.
Recipes can be added, edited, favourited
and deleted after confirmation; the rating is set manually in the form. The
emoji icon is used when there is no photo. An optional photo (JPG, PNG or WebP,
up to 10 MB) is resized on the device to at most 1200 px on the longest side
and re-encoded as JPEG, which removes hidden metadata such as location.

Paste a recipe opens a separate screen where the user pastes text copied from a
video description, website or message. A local heuristic parser
(`recipe-text-parser.js`) fills the name, servings, times, cuisine, category,
diet, ingredients with quantity and unit, steps, section headings such as
"For marination:" or "Ingredients for the dough", tips, tags and the first
non-promotional link as the source, then opens the normal form with a note
asking the user to check every field. It also reads chef-style layouts:
numbered stage titles ("1. Quick Marination"), "Step 1: Marinate the chicken"
method stages, "Item: amount" lines (ranges become "up to …", extra detail
moves into brackets after the name), "As required" as the as-needed unit, a
"Prep | Cook | Servings" line, a short description as notes, bullet sub-points
under a step (shown as a small list inside that step), regional-language text
in brackets, and Markdown escapes such as "1\.". When several recipes are
separated by a dashed line, only the first is filled in and the note says so.
Links are never fetched; the text stays
on the device. Dialogs fill the screen on mobile. Sample recipes are fictional
and are lost on refresh. Photo and recipe storage and encryption, sharing, and
links to expenses or a grocery list are not yet decided or implemented.

## Inflation screen direction

`inflation-preview.html` is a responsive calculator preview with sliders and
editable inputs for current monthly expenses, assumed annual inflation and
years. Show the selected number of years with the current year plus that
number, and estimate the future monthly cost using annual compounding. The
amount, comparison chart and expense control remain hidden until explicitly
revealed. In the connected diary, recorded expenses from the previous
full month can optionally populate an editable starting amount; standalone
preview values remain illustrative.
State the fixed-rate and constant-spending assumptions, and do not present
the result as a forecast or financial advice.

## Retirement calculator direction

`retirement-preview.html` is an interactive, in-memory design preview. Group
current age, retirement age, life expectancy, current monthly expense and
optional existing savings under timeline and expenses; group assumed inflation,
pre-retirement return and post-retirement return separately. Show the estimated
retirement corpus, monthly SIP, expenses at retirement, future value of
existing savings and time horizons. Hide monetary inputs and results until
revealed. Format monthly expense and existing savings inputs with Indian digit
grouping as the user types. Inputs are illustrative, not linked to other records
or saved, except that in the connected diary **Save plan to diary** stores the
inputs, target corpus and SIP in `records.retirement`; the plan is restored on
open and the dashboard compares today's estimated investments with the target
corpus. Allow current age 18–60, retirement age 40–65, life expectancy 40–100,
and inflation and pre- and post-retirement returns 0–20%.

Use the user's specified annual inflation compounding, annual real return
divided by 12, and beginning-of-month retirement withdrawals. For savings and SIP
use the annual pre-retirement return divided by 12, monthly compounding and
beginning-of-month SIP payments; subtract the future value of existing savings
from the target, with SIP floored at zero. Handle zero rates and negative real
returns. This preview requires current age below retirement age and retirement
age below life expectancy; an already-retired scenario needs a separate design.
Rates and spending are constant, and taxes, fees and other income are excluded.
Estimates are not forecasts or financial advice.

## Investment screen direction

`investment-preview.html` is an interactive in-memory design preview with
fictional Savings, FD, RD, PF, PPF, NPS and SIP entries. A loan-style overview
shows estimated current and target values; a shared create/edit form locks the
type in edit mode, supports a backdated balance snapshot, and previews target
corpus, gains, status, breakdown, chart and calendar-year schedule. Do not treat
assumed historical contributions or growth as verified account activity.
The search box sits next to "+ Add investment" (no search button) and filters
by investment name or type case-insensitively as the user types, without
changing overall totals or the selected projection. PF and NPS use age derived
from the date of birth saved in Personal details in the same tab; a missing or
unsupported age must be resolved there rather than silently assumed. The
target date is the birthday at the chosen exit age, with 29 February clamped
to 28 February in non-leap years. There is no "Calculation assumptions &
references" section.

Inputs include a start date and snapshot date, optional contribution stop date,
contribution toggle and applicable step-ups. Turning contributions off assumes
none after the snapshot; using a past stop date instead models earlier assumed
deposits. Once a stop date is reached, contribution assumptions are disabled
until that date is changed. Past maturity, the current balance is unknown
rather than treated as the historical maturity value. PPF defaults to 15 years after the opening financial year with an
optional five-year extension, and warns about projected annual deposits over
₹1.5 lakh. PF uses combined EPF contributions excluding EPS. PF and PPF require
an estimate of uncredited interest through the snapshot month.

Calculations are illustrative: bank products use a daily-rate/calendar-credit
approximation; SIP/NPS use an effective annual CAGR; PF/PPF use simplified
financial-year accrual and March credit. Rates and contributions are assumed
constant except for a selected step-up. No withdrawals, historical changes,
taxes or charges are modeled. The 8.25% PF rate is an editable illustration,
not a verified current notification. NPS annuity and pension are illustrative;
tax-free withdrawal and subscriber-specific exit eligibility are not calculated.
Tax and lock-in badges must not claim universal eligibility. Values are hidden
by default, with no persistence or connection to real accounts.

## Investment calculator previews

The Calculators navigation group contains retirement, inflation and separate
`fd-preview.html`, `nps-preview.html`, `ppf-preview.html`, `sip-preview.html`
and `epf-preview.html` pages. SIP offers
monthly, lump-sum and yearly step-up modes. Each takes a current balance and
projects forward, showing a future amount and its inflation-adjusted purchasing
power today. Figures are illustrative, hidden by default, not saved and not
connected to real accounts. Starting balances are entered, not reconstructed
from historical transactions. Whole-rupee inputs use Indian digit grouping.

- FD assumes reinvested quarterly compounding, with a term in whole quarters.
- SIP and NPS use constant nominal annual return divided by 12, monthly
  compounding, and contributions at the beginning of each future month.
  Lump sums are added today. SIP step-ups occur every 12 contributions.
- NPS offers a user-chosen annuity allocation and assumed annuity rate for a
  simple illustrative monthly pension; subscriber eligibility and exit rules
  are not validated.
- PPF models deposits on the chosen day, financial-year deposit limits, monthly
  interest eligibility and March interest credit. Deposits begin next month.
  The entered current-year uncredited interest must include interest through
  the current month; projected totals include uncredited interest. Account
  maturity, extensions, withdrawals and minimum deposits are not checked.
- EPF takes the actual combined monthly EPF credit, excluding EPS, rather than
  estimating a salary contribution split. Credits start next month at month-end,
  earn interest from the following month, and interest credits in March.
  The user supplies uncredited interest through this month; projected totals
  include uncredited interest.

Interest rates, returns and inflation are assumed constant. Taxes, charges,
rate changes and product-specific eligibility are excluded. The estimates are
not passbook balances, forecasts or financial advice.

## Iteration workflow

1. Confirm which screen to work on and clarify its most important contents.
2. Create or update a visual sketch or standalone HTML preview.
3. Review it with the user and incorporate feedback.
4. Update these instructions when decisions are agreed.
5. Do not build the complete end-to-end application until the user explicitly
   requests it.

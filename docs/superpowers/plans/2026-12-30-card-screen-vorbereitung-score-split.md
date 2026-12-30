# Runden-Karte: Vorbereitung/Score-Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single long-scrolling Runden-Karte (`screenCard`) with two explicit per-hole sub-views, "Vorbereitung" and "Score", reached by a fixed tab row instead of the current scroll-jump chips, so the screen matches the real two-contact rhythm of a hole (one look before the tee shot, one after holing out).

**Architecture:** Reuse the existing `.segtabs`/`.subpanel` tab pattern already used by the Einstellungen screen (`SETTINGS_TABS`/`activateSettingsTab`). Wrap the existing Vorbereitung content (Lochskizze, Taktik, Schlägerfolge) in one `.subpanel`, and the existing Score content (Schläge/Putts/verlorene Bälle/Lady, Loch-Navigation) in a second. Add a parallel `CARD_TABS`/`activateCardTab` pair and call it from the single function that already runs on every hole change, `updateCardScreen()`, so a new hole always opens on Vorbereitung. Remove the now-unused scroll-jump chips and "nach oben" buttons.

**Tech Stack:** Vanilla HTML/CSS/JS static site (no framework, no build step, no test runner), deployed to Vercel from the `main` branch.

**Spec:** This plan's own Goal/Architecture sections above capture the approved design (see the brainstorming conversation of 2026-12-30: "echter Zweiteiler" was the chosen approach out of three laid out, over an automatic switcher and a tabs-only-cosmetic change).

## Global Constraints

- Single static HTML/CSS/JS app: no build step, no bundler, no framework. Edit `index.html`, `styles.css`, `app3a.js` directly.
- Do not change any existing DOM `id` that JS already looks up via `$("...")`. Only add new wrapper elements and new ids (`cardTabs`, `tabVorbereitungBtn`, `tabScoreBtn`, `panelVorbereitung`, `panelScore`).
- Do not change the `localStorage` keys or the shape of `rounds[courseId] = {scores, putts, pin, lady, lost}` (key: `andalusien-runde`). Scoring, sharing, and server-submit logic must keep working unchanged.
- Do not touch `screenHome`, `screenSettings`, `screenPlayer`, `screenClubInfo`, `screenOverview`, `screenAuswertung`, or the hamburger `appMenuOverlay`/`openAppMenu`/`closeAppMenu` logic. This change is scoped to `screenCard` only.
- No GPS, no live distance tracking, no server/API changes.
- `main` is the Vercel production branch and auto-deploys on push — there is no staging environment, so the manual verification step must be done before committing to `main` (or on a feature branch, per whatever branch workflow the person already uses).

## Review Focus

- Switching holes via `holePrev`, `holeNext`, or the `holeJump` direct-select while the Score tab is active must land back on the Vorbereitung tab (the core intent of this change) — not silently stay on Score.
- Starting a round from Home (`toHole` click) or switching course/tee and continuing an existing round (`courseSwitchContinue`) must also open `screenCard` on the Vorbereitung tab, not on whatever tab happened to be active from an earlier visit.
- A hole whose tee has no stored length (`len` is `null`, e.g. a tee not published for that course) must still render the Vorbereitung tab without a JS error (hole sketch, Taktik, Schlägerfolge card all already handle this today — the restructuring must not change that).
- Already-entered score data for the current hole (`r.scores`, `r.putts`, `r.lost`, `r.lady` from `currentRound()`) must display correctly in the Score tab immediately after a tab switch or a hole switch — tab switching must never clear or desync the stepper displays.
- Returning to `screenCard` via the browser/PWA back-forward history (`popstate` → `showScreen()`) does not call `updateCardScreen()`, so it does not reset the tab on its own; confirm this does not leave the screen on a stale or blank-looking subpanel (acceptable outcome: it simply keeps showing whichever subpanel was last active, with correct content for the current hole).

---

### Task 1: Split the Runden-Karte into Vorbereitung and Score tabs

**Files:**
- Modify: `index.html`
- Modify: `styles.css`
- Modify: `app3a.js`

**Interfaces:**
- Consumes: existing `$(id)` helper, existing `currentRound()`, `state.holeIdx`, `showScreen()`, and the existing `SETTINGS_TABS`/`activateSettingsTab` pattern (same shape, to mirror) already defined in `app3a.js`.
- Produces: `CARD_TABS` (array) and `activateCardTab(activeBtn: string): void` in `app3a.js`, callable by later work on `screenCard` if more tabs are ever added. `updateCardScreen()` keeps its existing signature and is only extended internally.

- [ ] **Step 1: Restructure `screenCard`'s markup in `index.html`**

  In the `<div class="screen" id="screenCard">` block:

  1. Delete the `<div class="quickjump" id="cardQuickjump">...</div>` block entirely (the four "Skizze/Taktik/Schläger/Score" chips right after the `.topbar`).
  2. Immediately after the closing `</div>` of `<div class="card" id="bahnCard">...</div>`, insert:
     ```html
     <div class="segtabs" id="cardTabs">
       <button type="button" class="active" id="tabVorbereitungBtn">Vorbereitung</button>
       <button type="button" id="tabScoreBtn">Score</button>
     </div>
     ```
  3. Wrap the existing `<div class="decision-row" id="decisionRow">...</div>` (containing `sketchCard` and `tacticsCard`) together with the existing `<div class="card" id="calcCard">...</div>` that follows it in one new wrapper:
     ```html
     <div class="subpanel active" id="panelVorbereitung">
       <div class="decision-row" id="decisionRow">
         ... sketchCard, tacticsCard unchanged ...
       </div>
       <div class="card" id="calcCard">
         ... unchanged ...
       </div>
     </div>
     ```
  4. Wrap the existing `<div class="card" id="scoreEntryCard">...</div>` in:
     ```html
     <div class="subpanel" id="panelScore">
       <div class="card" id="scoreEntryCard">
         ... unchanged ...
       </div>
     </div>
     ```
  5. Within `sketchCard`, `tacticsCard`, `calcCard`, and `scoreEntryCard`, delete the `<button type="button" class="backtop-btn" data-jump="top" aria-label="Nach oben">...</button>` element (four deletions total — one per card). Leave every other element inside those four cards exactly as it is, ids included.

  Do not rename, remove, or move `bahnCard`, `holeJump`, `pinRow`, or any element inside `sketchCard`/`tacticsCard`/`calcCard`/`scoreEntryCard` other than the four `backtop-btn` buttons.

- [ ] **Step 2: Remove the now-dead CSS in `styles.css`**

  Delete these rules, which only ever applied to markup removed in Step 1:
  - `.backtop-btn{...}`
  - `.backtop-btn svg{...}`
  - `.backtop-btn ~ .card-head.hoyo-head{padding-right:42px;}`
  - `.quickjump{...}`
  - `.quickjump::-webkit-scrollbar{display:none;}`
  - `.quickjump .chip{...}`
  - `#screenCard .card{scroll-margin-top:82px;}`

  Do not change `.segtabs`, `.subpanel`, `.decision-row`, `.card`, or any other rule — they are reused as-is.

- [ ] **Step 3: Add `CARD_TABS`/`activateCardTab` and wire the new buttons in `app3a.js`**

  Immediately after the existing `SETTINGS_TABS`/`activateSettingsTab` definition (the block starting `const SETTINGS_TABS=[...`), add:

  ```js
  const CARD_TABS=[{btn:"tabVorbereitungBtn",panel:"panelVorbereitung"},{btn:"tabScoreBtn",panel:"panelScore"}];
  function activateCardTab(activeBtn){
    CARD_TABS.forEach(t=>{
      const isActive=t.btn===activeBtn;
      $(t.btn).classList.toggle("active",isActive);
      $(t.panel).classList.toggle("active",isActive);
    });
  }
  CARD_TABS.forEach(t=>$(t.btn).addEventListener("click",()=>activateCardTab(t.btn)));
  ```

  This mirrors `SETTINGS_TABS`/`activateSettingsTab` exactly; no new behavior beyond toggling the two new elements' `active` class.

- [ ] **Step 4: Default every hole change to the Vorbereitung tab**

  In `updateCardScreen()`, as the first statement in the function body, add:

  ```js
  activateCardTab("tabVorbereitungBtn");
  ```

  `updateCardScreen()` is already the single function called by `toHole`, `holeJumpSel`'s `change` handler, `holePrev`, and `holeNext` — no other call site needs to change.

- [ ] **Step 5: Delete the now-dead quickjump/backtop click handler**

  In `app3a.js`, delete this statement (its only targets, the quickjump chips and the backtop buttons, no longer exist after Step 1):

  ```js
  document.querySelectorAll("[data-jump]").forEach(btn=>{btn.addEventListener("click",()=>{if(btn.dataset.jump==="top"){window.scrollTo({top:0,behavior:"smooth"});return}const el=$(btn.dataset.jump);if(el)el.scrollIntoView({behavior:"smooth",block:"start"})})});
  ```

- [ ] **Step 6: Manual verification (no test runner exists in this project)**

  Serve the project locally (e.g. `npx serve .` from the project root, or open `index.html` directly) and, in a mobile-width browser view, walk through:
  1. Onboarding (if not already set up) → Home → pick a course and tee → "Runde starten". Confirm the Card screen opens with the **Vorbereitung** tab active and showing Lochskizze/Taktik/Schlägerfolge, no Score fields visible.
  2. Tap the **Score** tab. Confirm Schläge/Putts/verlorene Bälle/Lady and the Loch-Navigation (Vor/Zurück) show, with the correct current values for the hole (enter a score first, switch tabs away and back, confirm it is still shown).
  3. Tap "Weiter" (`holeNext`) while on the Score tab. Confirm the screen lands back on the **Vorbereitung** tab for the new hole, with that hole's sketch/tactics/club recommendation, not the previous hole's.
  4. Repeat using the "Loch direkt wählen" dropdown instead of Vor/Zurück.
  5. Go to a Par-3 hole and confirm the Taktik-Modus row (Normal/Kurzer Schläger) is still hidden as before, and the Vorbereitung tab still renders without errors.
  6. Open the hamburger menu → Scorecard, then back, then re-enter the Card screen via "Runde starten" from Home: confirm it still opens on Vorbereitung.
  7. Confirm the four "Skizze/Taktik/Schläger/Score" chips below the topbar and all four "Nach oben" arrows are gone, and nothing on the page references them (no console errors on load or on tab switch).

  Expected: all seven checks pass with no console errors.

- [ ] **Step 7: Commit**

  ```bash
  git add index.html styles.css app3a.js
  git commit -m "Split Runden-Karte into Vorbereitung and Score tabs"
  ```

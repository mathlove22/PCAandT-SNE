# SVG Intuition Labs and Concept Modal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add mixed step/autoplay SVG explainers for PCA projection and t-SNE neighbor matching, and replace four lower teacher panels with one accessible in-page textbook modal.

**Architecture:** Keep the single-file `index.html` and existing canvas/Chart.js math engines. Add two self-contained SVG state renderers driven by small lesson-controller objects, plus one modal renderer backed by the existing `EXPLANATIONS` dictionary. Pause all animation controllers through the existing tab lifecycle.

**Tech Stack:** HTML5, inline SVG, Tailwind CSS CDN, vanilla JavaScript, MathJax CDN, Chart.js CDN, Node static tests, headless Edge CDP browser regression tests.

## Global Constraints

- Deliverable remains one immediately runnable `index.html` with embedded CSS and JS.
- Do not add `polyfill.io`, `alert()`, `confirm()`, a new browser window, or login UI.
- Preserve the one shared lesson 1/2 canvas DOM and the hidden lesson 4 canvas zero-size guard.
- SVGs must use `viewBox`, support 320px width, and never cause page-level horizontal overflow.
- Automatic SVG playback must stop on tab changes and be disabled under `prefers-reduced-motion: reduce`.
- UMAP and copied video frames/assets remain out of scope.

---

### Task 1: Replace lower teacher panels with one accessible concept modal

**Files:**
- Modify: `index.html`
- Modify: `tests/simulator.test.js`
- Modify: `tests/browser-regression.test.js`

**Interfaces:**
- Consumes: `EXPLANATIONS`, `.concept-chip`, `state.activeTab`.
- Produces: `openConceptModal(key, trigger)`, `closeConceptModal()`, `#concept-modal`, and per-lesson `.open-textbook-modal` controls.

- [ ] **Step 1: Write failing static and browser tests**

```js
includes(/id="concept-modal"[^>]*role="dialog"[^>]*aria-modal="true"/, 'shared modal is required');
includes(/function openConceptModal/, 'modal open controller is required');
includes(/function closeConceptModal/, 'modal close controller is required');
assert.equal(count(/id="teacher-panel-[1-4]"/g), 0, 'lower teacher panels must be removed');
```

Browser behavior:

```js
await cdp.evaluate("document.querySelector('[data-explain=\"covariance\"]').click()");
assert.equal(await cdp.evaluate("document.querySelector('#concept-modal').getAttribute('aria-hidden')"), 'false');
await cdp.evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
assert.equal(await cdp.evaluate("document.activeElement.dataset.explain"), 'covariance');
```

- [ ] **Step 2: Run tests and verify the new assertions fail**

Run: `node tests/simulator.test.js`

Expected: FAIL because `#concept-modal` and modal controller functions do not exist.

- [ ] **Step 3: Add the modal markup, explanation fields, and focus lifecycle**

Add six stable content targets:

```html
<div id="concept-modal" class="hidden" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="concept-modal-title">
  <button id="concept-modal-close" type="button" aria-label="교과서 설명 닫기">×</button>
  <h2 id="concept-modal-title"></h2>
  <p data-modal-field="definition"></p>
  <p data-modal-field="analogy"></p>
  <p data-modal-field="reading"></p>
  <p data-modal-field="formula"></p>
  <p data-modal-field="misconception"></p>
  <p data-modal-field="bridge"></p>
</div>
```

Implement `openConceptModal` to populate fields, show the modal, store the trigger, lock body scroll, focus the close control, and ask MathJax to typeset only the modal. Implement `closeConceptModal` to reverse state and restore focus. Trap `Tab` between modal focusable controls and close on `Escape` or backdrop click.

- [ ] **Step 4: Remove four teacher-panel blocks and reroute concept chips**

Change chip listeners from `showExplanation(key, lesson)` to `openConceptModal(key, chip)`. Add one `교과서 설명 보기` control to each concept-card that opens a suitable default key: covariance, eigenvalue, p-score, and kl.

- [ ] **Step 5: Run static and browser tests**

Run: `node tests/simulator.test.js && node tests/browser-regression.test.js`

Expected: both print `PASS` and exit 0.

- [ ] **Step 6: Commit**

```bash
git add index.html tests/simulator.test.js tests/browser-regression.test.js
git commit -m "feat: replace teacher panels with concept modal"
```

### Task 2: Add the PCA 2D-to-1D SVG projection lab

**Files:**
- Modify: `index.html`
- Modify: `tests/simulator.test.js`
- Modify: `tests/browser-regression.test.js`

**Interfaces:**
- Consumes: lesson 2 tab lifecycle and `prefers-reduced-motion` media query.
- Produces: `#pca-projection-lab`, `#pca-projection-svg`, `setPCAProjectionStep(step)`, `setPCAProjectionAxis(axis)`, `togglePCAProjectionAuto()`, `stopPCAProjectionAuto()`.

- [ ] **Step 1: Write failing static tests**

```js
includes(/id="pca-projection-lab"/, 'PCA intuition lab is required');
includes(/id="pca-projection-svg"[^>]*viewBox=/, 'responsive PCA SVG is required');
includes(/data-pca-axis="x"[\s\S]*data-pca-axis="y"[\s\S]*data-pca-axis="principal"/, 'three projection choices are required');
includes(/function setPCAProjectionStep/, 'PCA step controller is required');
includes(/function stopPCAProjectionAuto/, 'PCA autoplay cleanup is required');
```

- [ ] **Step 2: Run static tests and verify failure**

Run: `node tests/simulator.test.js`

Expected: FAIL at missing PCA intuition lab.

- [ ] **Step 3: Add SVG markup and deterministic dataset**

Create three six-point color groups in SVG coordinates. Render points, candidate axes, projection lines, projected marks, direct group labels, a step counter, and an `aria-live="polite"` result sentence. Give projected points class names instead of rebuilding the SVG.

- [ ] **Step 4: Implement the four-state controller and mixed playback**

```js
const pcaProjection = { step: 0, axis: 'principal', timer: null };
function setPCAProjectionStep(step) { /* clamp 0..3, toggle SVG layers, update narration */ }
function setPCAProjectionAxis(axis) { /* x|y|principal, recompute projection feet and classification verdict */ }
function stopPCAProjectionAuto() { clearInterval(pcaProjection.timer); pcaProjection.timer = null; }
```

Use vector projection $t=(x-c_x)v_x+(y-c_y)v_y$. Map `t` to a lower 1D result line. Autoplay advances once per 1.8 seconds and stops after step 3. Under reduced motion, the autoplay button explains that manual steps are available and does not create a timer.

- [ ] **Step 5: Add browser assertions for axis comparison and autoplay cleanup**

Verify the X-axis verdict contains `겹침`, the principal verdict contains `세 집단`, automatic playback advances the step, and moving to tab 3 freezes the step.

- [ ] **Step 6: Run both test suites**

Run: `node tests/simulator.test.js && node tests/browser-regression.test.js`

Expected: both print `PASS` and exit 0.

- [ ] **Step 7: Commit**

```bash
git add index.html tests/simulator.test.js tests/browser-regression.test.js
git commit -m "feat: add animated PCA projection lab"
```

### Task 3: Add the t-SNE high/low neighbor SVG lab and integrate animation lifecycle

**Files:**
- Modify: `index.html`
- Modify: `tests/simulator.test.js`
- Modify: `tests/browser-regression.test.js`

**Interfaces:**
- Consumes: `buildHighDimensionalP`, `buildLowDimensionalQ`, `calculateKLDivergence`, existing t-SNE state, `switchTab`.
- Produces: `#tsne-neighbor-lab`, `#tsne-neighbor-svg`, `setTSNENeighborStep(step)`, `toggleTSNENeighborAuto()`, `stopTSNENeighborAuto()`.

- [ ] **Step 1: Write failing static tests**

```js
includes(/id="tsne-neighbor-lab"/, 't-SNE neighbor explainer is required');
includes(/id="tsne-neighbor-svg"[^>]*viewBox=/, 'responsive t-SNE SVG is required');
includes(/id="tsne-svg-p-value"/, 'pair P value is required');
includes(/id="tsne-svg-q-value"/, 'pair Q value is required');
includes(/function setTSNENeighborStep/, 't-SNE step controller is required');
includes(/function stopTSNENeighborAuto/, 't-SNE autoplay cleanup is required');
```

- [ ] **Step 2: Run static tests and verify failure**

Run: `node tests/simulator.test.js`

Expected: FAIL at missing t-SNE neighbor lab.

- [ ] **Step 3: Add the paired-map SVG and four explanatory states**

Use six stable point IDs on both sides. Left coordinates never change; right coordinates interpolate from a mixed arrangement to two local clusters. Render neighbor edges only in step 1+, P/Q values in step 2+, and inward/outward arrow markers in step 3.

- [ ] **Step 4: Implement the controller from actual math helpers**

Build P from the six group labels and Q from the currently displayed right-side coordinates. Update representative same/cross pair readouts and the SVG-local KL value with the production math functions. Use CSS transform transitions for manual steps and request no recurring animation frames beyond the 1.8-second autoplay timer.

- [ ] **Step 5: Stop both SVG controllers from `switchTab`**

```js
if (state.activeTab === 2 && tabNumber !== 2) stopPCAProjectionAuto();
if (state.activeTab === 4 && tabNumber !== 4) stopTSNENeighborAuto();
```

Keep the existing `pauseTSNE` canvas lifecycle and zero-width/height guards unchanged.

- [ ] **Step 6: Extend browser regression tests**

Verify t-SNE SVG step 2 exposes finite P and Q values, step 3 changes the right-side positions, autoplay pauses on tab exit, the existing 30-point KL still decreases, and the 390px viewport has zero page overflow.

- [ ] **Step 7: Run fresh full verification**

Run: `node tests/simulator.test.js && node tests/browser-regression.test.js`

Expected: both print `PASS`; browser exception list is empty.

- [ ] **Step 8: Commit**

```bash
git add index.html tests/simulator.test.js tests/browser-regression.test.js
git commit -m "feat: add animated t-SNE neighbor lab"
```

### Task 4: Visual and requirements verification

**Files:**
- Verify: `index.html`
- Verify: `tests/simulator.test.js`
- Verify: `tests/browser-regression.test.js`

**Interfaces:**
- Consumes: all three completed tasks.
- Produces: verified final single-file app.

- [ ] **Step 1: Run source constraints and whitespace checks**

Run:

```powershell
rg -n 'polyfill\.io|\b(alert|confirm)\s*\(' index.html
git diff --check
```

Expected: no forbidden-source matches and no whitespace errors.

- [ ] **Step 2: Run full automated verification**

Run: `node tests/simulator.test.js && node tests/browser-regression.test.js`

Expected: two `PASS` messages and exit 0.

- [ ] **Step 3: Inspect desktop and mobile rendering**

Open the local app at 1440×900 and 390×844. Exercise both autoplay controls, all three PCA axes, modal keyboard close/focus restore, and the existing t-SNE start/pause/reset controls. Confirm no clipping, overlap, page overflow, `NaN`, or console error.

- [ ] **Step 4: Commit any verification-only polish if needed**

```bash
git add index.html tests/simulator.test.js tests/browser-regression.test.js
git commit -m "fix: polish SVG learning labs"
```

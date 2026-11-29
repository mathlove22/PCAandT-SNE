const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlPath = path.join(__dirname, '..', 'index.html');
assert.ok(fs.existsSync(htmlPath), 'index.html must exist');
const html = fs.readFileSync(htmlPath, 'utf8');

function includes(pattern, message) {
  assert.match(html, pattern, message);
}

function count(pattern) {
  return [...html.matchAll(pattern)].length;
}

includes(/cdn\.tailwindcss\.com/, 'Tailwind CDN is required');
includes(/cdn\.jsdelivr\.net\/npm\/chart\.js/, 'Chart.js CDN is required');
includes(/cdn\.jsdelivr\.net\/npm\/mathjax/, 'MathJax CDN is required');
includes(/inlineMath\s*:\s*\[\s*\['\$',\s*'\$'\]/, 'MathJax inline dollar config is required');
assert.doesNotMatch(html, /polyfill\.io/i, 'polyfill.io must not be present');
assert.doesNotMatch(html, /\b(?:alert|confirm)\s*\(/, 'popup APIs must not be present');

assert.equal(count(/role="tab"/g), 4, 'exactly four lesson tabs are required');
assert.equal(count(/role="tabpanel"/g), 4, 'exactly four lesson panels are required');
includes(/id="inquiry-map"/, 'the four-lesson inquiry map is required');
includes(/점구름 측정[\s\S]*중요한 축 찾기[\s\S]*이웃 관계를 확률로 번역[\s\S]*두 지도의 차이 줄이기/, 'the inquiry map must state the connected story');
includes(/const EXPLANATIONS\s*=/, 'contextual teacher explanations are required');
includes(/id="concept-modal"[^>]*role="dialog"[^>]*aria-modal="true"/, 'shared textbook modal is required');
includes(/function openConceptModal/, 'modal open controller is required');
includes(/function closeConceptModal/, 'modal close controller is required');
includes(/data-modal-field="formula"/, 'modal formula explanation is required');
includes(/data-modal-field="misconception"/, 'modal misconception explanation is required');
includes(/class="concept-chip"[^>]*data-explain=/, 'interactive concept chips are required');
for (let lesson = 1; lesson <= 4; lesson += 1) {
  includes(new RegExp(`id="lesson-${lesson}-story"`), `lesson ${lesson} story context is required`);
  includes(new RegExp(`id="lesson-${lesson}-next"`), `lesson ${lesson} bridge to the next idea is required`);
}
assert.equal(count(/id="teacher-panel-[1-4]"/g), 0, 'lower teacher panels must be removed');
assert.equal(count(/class="[^"]*open-textbook-modal[^"]*"/g), 4, 'each lesson needs a textbook modal button');
assert.equal(count(/id="shared-canvas-card"/g), 1, 'the lesson 1/2 canvas DOM must be shared');
includes(/id="shared-slot-1"/, 'lesson 1 shared canvas slot is required');
includes(/id="shared-slot-2"/, 'lesson 2 shared canvas slot is required');
includes(/id="shared-slot-2" class="min-w-0"/, 'lesson 2 shared canvas slot must shrink on mobile');
includes(/appendChild\(sharedCanvasCard\)/, 'shared canvas must move between lesson slots');
includes(/우상향\(\+\)/, 'positive preset is required');
includes(/우하향\(-\)/, 'negative preset is required');
includes(/공모양\(원\)/, 'circle preset is required');
includes(/타원형/, 'ellipse preset is required');
includes(/무작위/, 'random preset is required');
includes(/전체 지우기/, 'clear preset is required');
includes(/data-preset="handcalc"/, 'exact four-point hand-calculation preset is required');
includes(/id="handcalc-table"/, 'lesson 1 deviation table is required');
includes(/id="handcalc-factorization"/, 'lesson 2 integer factorization walkthrough is required');
includes(/id="cov-matrix"/, 'covariance matrix is required');
includes(/id="explained-bar"/, 'explained variance progress bar is required');
includes(/id="discriminant-value"/, 'numeric discriminant output is required');
includes(/\.canvas-shell\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1/s, 'shared canvas shell must enforce a 1:1 square aspect ratio');
includes(/function getSquarePlotMetrics/, 'canvas coordinate mapping must preserve 1:1 square scaling');
includes(/function drawDataArrow/, 'PCA arrows must be mapped through data coordinates');
includes(/id="pca-projection-lab"/, 'PCA intuition lab is required');
includes(/id="pca-projection-svg"[^>]*class="edu-svg"[^>]*viewBox=/, 'responsive PCA SVG is required');
includes(/data-pca-axis="x"[\s\S]*data-pca-axis="y"[\s\S]*data-pca-axis="principal"/, 'three projection choices are required');
includes(/function setPCAProjectionStep/, 'PCA step controller is required');
includes(/function setPCAProjectionAxis/, 'PCA axis controller is required');
includes(/function stopPCAProjectionAuto/, 'PCA autoplay cleanup is required');
includes(/prefers-reduced-motion:\s*reduce/, 'reduced motion must be respected');

includes(/id="curriculum-settings"/, 'curriculum settings panel is required');
includes(/id="opt-natural-log"/, 'natural log toggle is required');
includes(/id="opt-physics-terms"/, 'physics analogy terms toggle is required');
includes(/id="opt-raw-pq-compare"/, 'Lesson 3 raw P-Q comparison toggle is required');
includes(/id="opt-early-exaggeration"/, 'early exaggeration toggle is required');
includes(/id="distance-slider"[^>]*min="0"[^>]*max="5"[^>]*step="0\.01"/, 'distance slider range must be 0..5 by 0.01');
includes(/id="distance-chart"/, 'distance chart canvas is required');
includes(/id="distance-layout" class="grid min-w-0/, 'distance layout must shrink after chart initialization');
includes(/\.chart-wrap\s*\{[^}]*min-width:\s*0[^}]*max-width:\s*100%/s, 'chart wrapper must contain intrinsic canvas width');
includes(/id="p-value"/, 'P value output is required');
includes(/id="q-value"/, 'Q value output is required');
includes(/id="similarity-gap"/, 'P-Q gap readout is required');
includes(/id="gap-bar"/, 'P-Q gap meter is required');
includes(/id="force-verdict"/, 'attraction or repulsion interpretation is required');
includes(/id="distance-example-table"/, 'distance comparison table is required');
includes(/정규화하기 전[\s\S]{0,80}닮음 점수/, 'P and Q must be identified as pre-normalization similarity scores');

includes(/id="tsne-canvas"/, 't-SNE canvas is required');
includes(/id="tsne-toggle"/, 't-SNE start control is required');
includes(/id="tsne-reset"/, 't-SNE reset control is required');
includes(/id="learning-rate"/, 'learning rate control is required');
includes(/if\s*\(cw\s*===\s*0\s*\|\|\s*ch\s*===\s*0\)\s*return/, 'hidden t-SNE canvas size guard is required');
includes(/Array\.from\(\{\s*length:\s*30\s*\}/, 't-SNE must initialize 30 points');
includes(/function buildHighDimensionalP/, 't-SNE needs a normalized high-dimensional P map');
includes(/function buildLowDimensionalQ/, 't-SNE needs a normalized low-dimensional Q map');
includes(/function calculateKLDivergence/, 't-SNE must calculate actual KL divergence');
includes(/function calculateTSNEGradient/, 't-SNE movement must use the KL gradient');
includes(/id="pair-inspector"/, 't-SNE needs a live pair-level P/Q inspector');
includes(/id="same-pair-values"/, 'same-color attraction example is required');
includes(/id="cross-pair-values"/, 'cross-color repulsion example is required');
includes(/좌표는[^<]{0,100}무작위/, 'mixed initial positions must be explicitly explained');
includes(/id="tsne-neighbor-lab"/, 't-SNE neighbor explainer is required');
includes(/id="tsne-neighbor-svg"[^>]*viewBox=/, 'responsive t-SNE SVG is required');
includes(/id="tsne-svg-p-value"/, 'SVG pair P value is required');
includes(/id="tsne-svg-q-value"/, 'SVG pair Q value is required');
includes(/id="tsne-svg-gap-value"/, 'SVG pair P-Q gap is required');
includes(/id="tsne-svg-cross-p-value"/, 'cross-group SVG P value is required');
includes(/id="tsne-svg-cross-q-value"/, 'cross-group SVG Q value is required');
includes(/id="tsne-svg-cross-gap-value"/, 'cross-group SVG P-Q gap is required');
includes(/id="tsne-svg-kl-formula-live"/, 'live KL formula explanation bar is required');
includes(/id="tsne-svg-attract-formula"/, 'attraction pair KL formula breakdown is required');
includes(/id="tsne-svg-repel-formula"/, 'repulsion pair gradient breakdown is required');
includes(/function setTSNENeighborStep/, 't-SNE SVG step controller is required');
includes(/function stopTSNENeighborAuto/, 't-SNE SVG autoplay cleanup is required');
includes(/function updateTSNENeighborLayout/, 't-SNE SVG needs a mobile layout controller');
includes(/function pauseTSNE/, 'tab changes must explicitly pause t-SNE');
includes(/id="shared-canvas"[^>]*tabindex="0"[^>]*aria-describedby="canvas-instructions"/, 'shared canvas needs keyboard access and instructions');
includes(/id="canvas-live"[^>]*aria-live="polite"/, 'canvas changes need a live announcement');
includes(/비선형 구조/, 'covariance explanation must state its limitation');

for (let lesson = 1; lesson <= 4; lesson += 1) {
  includes(new RegExp(`id="lesson-${lesson}-concept"`), `lesson ${lesson} concept spotlight is required`);
}

const mathBlock = html.match(/\/\* TESTABLE_MATH_START \*\/([\s\S]*?)\/\* TESTABLE_MATH_END \*\//);
assert.ok(mathBlock, 'testable math block is required');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(mathBlock[1], sandbox);
const {
  calculateStats, calculatePCA, probabilities, similarityGap,
  buildHighDimensionalP, buildLowDimensionalQ, calculateKLDivergence, calculateTSNEGradient,
} = sandbox.window.SimulatorMath;

const stats = calculateStats([{ x: -1, y: -2 }, { x: 1, y: 2 }]);
assert.deepEqual(JSON.parse(JSON.stringify(stats)), {
  meanX: 0,
  meanY: 0,
  varX: 1,
  varY: 4,
  covXY: 2,
});
const pca = calculatePCA(stats);
assert.ok(Math.abs(pca.lambda1 - 5) < 1e-10, 'first eigenvalue must be 5');
assert.ok(Math.abs(pca.lambda2) < 1e-10, 'second eigenvalue must be 0');
assert.ok(Math.abs(pca.explained - 100) < 1e-10, 'explained variance must be 100%');

const handPoints = [{ x: -2, y: -2 }, { x: 0, y: 0 }, { x: 0, y: 2 }, { x: 2, y: 0 }];
const handStats = calculateStats(handPoints);
assert.deepEqual(JSON.parse(JSON.stringify(handStats)), { meanX: 0, meanY: 0, varX: 2, varY: 2, covXY: 1 });
const handPCA = calculatePCA(handStats);
assert.equal(handPCA.lambda1, 3);
assert.equal(handPCA.lambda2, 1);
assert.equal(handPCA.explained, 75);

const empty = calculateStats([]);
assert.equal(empty.varX, 0, 'empty variance must be safe');
assert.equal(calculatePCA(empty).explained, 0, 'zero total variance must yield 0%');
const kernels = probabilities(2);
assert.ok(Math.abs(kernels.p - Math.exp(-4)) < 1e-12);
assert.equal(kernels.q, 0.2);
const gapAtTwo = similarityGap(2);
assert.ok(Math.abs(gapAtTwo.gap - (Math.exp(-4) - 0.2)) < 1e-12);
assert.equal(gapAtTwo.force, 'repel', 'Q > P must be interpreted as repulsion');
assert.equal(similarityGap(0).force, 'balanced', 'equal scores must be balanced');

const groups = [0, 0, 1, 1];
const highP = buildHighDimensionalP(groups);
assert.ok(highP[0][1] > highP[0][2], 'same-group high-dimensional affinity must exceed cross-group affinity');
assert.ok(Math.abs(highP.flat().reduce((sum, value) => sum + value, 0) - 1) < 1e-12, 'P must sum to one');
const structuredP = buildHighDimensionalP([0, 0, 0, 0, 1, 1]);
assert.ok(structuredP[0][1] > structuredP[0][2], 'a cluster must retain internal neighbor structure instead of collapsing to one point');
const mixedLayout = [
  { x: -0.15, y: 0, group: 0 }, { x: 0.15, y: 0, group: 0 },
  { x: 0, y: -0.15, group: 1 }, { x: 0, y: 0.15, group: 1 },
];
const separatedLayout = [
  { x: -1.1, y: 0, group: 0 }, { x: -0.9, y: 0, group: 0 },
  { x: 0.9, y: 0, group: 1 }, { x: 1.1, y: 0, group: 1 },
];
const mixedQ = buildLowDimensionalQ(mixedLayout);
const separatedQ = buildLowDimensionalQ(separatedLayout);
assert.ok(Math.abs(mixedQ.flat().reduce((sum, value) => sum + value, 0) - 1) < 1e-12, 'Q must sum to one');
assert.ok(calculateKLDivergence(highP, mixedQ) > calculateKLDivergence(highP, separatedQ), 'actual KL must improve as clusters separate');
includes(/state\.settings\.earlyExaggeration && state\.tsne\.epoch < 85/, 't-SNE must support optional early exaggeration');
const gradients = calculateTSNEGradient(mixedLayout, highP, mixedQ);
assert.equal(gradients.length, mixedLayout.length);
gradients.forEach((gradient) => assert.ok(Number.isFinite(gradient.x) && Number.isFinite(gradient.y), 'gradient must stay finite'));

console.log('PASS: static requirements and math behavior verified');

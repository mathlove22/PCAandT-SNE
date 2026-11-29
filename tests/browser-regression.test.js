const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(projectRoot, 'index.html'));
const browserCandidates = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);
const browserPath = browserCandidates.find(fs.existsSync);
assert.ok(browserPath, 'Edge or Chrome is required for browser regression tests');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, message, timeout = 12000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const result = await check();
    if (result) return result;
    await sleep(80);
  }
  throw new Error(message);
}

async function advanceTSNEDeterministically(cdp, steps) {
  await cdp.evaluate(`(() => {
    for (let index = 0; index < ${steps}; index += 1) {
      if (!state.tsne.running) break;
      stepTSNE();
      if (state.tsne.rafId !== null) cancelAnimationFrame(state.tsne.rafId);
      state.tsne.rafId = null;
    }
  })()`);
}

function startServer() {
  const server = http.createServer((request, response) => {
    if (request.url === '/' || request.url.startsWith('/index.html')) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(html);
      return;
    }
    response.writeHead(404);
    response.end('Not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function connectCdp(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const exceptions = [];
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  function send(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  return { socket, send, evaluate, exceptions };
}

(async () => {
  const server = await startServer();
  const address = server.address();
  const appUrl = `http://127.0.0.1:${address.port}/index.html`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dimension-simulator-edge-'));
  const browser = childProcess.spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-breakpad', '--disable-crash-reporter', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, appUrl,
  ], { stdio: 'ignore', windowsHide: true });
  let cdp;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    await waitFor(() => fs.existsSync(portFile), 'Browser debugging port was not created');
    const [port] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    const targets = await waitFor(async () => {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`);
        const list = await response.json();
        return list.find((item) => item.type === 'page' && item.url.includes('index.html'));
      } catch { return null; }
    }, 'App page target was not created');
    cdp = await connectCdp(targets.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Page.bringToFront');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await waitFor(() => cdp.evaluate("document.readyState === 'complete'"), 'App did not finish loading');

    await cdp.evaluate("document.querySelector('[data-preset=\"handcalc\"]').click()");
    const desktopSharedSquare = await cdp.evaluate(`(() => {
      const rect = document.querySelector('#shared-canvas').getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    })()`);
    assert.ok(Math.abs(desktopSharedSquare.width - desktopSharedSquare.height) <= 1, `desktop shared canvas must be 1:1 square (${desktopSharedSquare.width}x${desktopSharedSquare.height})`);
    const handcalc = await cdp.evaluate(`(() => ({
      count: document.querySelector('#point-count').textContent,
      matrix: ['#matrix-xx','#matrix-xy','#matrix-yx','#matrix-yy'].map((selector) => document.querySelector(selector).textContent),
      lambdas: [document.querySelector('#lambda-1').textContent, document.querySelector('#lambda-2').textContent],
      explained: document.querySelector('#explained-value').textContent
    }))()`);
    assert.deepEqual(handcalc, { count: '4개 점', matrix: ['2.000', '1.000', '1.000', '2.000'], lambdas: ['3.000', '1.000'], explained: '75.0%' });

    await cdp.evaluate("document.querySelector('[data-explain=\"covariance\"]').click()");
    const textbookModal = await cdp.evaluate(`(() => {
      const modal = document.querySelector('#concept-modal');
      return {
        title: document.querySelector('#concept-modal-title').textContent,
        fields: [...modal.querySelectorAll('[data-modal-field]')].map((node) => node.textContent.trim()),
        hidden: modal.getAttribute('aria-hidden'),
        currentStep: document.querySelector('[data-inquiry-step][aria-current="step"]').dataset.inquiryStep
      };
    })()`);
    assert.equal(textbookModal.title, '공분산');
    assert.equal(textbookModal.fields.length, 6);
    assert.ok(textbookModal.fields.every((text) => text.length > 8), 'modal needs six substantial explanations');
    assert.equal(textbookModal.hidden, 'false');
    assert.equal(textbookModal.currentStep, '1');
    await cdp.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    const modalClosed = await cdp.evaluate(`(() => ({
      hidden: document.querySelector('#concept-modal').getAttribute('aria-hidden'),
      focusKey: document.activeElement.dataset.explain
    }))()`);
    assert.deepEqual(modalClosed, { hidden: 'true', focusKey: 'covariance' });

    await cdp.evaluate(`(() => {
      document.querySelector('#tab-2').click();
      document.querySelector('[data-pca-axis="x"]').click();
      document.querySelector('[data-pca-action="next"]').click();
      document.querySelector('[data-pca-action="next"]').click();
      document.querySelector('[data-pca-action="next"]').click();
    })()`);
    assert.match(await cdp.evaluate("document.querySelector('#pca-projection-verdict').textContent"), /겹칩니다/, 'X projection must show classification overlap');
    await cdp.evaluate("document.querySelector('[data-pca-axis=\"principal\"]').click()");
    assert.match(await cdp.evaluate("document.querySelector('#pca-projection-verdict').textContent"), /세 집단/, 'principal projection must preserve three groups');
    const projectionDot = await cdp.evaluate(`(() => {
      const line = document.querySelector('#pca-projection-lines line');
      const axis = document.querySelector('#pca-selected-axis');
      const residual = { x: Number(line.getAttribute('x1')) - Number(line.getAttribute('x2')), y: Number(line.getAttribute('y1')) - Number(line.getAttribute('y2')) };
      const direction = { x: Number(axis.getAttribute('x2')) - Number(axis.getAttribute('x1')), y: Number(axis.getAttribute('y2')) - Number(axis.getAttribute('y1')) };
      return residual.x * direction.x + residual.y * direction.y;
    })()`);
    assert.ok(Math.abs(projectionDot) < 0.01, `principal-axis projection line must be perpendicular (dot=${projectionDot})`);
    await cdp.evaluate("document.querySelector('[data-pca-action=\"reset\"]').click(); document.querySelector('[data-pca-action=\"auto\"]').click()");
    await waitFor(() => cdp.evaluate("Number(document.querySelector('#pca-projection-step').dataset.step) > 0"), 'PCA autoplay did not advance', 5000);
    await cdp.evaluate("document.querySelector('#tab-3').click()");
    const pausedPCAStep = await cdp.evaluate("Number(document.querySelector('#pca-projection-step').dataset.step)");
    await sleep(2100);
    assert.equal(await cdp.evaluate("Number(document.querySelector('#pca-projection-step').dataset.step)"), pausedPCAStep, 'PCA autoplay must stop after leaving lesson 2');

    await cdp.evaluate("document.querySelector('#tab-3').click()");
    await waitFor(() => cdp.evaluate("typeof Chart !== 'undefined' && document.querySelector('#distance-chart').width > 0"), 'Chart.js did not initialize');
    const textbookLesson3 = await cdp.evaluate(`(() => ({
      badge: document.querySelector('#settings-mode-badge').textContent,
      pTitle: document.querySelector('#lesson3-p-title').textContent,
      pqHidden: document.querySelector('#lesson3-pq-compare-box').classList.contains('hidden'),
      noteVisible: !document.querySelector('#lesson3-textbook-score-note').classList.contains('hidden')
    }))()`);
    assert.equal(textbookLesson3.badge, '교과서 기본 모드');
    assert.match(textbookLesson3.pTitle, /w\(D\)/, 'default Lesson 3 must use textbook w(D) notation');
    assert.equal(textbookLesson3.pqHidden, true, 'default Lesson 3 must hide raw P-Q force box');
    assert.equal(textbookLesson3.noteVisible, true, 'default Lesson 3 must show textbook w(d) normalization note');

    const gapMeaning = await cdp.evaluate(`(() => {
      document.querySelector('#opt-raw-pq-compare').click();
      document.querySelector('#opt-physics-terms').click();
      const slider = document.querySelector('#distance-slider');
      slider.value = '2';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        pqHidden: document.querySelector('#lesson3-pq-compare-box').classList.contains('hidden'),
        gap: document.querySelector('#similarity-gap').textContent,
        verdict: document.querySelector('#force-verdict').textContent
      };
    })()`);
    assert.equal(gapMeaning.pqHidden, false, 'checking opt-raw-pq-compare must show Lesson 3 P-Q comparison');
    assert.equal(gapMeaning.gap, '-0.181684');
    assert.match(gapMeaning.verdict, /척력/, 'Q > P with physics terms enabled needs repulsion wording');
    await cdp.evaluate("document.querySelector('#reset-curriculum-settings').click()");
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await sleep(250);
    const responsive = await cdp.evaluate(`(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      chart: document.querySelector('#distance-chart').clientWidth,
      wrapper: document.querySelector('.chart-wrap').clientWidth
    }))()`);
    assert.equal(responsive.overflow, 0, 'Chart resize must not create horizontal page overflow');
    assert.ok(responsive.chart <= responsive.wrapper, 'Chart canvas must stay inside its wrapper');

    await cdp.evaluate("document.querySelector('#tab-2').click()");
    const mobilePCA = await cdp.evaluate(`(() => {
      const sharedRect = document.querySelector('#shared-canvas').getBoundingClientRect();
      return {
        sharedWidth: sharedRect.width,
        sharedHeight: sharedRect.height,
        svg: document.querySelector('#pca-projection-svg').getBoundingClientRect().width,
        wrapper: document.querySelector('#pca-projection-svg').parentElement.getBoundingClientRect().width,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    })()`);
    assert.ok(Math.abs(mobilePCA.sharedWidth - mobilePCA.sharedHeight) <= 1, `mobile shared canvas must be 1:1 square (${mobilePCA.sharedWidth}x${mobilePCA.sharedHeight})`);
    assert.ok(mobilePCA.svg > 280 && mobilePCA.svg <= mobilePCA.wrapper + 1, 'PCA SVG must fill its mobile wrapper without overflowing');
    assert.equal(mobilePCA.overflow, 0, 'PCA mobile layout must not create page overflow');
    await cdp.evaluate("document.querySelector('#tab-4').click()");
    const mobileTSNESVG = await cdp.evaluate(`(() => {
      const tsneRect = document.querySelector('#tsne-canvas').getBoundingClientRect();
      return {
        tsneWidth: tsneRect.width,
        tsneHeight: tsneRect.height,
        viewBox: document.querySelector('#tsne-neighbor-svg').getAttribute('viewBox'),
        lowTransform: document.querySelector('#tsne-low-panel').getAttribute('transform'),
        width: document.querySelector('#tsne-neighbor-svg').getBoundingClientRect().width,
        height: document.querySelector('#tsne-neighbor-svg').getBoundingClientRect().height,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    })()`);
    assert.ok(Math.abs(mobileTSNESVG.tsneWidth - mobileTSNESVG.tsneHeight) <= 1, `mobile t-SNE canvas must be 1:1 square (${mobileTSNESVG.tsneWidth}x${mobileTSNESVG.tsneHeight})`);
    assert.equal(mobileTSNESVG.viewBox, '0 0 446 930', 't-SNE SVG must switch to a stacked mobile viewBox');
    assert.match(mobileTSNESVG.lowTransform, /translate\(-454 430\)/, 'low-dimensional map must stack below the high-dimensional map');
    assert.ok(mobileTSNESVG.height > mobileTSNESVG.width * 1.8, 'stacked SVG must reserve readable vertical space');
    assert.equal(mobileTSNESVG.overflow, 0, 't-SNE SVG mobile layout must not create page overflow');

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    const initialTSNE = await cdp.evaluate(`(() => {
      document.querySelector('#tab-4').click();
      const tsneRect = document.querySelector('#tsne-canvas').getBoundingClientRect();
      return {
        tsneWidth: tsneRect.width,
        tsneHeight: tsneRect.height,
        kl: Number(document.querySelector('#kl-value').textContent),
        same: document.querySelector('#same-pair-values').textContent,
        cross: document.querySelector('#cross-pair-values').textContent
      };
    })()`);
    assert.ok(Math.abs(initialTSNE.tsneWidth - initialTSNE.tsneHeight) <= 1, `desktop t-SNE canvas must be 1:1 square (${initialTSNE.tsneWidth}x${initialTSNE.tsneHeight})`);
    assert.ok(initialTSNE.kl > 0, 'initial actual KL must be positive');
    assert.match(initialTSNE.same, /p−q/, 'same-color pair inspector must be populated');
    assert.match(initialTSNE.cross, /p−q/, 'cross-color pair inspector must be populated');
    const svgPair = await cdp.evaluate(`(() => {
      document.querySelector('[data-tsne-svg-action="next"]').click();
      document.querySelector('[data-tsne-svg-action="next"]').click();
      return {
        step: Number(document.querySelector('#tsne-neighbor-step').dataset.step),
        p: Number(document.querySelector('#tsne-svg-p-value').textContent),
        q: Number(document.querySelector('#tsne-svg-q-value').textContent),
        gap: Number(document.querySelector('#tsne-svg-gap-value').textContent),
        crossP: Number(document.querySelector('#tsne-svg-cross-p-value').textContent),
        crossQ: Number(document.querySelector('#tsne-svg-cross-q-value').textContent),
        crossGap: Number(document.querySelector('#tsne-svg-cross-gap-value').textContent),
        kl: Number(document.querySelector('#tsne-svg-kl-value').textContent),
        formulaLive: document.querySelector('#tsne-svg-kl-formula-live').dataset.plainText || document.querySelector('#tsne-svg-kl-formula-live').textContent,
        attractFormula: document.querySelector('#tsne-svg-attract-formula').dataset.plainText || document.querySelector('#tsne-svg-attract-formula').textContent,
        repelFormula: document.querySelector('#tsne-svg-repel-formula').dataset.plainText || document.querySelector('#tsne-svg-repel-formula').textContent,
        forceCount: document.querySelectorAll('#tsne-force-arrows .tsne-svg-force').length
      };
    })()`);
    assert.equal(svgPair.step, 2);
    assert.ok([svgPair.p, svgPair.q, svgPair.gap, svgPair.crossP, svgPair.crossQ, svgPair.crossGap, svgPair.kl].every(Number.isFinite), 't-SNE SVG must expose finite same/cross P/Q/gap/KL values');
    assert.ok(svgPair.gap > 0 && svgPair.crossGap < 0, 'same-group pair must attract while cross-group pair repels in the mixed map');
    assert.match(svgPair.formulaLive, /log₂/, 'default step 2 must use textbook log₂ notation');
    assert.match(svgPair.attractFormula, /p·log₂\(p\/q\)/, 'default attraction example must show p*log₂(p/q)');
    assert.match(svgPair.repelFormula, /멀어짐/, 'default repulsion example must use textbook 멀어짐 wording');
    assert.ok(svgPair.forceCount >= 4, 'step 2 must draw attraction and repulsion force arrows');

    const extendedSvgPair = await cdp.evaluate(`(() => {
      document.querySelector('#opt-natural-log').click();
      document.querySelector('#opt-physics-terms').click();
      return {
        badge: document.querySelector('#settings-mode-badge').textContent,
        formulaLive: document.querySelector('#tsne-svg-kl-formula-live').dataset.plainText || document.querySelector('#tsne-svg-kl-formula-live').textContent,
        attractFormula: document.querySelector('#tsne-svg-attract-formula').dataset.plainText || document.querySelector('#tsne-svg-attract-formula').textContent,
        repelFormula: document.querySelector('#tsne-svg-repel-formula').dataset.plainText || document.querySelector('#tsne-svg-repel-formula').textContent
      };
    })()`);
    assert.equal(extendedSvgPair.badge, '확장 옵션 2개 켜짐');
    assert.match(extendedSvgPair.formulaLive, /ln\(p\/q\)/, 'natural log option must switch formula bar to ln');
    assert.match(extendedSvgPair.attractFormula, /p·ln\(p\/q\)/, 'natural log option must switch attraction formula to ln');
    assert.match(extendedSvgPair.repelFormula, /척력/, 'physics terms option must switch wording to 척력');
    await cdp.evaluate("document.querySelector('#reset-curriculum-settings').click()");
    await cdp.evaluate("document.querySelector('[data-tsne-svg-action=\"next\"]').click()");
    const svgMidStep = await cdp.evaluate(`(() => ({
      step: Number(document.querySelector('#tsne-neighbor-step').dataset.step),
      transform: document.querySelector('#tsne-low-points [data-tsne-point]').style.transform,
      kl: Number(document.querySelector('#tsne-svg-kl-value').textContent)
    }))()`);
    assert.equal(svgMidStep.step, 3);
    assert.match(svgMidStep.transform, /translate\([^0]/, 'KL step must move low-dimensional SVG points');
    assert.ok(svgMidStep.kl < svgPair.kl, `intermediate movement must lower SVG KL (${svgPair.kl} → ${svgMidStep.kl})`);
    await cdp.evaluate("document.querySelector('[data-tsne-svg-action=\"next\"]').click()");
    const svgFinalStep = await cdp.evaluate(`(() => ({
      step: Number(document.querySelector('#tsne-neighbor-step').dataset.step),
      kl: Number(document.querySelector('#tsne-svg-kl-value').textContent),
      forceCount: document.querySelectorAll('#tsne-force-arrows .tsne-svg-force').length
    }))()`);
    assert.equal(svgFinalStep.step, 4);
    assert.ok(svgFinalStep.kl < svgMidStep.kl, `final convergence must further lower SVG KL (${svgMidStep.kl} → ${svgFinalStep.kl})`);
    assert.equal(svgFinalStep.forceCount, 0, 'final converged state must clear temporary force arrows');
    await cdp.evaluate("document.querySelector('[data-tsne-svg-action=\"reset\"]').click(); document.querySelector('[data-tsne-svg-action=\"auto\"]').click()");
    await waitFor(() => cdp.evaluate("Number(document.querySelector('#tsne-neighbor-step').dataset.step) > 0"), 't-SNE SVG autoplay did not advance', 5000);
    await cdp.evaluate("document.querySelector('#tab-3').click()");
    const pausedTSNESVGStep = await cdp.evaluate("Number(document.querySelector('#tsne-neighbor-step').dataset.step)");
    await sleep(2100);
    assert.equal(await cdp.evaluate("Number(document.querySelector('#tsne-neighbor-step').dataset.step)"), pausedTSNESVGStep, 't-SNE SVG autoplay must stop after leaving lesson 4');
    await cdp.evaluate("document.querySelector('#tab-4').click()");
    await cdp.evaluate("document.querySelector('#tsne-toggle').click()");
    await advanceTSNEDeterministically(cdp, 65);
    await waitFor(() => cdp.evaluate("Number(document.querySelector('#epoch-value').textContent) >= 60"), 't-SNE did not advance');
    const optimizedKL = await cdp.evaluate("Number(document.querySelector('#kl-value').textContent)");
    assert.ok(optimizedKL < initialTSNE.kl, `actual KL must decrease (${initialTSNE.kl} → ${optimizedKL})`);
    await cdp.evaluate("document.querySelector('#tab-1').click()");
    const pausedEpoch = await cdp.evaluate("Number(document.querySelector('#epoch-value').textContent)");
    await sleep(350);
    await cdp.evaluate("document.querySelector('#tab-4').click()");
    await sleep(250);
    const paused = await cdp.evaluate(`(() => ({
      epoch: Number(document.querySelector('#epoch-value').textContent),
      button: document.querySelector('#tsne-toggle').textContent
    }))()`);
    assert.equal(paused.epoch, pausedEpoch, 't-SNE epoch must stay paused across tab changes');
    assert.match(paused.button, /계속하기/, 't-SNE must clearly offer resume after a tab change');
    await cdp.evaluate("document.querySelector('#tsne-toggle').click()");
    await advanceTSNEDeterministically(cdp, 2);
    await waitFor(() => cdp.evaluate(`Number(document.querySelector('#epoch-value').textContent) > ${pausedEpoch}`), 't-SNE did not resume');
    await cdp.evaluate("document.querySelector('#tsne-toggle').click(); document.querySelector('#tab-1').click()");

    const beforeKeyboard = await cdp.evaluate("Number(document.querySelector('#point-count').textContent.match(/\\d+/)[0])");
    await cdp.evaluate(`(() => {
      const canvas = document.querySelector('#shared-canvas');
      canvas.focus();
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    })()`);
    const keyboard = await cdp.evaluate(`(() => ({
      count: Number(document.querySelector('#point-count').textContent.match(/\\d+/)[0]),
      live: document.querySelector('#canvas-live').textContent
    }))()`);
    assert.equal(keyboard.count, beforeKeyboard + 1, 'Enter must add a point');
    assert.match(keyboard.live, /X 0\.15/, 'ArrowRight must move the keyboard-selected point');
    await cdp.evaluate("document.querySelector('#tab-2').click()");
    const shared = await cdp.evaluate(`(() => {
      const rect = document.querySelector('#shared-canvas').getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        count: Number(document.querySelector('#point-count').textContent.match(/\\d+/)[0]),
        parent: document.querySelector('#shared-canvas-card').parentElement.id,
        copies: document.querySelectorAll('#shared-canvas-card').length
      };
    })()`);
    assert.ok(Math.abs(shared.width - shared.height) <= 1, `desktop Tab 2 shared canvas must be 1:1 square (${shared.width}x${shared.height})`);
    assert.deepEqual({ count: shared.count, parent: shared.parent, copies: shared.copies }, { count: keyboard.count, parent: 'shared-slot-2', copies: 1 });
    assert.deepEqual(cdp.exceptions, [], 'No browser runtime exceptions are allowed');
    console.log('PASS: responsive resize, t-SNE lifecycle, keyboard input, and shared DOM verified');
  } finally {
    if (cdp?.socket) cdp.socket.close();
    if (browser.exitCode === null) {
      const exited = new Promise((resolve) => browser.once('exit', resolve));
      browser.kill();
      await Promise.race([exited, sleep(2000)]);
    }
    await new Promise((resolve) => server.close(resolve));
    if (profile.startsWith(os.tmpdir() + path.sep)) {
      await waitFor(() => {
        try { fs.rmSync(profile, { recursive: true, force: true }); return true; }
        catch (error) { if (error.code === 'EBUSY' || error.code === 'EPERM') return false; throw error; }
      }, 'Temporary browser profile stayed locked', 4000);
    }
  }
})().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

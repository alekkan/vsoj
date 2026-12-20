// NODE_PATH must resolve playwright. All club API calls use synthetic data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8765/';
const photos = process.env.SHOTS;
const num = 'AB12345678';
const code = 'VS4-' + 'A'.repeat(32);
const draft = 'VS4-' + 'D'.repeat(32);
async function exercise(browser, width, height) {
  const phone = width <= 900;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: phone,
    hasTouch: phone,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(7000);
  page.on('requestfailed', (r) => {
    if (r.failure()?.errorText !== 'net::ERR_ABORTED')
      console.error(width, r.failure()?.errorText, new URL(r.url()).pathname);
  });
  const errors = [];
  const issues = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const item = {
    num,
    plan: 4,
    revision: 1,
    balance: 4,
    history: [{ date: new Date().toISOString(), amount: 4, revision: 1 }],
  };
  await page.route('**/rest/v1/rpc/**', (route) => {
    const body = route.request().postDataJSON();
    if (route.request().url().endsWith('/vsoj_issue')) {
      assert.equal(body.staff_key, '1234');
      issues.push(body.quantity);
      return route.fulfill({
        json: Array.from({ length: body.quantity }, (_, i) => ({
          num: 'FACE00000' + i,
          code: 'VS' + body.pack + '-' + String(i + 1).repeat(32),
        })),
      });
    }
    if (body.code === draft) return route.fulfill({ status: 400, json: { message: 'NOT_FOUND' } });
    if (body.staff_key === '0000') return route.fulfill({ status: 400, json: { message: 'INVALID_KEY' } });
    if (body.change_by) {
      assert.equal(body.expected, item.revision);
      item.balance += body.change_by;
      item.history.unshift({
        revision: ++item.revision,
        date: new Date().toISOString(),
        amount: body.change_by,
      });
    }
    return route.fulfill({
      json: body.code
        ? item
        : {
            recent: Array.from({ length: 10 }, (_, i) => ({
              num: i ? 'EABCD0000' + i : num,
              amount: 4,
              balance: 4,
              updated: new Date().toISOString(),
            })),
          },
    });
  });
  const click = (action) => page.locator('dialog [data-action="' + action + '"]').click();
  const shot = async (name) => {
    if (photos && [320, 390, 1440].includes(width))
      await page.screenshot({ path: photos + '/' + width + '-' + name + '.jpg', quality: 80 });
  };
  const fits = async (label) => {
    const bad = await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll(
          '.sheet-scroll, .field-actions, .filters, .plan, .activity strong, .sheet-head',
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    );
    assert.deepEqual(bad, [], width + ' ' + label + ' ' + JSON.stringify(bad));
  };
  async function keyboard(selector, h, top) {
    const field = page.locator(selector);
    if (h) await field.focus();
    await page.evaluate(
      ({ h, top }) => {
        // Simulate Safari panning the page with a smaller visual viewport.
        for (const [k, v] of Object.entries({ height: h, offsetTop: top })) {
          if (h) Object.defineProperty(visualViewport, k, { value: v, configurable: true });
          else delete visualViewport[k];
        }
        visualViewport.dispatchEvent(new Event('resize'));
        visualViewport.dispatchEvent(new Event('scroll'));
      },
      { h, top },
    );
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    if (!h) return;
    for (const target of [field, page.locator('form button[type=submit]')]) {
      const box = await target.boundingBox();
      const bounds = await page.locator('.sheet-scroll').boundingBox();
      assert(
        box.y >= Math.max(top, bounds.y) - 1 &&
          box.y + box.height <= Math.min(top + h, bounds.y + bounds.height) + 1,
        JSON.stringify({ width, selector, box, bounds, top, h }),
      );
    }
    await fits(selector);
  }
  try {
    await page.addInitScript((draft) => {
      if (!sessionStorage.getItem('seed')) {
        localStorage.setItem('vsoj.cards.v1', JSON.stringify([{ code: draft, num: 'AB12345670' }]));
        sessionStorage.setItem('seed', '1');
      }
    }, draft);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.activity');
    await page.waitForFunction(() => !localStorage.getItem('vsoj.cards.v1'));
    assert.equal(
      await page
        .locator('#passes button, [data-pack], [data-action=create], .wallet[data-action=wallet]:visible')
        .count(),
      0,
    );
    assert.equal(await page.locator('#passes a').count(), 1);
    assert.equal(await page.getAttribute('#passes a', 'href'), 'tel:+79151962676');
    assert.deepEqual(issues, []);
    await page.evaluate(() => document.fonts.ready);
    await fits('home');
    await shot('home');
    await page.locator('#passes').scrollIntoViewIfNeeded();
    await shot('plans');
    await page.goto(base + '#card=' + draft);
    await page.waitForFunction(
      () => document.querySelector('.visit-status').textContent === 'Карта не найдена',
    );
    assert.equal(await page.locator('#visit-history:visible').count(), 0);
    await page.click('#visit-hide');
    if (phone) {
      await page.click('#burger');
      await page.click('.trainer-link');
    } else await page.click('footer button');
    await page.fill('#trainer-key', '0000');
    await page.click('#login [type=submit]');
    await page.waitForSelector('.error:not(:empty)');
    await page.fill('#trainer-key', '1234');
    await keyboard('#trainer-key', 205, 31);
    await shot('keyboard');
    await page.click('#login [type=submit]');
    await keyboard(null, 0, 0);
    await page.waitForSelector('[data-num]');
    await shot('desk');
    await fits('dashboard');
    await click('manual');
    await page.fill('#card-code', '№ AB123 45678');
    await keyboard('#card-code', 168, 15);
    await page.click('#lookup [type=submit]');
    await keyboard(null, 0, 0);
    await page.waitForSelector('#visit-count');
    await shot('manage');
    await page.click('[data-step="1"]');
    assert.equal(await page.inputValue('#visit-count'), '5');
    await page.fill('#visit-count', '2');
    await keyboard('#visit-count', 270, 60);
    await shot('add');
    await keyboard('#visit-count', 132, 25);
    await page.click('#credit [type=submit]');
    await keyboard(null, 0, 0);
    await click('commit');
    for (const n of [6, 5]) {
      await page.waitForSelector('#credit');
      assert.equal(item.balance, n);
      await click('debit');
      await click('commit');
    }
    await page.waitForSelector('#credit');
    assert.equal(item.balance, 4);
    await click('trainer');
    await click('printOptions');
    await shot('issue');
    assert.deepEqual(issues, []);
    await page.click('#batch [type=submit]');
    await page.waitForSelector('.download-card:visible');
    assert.deepEqual(issues, [1]);
    await click('trainer');
    await click('reopen');
    await page.waitForSelector('.download-card:visible');
    assert.deepEqual(issues, [1]);
    await click('trainer');
    await click('printOptions');
    await page.selectOption('#batch [name=quantity]', '4');
    await page.click('#batch [type=submit]');
    await page.waitForSelector('.mini-sheet canvas');
    assert.equal(await page.locator('.print-sheet canvas').count(), 4);
    assert.deepEqual(issues, [1, 4]);
    await click('trainer');
    await click('logout');
    await page.goto(base + '#card=' + code);
    await page.click('#visit-history');
    await page.waitForSelector('.zoom-code:visible');
    await shot('pass');
    await page.click('.zoom-code');
    await page.waitForSelector('canvas[width="720"]');
    await fits('pass');
    await page.click('.close');
    await page.click('header [data-action=wallet]');
    await page.waitForSelector('.zoom-code:visible');
    await page.click('.close');
    await page.goto(base + 'cards.html');
    await page.waitForURL(base + '#passes');
    await page.waitForSelector('.activity');
    await fits('redirect');
    assert.deepEqual(errors, []);
    console.log('OK', width, height);
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const [w, h] of [
      [390, 844],
      [320, 568],
      [360, 740],
      [430, 932],
      [844, 390],
      [768, 1024],
      [1440, 900],
    ]) {
      try {
        await exercise(browser, w, h);
      } catch (e) {
        console.error(w, e.message.slice(0, 480));
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
})();

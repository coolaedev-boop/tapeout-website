// Tests the built site in headless Chrome. Start `node serve.mjs` first.
//   node tools/check.mjs <folder with puppeteer-core in node_modules> <folder for pictures>
import { createRequire } from 'node:module';
import path from 'node:path';

const [, , modules, pictures] = process.argv;
const puppeteer = createRequire(path.join(modules, 'x.js'))('puppeteer-core');
const site = 'http://localhost:4173', log = [];
const ok = (name, pass, extra = '') => log.push(`${pass ? 'pass' : 'FAIL'}  ${name}${extra === '' ? '' : ': ' + extra}`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']
});

async function visit(url, width, height, o = {}) {
  const context = await browser.createBrowserContext(), page = await context.newPage();
  page.problems = []; page.weight = 0;
  page.on('pageerror', e => page.problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.problems.push(m.text()); });
  page.on('response', r => { if (r.status() < 300) page.weight += +r.headers()['content-length'] || 0; });
  await page.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
  if (o.still) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (o.nojs) await page.setJavaScriptEnabled(false);
  await page.goto(site + url, { waitUntil: 'load' });
  await wait(o.wait ?? 2600);
  return page;
}
const number = page => page.evaluate(() => +document.documentElement.dataset.n);

// Every combination of the switches, against a plain count of how many are on.
async function adder(width, height, count, still) {
  const page = await visit('/', width, height, { still }), wrong = [];
  for (let c = 0; c < 1 << count; c++) {
    const switches = await page.$$('#hero-board .flip:not([hidden])');
    if (switches.length !== count) { wrong.push(`${switches.length} switches`); break; }
    for (let i = 0; i < count; i++) {
      const on = await switches[i].evaluate(e => e.getAttribute('aria-pressed') === 'true');
      if (on !== !!(c >> i & 1)) await switches[i].evaluate(e => e.click());
    }
    await wait(still ? 80 : 1500);
    const want = [...c.toString(2)].filter(x => x === '1').length, got = await number(page);
    if (got !== want) wrong.push(`${c} gave ${got}, not ${want}`);
  }
  ok(`adder at ${width}${still ? ' with reduced motion' : ''}, ${1 << count} combinations`, !wrong.length, wrong.join(', '));
  ok(`no script errors at ${width}`, !page.problems.length, page.problems.join(' | '));
  return page;
}

const tests = {
  async desktop() {
    const page = await adder(1440, 900, 3); await wait(900);
    ok('the result is announced', /display reads 3/.test(await page.$eval('#hero-says', e => e.textContent)));
  },
  tablet: () => adder(820, 1100, 3),
  phone: () => adder(390, 844, 2),
  still: () => adder(1280, 800, 3, true),
  async keyboard() {
    const page = await visit('/', 1440, 900), order = [], hidden = [];
    ok('one switch comes on by itself', await number(page) === 1);
    for (let i = 0; i < 34; i++) {
      await page.keyboard.press('Tab');
      const [name, shown] = await page.evaluate(() => {
        const e = document.activeElement, r = e.getBoundingClientRect(), c = getComputedStyle(e);
        return [e.getAttribute('aria-label') || e.textContent.trim().slice(0, 24) || e.querySelector('img')?.alt || e.type || e.tagName, e === document.body || r.width > 4 && c.outlineStyle !== 'none'];
      });
      if (!shown) hidden.push(name);
      if (name === 'Switch A' && !order.includes(name)) { await page.keyboard.press('Space'); await wait(1500); ok('Space flips a switch', await number(page) === 2); }
      order.push(name);
    }
    ok('focus is always visible', !hidden.length, hidden.join(', '));
    log.push('      tab order: ' + order.join(', '));
    await page.focus('#t-logic'); await page.keyboard.press('ArrowRight');
    ok('arrow keys change the workbench', await page.evaluate(() => !document.querySelector('#p-assemble').hidden && document.querySelector('#p-logic').hidden && document.activeElement.id === 't-assemble'));
  },
  async form() {
    const page = await visit('/?utm_source=you%22tube<x>', 1200, 800), note = () => page.$eval('.join .note', e => e.textContent), send = () => page.click('.join button');
    await send(); ok('empty address', /first/.test(await note()));
    await page.type('#hero-email', 'bad@'); await send(); ok('bad address', /incomplete/.test(await note()));
    await page.$eval('#hero-email', e => { e.value = ''; });
    ok('the source label is cleaned', await page.$eval('[name="fields[source]"]', e => e.value) === 'youtubex');
    const open = await page.$eval('.join', e => e.dataset.open === 'yes'), sent = [];
    // Nothing may leave this computer: a test address would land on the real list.
    await page.setRequestInterception(true);
    page.on('request', r => { if (r.url().startsWith('data:') || r.url().startsWith(site) && r.method() === 'GET') return r.continue(); sent.push([r.method(), r.url(), r.postData() ?? '']); return r.abort(); });
    await page.type('#hero-email', 'someone@example.com');
    if (open) {
      await send().catch(() => {}); await wait(800);
      ok('a good address would go to the list, once, with its source', sent.length === 1 && sent[0][0] === 'POST' && /kit\.com|convertkit\.com/.test(new URL(sent[0][1]).host) && /someone(%40|@)example\.com/.test(sent[0][2]) && /youtubex/.test(sent[0][2]), JSON.stringify(sent).slice(0, 200));
    } else {
      await send(); await wait(400);
      ok('while the list is closed, it says nothing was saved', !sent.length && /nothing was saved/.test(await note()) && page.url().includes('utm_source'));
    }
  },
  async noScript() {
    const page = await visit('/', 1440, 900, { nojs: true });
    await page.screenshot({ path: pictures + '/nojs.png' });
    const html = await page.content();
    ok('without scripts the form and all three benches are still there', html.includes('email_address') && !/role="tabpanel"[^>]*hidden/.test(html));
  },
  async film() {
    const page = await visit('/', 1440, 900); log.push(`      first load: ${Math.round(page.weight / 1024)} KB`);
    await page.$eval('.film', e => e.scrollIntoView({ behavior: 'instant' })); await wait(9000);
    ok('the film plays once, then offers a replay', await page.$eval('.film video', v => v.ended) && !await page.$eval('[data-replay]', e => e.hidden));
  },
  async filmStill() {
    const page = await visit('/', 1440, 900, { still: true });
    await page.$eval('.film', e => e.scrollIntoView()); await wait(800); await page.screenshot({ path: pictures + '/still.png' });
    ok('with reduced motion the film waits', await page.$eval('.film video', v => v.paused) && !await page.$eval('[data-replay]', e => e.hidden));
  },
  async widths() {
    for (const w of [320, 360, 768, 1024, 1920]) {
      const page = await visit('/', w, 800, { wait: 900 });
      const [wide, out] = await page.evaluate(() => {
        const W = innerWidth, items = [...document.querySelectorAll('h1,h2,h3,p,a,button,input,summary')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.matches('.sr,.skip') && (r.right > W + 1 || r.left < -1); });
        return [document.documentElement.scrollWidth > W, items.map(e => e.textContent.trim().slice(0, 20) || e.tagName)];
      });
      ok(`fits at ${w}`, !wide && !out.length, out.join(' | ')); await page.screenshot({ path: `${pictures}/w${w}.png` }); await page.browserContext().close();
    }
  },
  async links() {
    const seen = new Set(), outside = new Set(), bad = [];
    for (const u of ['/', '/speed/', '/press/', '/privacy/', '/thanks/', '/confirmed/']) {
      const html = await (await fetch(site + u)).text(); if (html.includes('{{')) bad.push(u + ' has an empty slot');
      for (const [, h] of html.matchAll(/(?:href|src|srcset|poster)="([^"]+)"/g)) {
        if (/^https?:/.test(h)) outside.add(h);
        else if (h[0] === '/' && !seen.has(h)) { seen.add(h); const r = await fetch(site + h.split('#')[0]); if (r.status !== 200) bad.push(h); await r.body?.cancel(); }
      }
    }
    ok(`${seen.size} inside links and files work`, !bad.length, bad.join(' ')); log.push('      outside links: ' + [...outside].join(' '));
    const r = await fetch(site + '/discord', { redirect: 'manual' }); ok('/discord goes to the invite', /^https:\/\/discord\.gg\//.test(r.headers.get('location')));
    ok('a wrong address gives the 404 page', (await fetch(site + '/nope')).status === 404);
  },
  async manual() {
    const page = await visit('/manual/', 1200, 800, { wait: 1500 }); await page.screenshot({ path: pictures + '/manual.png' });
    ok('the manual opens', !page.problems.length, page.problems.join(' | '));
  }
};
await Promise.all(Object.entries(tests).map(([name, run]) => run().catch(e => ok(name + ' crashed', false, e.message))));
await browser.close();
console.log(log.join('\n')); if (log.some(l => l.startsWith('FAIL'))) process.exitCode = 1;

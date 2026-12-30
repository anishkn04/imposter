// From the repo root with Chromium installed:
// npm install --prefix /tmp/imposter-tests playwright-core@1.56.1
// NODE_PATH=/tmp/imposter-tests/node_modules node --test tests/game.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { chromium } = require("playwright-core");

test("font worker falls through to the network when Cache Storage rejects access", async () => {
  const events = {};
  const scope = "https://example.org/imposter/";
  const blocked = async () => { throw new Error("Storage denied"); };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../font-cache-sw.js"), "utf8"), {
    URL, caches: {open: blocked, keys: blocked},
    fetch: async request => new Response(request.url),
    self: {registration: {scope}, skipWaiting() {}, clients: {claim() {}},
      addEventListener(type, handler) { events[type] = handler; }}
  });
  let result;
  for (const stage of ["install", "activate"]) {
    events[stage]({waitUntil(promise) { result = promise; }});
    await result;
  }
  const request = new Request(scope + "assets/fonts/roboto-latin-0a44e0bb6ba5.woff2");
  events.fetch({request, respondWith(promise) { result = promise; }});
  assert.equal(await (await result).text(), request.url);
});

test("one-phone game in Chromium", async t => {
  const server = http.createServer((req, res) => {
    const file = req.url === "/imposter/" ? "index.html" : req.url.slice("/imposter/".length);
    if (!/^index\.html$|^font-cache-sw\.js$|^assets\/fonts\/[\w-]+\.woff2$/.test(file)) {
      res.writeHead(204).end();
      return;
    }
    res.setHeader("Content-Type", file.endsWith(".js") ? "text/javascript" :
      file.endsWith(".woff2") ? "font/woff2" : "text/html; charset=utf-8");
    fs.createReadStream(path.join(__dirname, "..", file)).pipe(res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/imposter/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" });
  t.after(() => browser.close());
  const errors = [];
  const page = await browser.newPage({viewport: {width: 320, height: 640}, reducedMotion: "reduce"});
  page.setDefaultTimeout(3000);
  page.on("pageerror", e => errors.push(e.message));
  const alerts = [];
  page.on("dialog", async dialog => { alerts.push(dialog.message()); await dialog.accept(); });
  const loc = selector => page.locator(selector);
  const click = selector => loc(selector).click();
  const button = name => page.getByRole("button", {name, exact:true}).click();
  const text = selector => loc(selector).textContent();
  const key = value => page.keyboard.press(value);
  const focus = async selector => assert(await loc(selector).evaluate(el => el === document.activeElement), selector);
  async function layout() {
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("body, main, .screen.active *")]
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1 && !el.matches("input,select"))
      .map(el => el.id || el.className)), []);
  }
  await page.clock.install();
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto(url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  assert.equal(await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys())
    .filter(r => r.url.endsWith(".woff2")).length), 2);
  await page.evaluate(() => {
    localStorage.setItem("nepali_imposter_vault_players", '[null, " ", "A", "a"]');
    localStorage.setItem("nepali_imposter_vault_custom", '{"all":["x","y"],"Nepali Food":[],"bad":1,"empty":["A","a"]}');
  });
  await page.reload();
  assert.equal(await loc("#category-select option").count(), 11);
  assert.equal(await text("#player-count"), "4");
  await click("summary");
  await layout();
  await click("summary");
  await click("#mute-btn");
  await click("#toggle-spice-btn");
  await button("Add an imposter");
  await button("Remove an imposter");
  await button("Add an imposter");
  await button("Remove Rohan");
  assert.equal(await text("#imposter-count-val"), "1");
  await button("Remove Sita");
  assert.match(alerts.pop(), /Minimum/);
  for (const name of [" ", " aAYUSH ", "W".repeat(14)]) {
    await loc("#new-player-name").fill(name);
    await button("Add");
  }
  assert.equal(alerts.length, 2);
  assert.equal(await text("#player-count"), "4");
  await click("#custom-open");
  await key("Escape");
  await focus("#custom-open");
  await click("#custom-open");
  await button("Cancel");
  await click("#custom-open");
  const title = "P".repeat(60);
  const word = "Café" + "W".repeat(32);
  for (const [name, words] of [[" ALL ", "a,b"], ["nepali food", "a,b"], ["__proto__", "a,b"],
                              [title, "Café, CAFE\u0301, "], [title, `${word}, दोस्रो`]]) {
    await loc("#custom-cat-title").fill(name);
    await loc("#custom-cat-words").fill(words);
    await button("Save");
  }
  assert.equal(alerts.length, 6);
  assert.equal(await loc("#category-select").inputValue(), title);
  await page.reload();
  await loc("#category-select").selectOption(title);
  await loc("#timer-duration-select").selectOption("60");
  await click("#toggle-spice-btn");
  await layout();

  async function round(check = false) {
    await button("Start Game");
    assert(await loc("footer").isHidden());
    for (let i = 0; i < 4; i++) {
      await focus("#transit-progress");
      if (check) await layout();
      await key("Tab");
      await key("Enter");
      await focus("#decrypt-progress");
      await key("Tab");
      await focus("#decrypt-deck");
      if (check && i === 1) {
        await loc("#decrypt-deck").hover();
        await page.mouse.down();
        await page.clock.runFor(1300);
        assert.equal(await text("#payload-word"), word);
        await page.mouse.up();
        assert.equal(await text("#payload-word"), "");
        await page.keyboard.down("Enter");
        await page.clock.runFor(1300);
        await key("Tab");
        await page.keyboard.up("Enter");
        assert.equal(await text("#payload-word"), "");
        await key("Shift+Tab");
      }
      await page.keyboard.down("Space");
      await page.clock.runFor(1300);
      const label = await loc("#decrypt-deck").getAttribute("aria-label");
      assert(label.includes(i ? word : "Imposter"));
      assert.equal(await text("#payload-word"), i ? word : "");
      if (check) await layout();
      await page.keyboard.up("Space");
      assert.equal(await text("#payload-word"), "");
      assert.match(await loc("#decrypt-deck").getAttribute("aria-label"), /^Hold/);
      await key("Tab");
      await key("Enter");
    }
    await focus("#screen-play h2");
    if (check) await layout();
  }
  await round(true);
  await click("#btn-timer-toggle");
  const paused = await text("#timer-display");
  await page.clock.fastForward(65000);
  assert.equal(await text("#timer-display"), paused);
  await button("Resume");
  await button("Vote & Eliminate");
  await focus("#screen-voting h2");
  await layout();
  assert.equal(await loc(".vote-item").first().evaluate(el => getComputedStyle(el).color), "rgb(230, 224, 233)");
  await button("Back to Discussion");
  await button("Resume");
  await page.clock.fastForward(61000);
  assert.equal(await text("#timer-display"), "00:00");
  assert(await loc("#btn-timer-toggle").isDisabled());
  await button("Reset");
  assert.equal(await text("#timer-display"), "01:00");
  await button("Start");
  await page.clock.fastForward(2100);
  assert.equal(await text("#timer-display"), "00:58");
  for (const guess of ["C", word + "x", `  ${word.toUpperCase().normalize("NFD")} `, null, false]) {
    await button("Vote & Eliminate");
    await button(guess === false ? "Sita" : "Aayush");
    if (guess !== false) {
      await focus("#guess-imposter-name");
      await layout();
      await loc("#imposter-guess-input").fill("  ");
      await button("Submit Guess");
      await focus("#imposter-guess-input");
      assert(await text("#guess-error"));
      if (guess) {
        await loc("#imposter-guess-input").fill(guess);
        await key("Enter");
      } else await button("I Give Up (Civilians Win)");
    }
    await focus("#results-headline");
    assert.equal(await text("#results-headline"), guess === false ? "Imposters Win" :
      guess?.startsWith(" ") ? "Imposter Steals Win" : "Civilians Win");
    await layout();
    await button("Play Again");
    await focus("#new-player-name");
    assert.equal(await text("#result-secret-word"), "");
    if (guess !== false) {
      await loc("#timer-duration-select").selectOption("0");
      await round();
      assert(await loc("#timer-box").isHidden());
    }
  }
  assert.equal(await text("#score-counter"), "Civ 3 : 2 Imp");

  const fallback = await browser.newPage({ serviceWorkers:"block", hasTouch:true, viewport:{width:360,height:720} });
  fallback.on("pageerror", e => errors.push(e.message));
  await fallback.addInitScript(() => {
    for (const prop of ["caches","localStorage"]) Object.defineProperty(window, prop, { get() { throw new Error("blocked"); } });
  });
  await fallback.route("**/material-symbols*.woff2", route => route.abort());
  await fallback.goto(url);
  await fallback.evaluate(() => document.fonts.ready);
  assert(await fallback.locator("#mute-fallback").isVisible());
  assert.equal(await fallback.locator(".material-symbols-outlined:visible").count(), 0);
  await fallback.getByRole("button", {name:"Start Game"}).tap();
  await fallback.locator("#slider-thumb").tap();
  assert(await fallback.locator("#decrypt-deck").isVisible());
  const touch = await fallback.context().newCDPSession(fallback);
  const box = await fallback.locator("#decrypt-deck").boundingBox();
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  for (const type of ["touchCancel", "touchEnd"]) {
    await touch.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[point]});
    await fallback.locator("#secret-payload").waitFor({timeout:3000});
    await touch.send("Input.dispatchTouchEvent", {type, touchPoints:[]});
    await fallback.locator("#secret-payload").waitFor({state:"hidden", timeout:1000});
    assert.match(await fallback.locator("#decrypt-deck").getAttribute("aria-label"), /^Hold/);
  }
  assert.deepEqual(errors, []);
});

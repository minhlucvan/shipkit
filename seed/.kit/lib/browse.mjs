// A browser for the judge, with no dependencies: drives the installed Chrome (or Chromium, Edge) over the
// DevTools protocol. One call runs a list of steps against one page and prints what it saw; the profile lives in
// .kit/state/browser, so storage survives between calls the way it does for a returning user.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { file, underTest } from './store.mjs';

const CANDIDATES = [
  process.env.KIT_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

export const STEPS = {
  'goto URL': 'open a page',
  'size WxH': 'set the viewport, e.g. 375x812 for a phone (default 1280x800)',
  'click SELECTOR': 'click the first match',
  'type SELECTOR TEXT': 'focus, clear and type as a user would (input events per character)',
  'press KEY': 'Enter, Tab, Escape, Backspace, ArrowDown...',
  'select SELECTOR VALUE': 'choose an option',
  'wait MS|SELECTOR': 'wait for time, or for an element to appear',
  'text [SELECTOR]': 'print the visible text (the whole page by default)',
  'eval JS': 'print the value of an expression in the page',
  'expect SELECTOR TEXT': 'fail unless the element\'s visible text contains TEXT (what the user must see)',
  'shot NAME': 'save a screenshot to the evidence folder as NAME.png',
  'pdf NAME': 'print the page as the user would (A4) to NAME.pdf',
  'offline on|off': 'cut or restore the network',
  'reload': 'reload the page',
};

export function chrome() {
  return CANDIDATES.find((p) => fs.existsSync(p)) || null;
}

/** Parse "type #client Công ty ABC" into ['type', '#client', 'Công ty ABC']. */
export function parseStep(line) {
  const t = line.trim();
  const sp = t.indexOf(' ');
  const verb = sp < 0 ? t : t.slice(0, sp);
  const rest = sp < 0 ? '' : t.slice(sp + 1).trim();
  if (['type', 'select', 'expect'].includes(verb)) {
    const m = rest.match(/^(\S+)\s+([\s\S]*)$/);
    return [verb, m ? m[1] : rest, m ? m[2] : ''];
  }
  return [verb, rest];
}

const KEYS = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Delete: 46 };

/** How long Chrome may take to open its debugging port, in seconds: 60, as a busy machine needs (four suites at
 * once took more than 10 s). Only under the test runner KIT_CHROME_WAIT_S sets it, so a test need not wait a minute. */
export const startCeiling = () => (underTest() && Number(process.env.KIT_CHROME_WAIT_S) > 0 ? Number(process.env.KIT_CHROME_WAIT_S) : 60);

/** Wait for Chrome's debugging port, polling every 100 ms up to the ceiling. Past a twentieth of it (3 s) it says
 * once that it waits. Returns the page's socket and the seconds it took; past the ceiling, a named state: the
 * browser did not start (`browserStart`), which is not a failure of the code. Never retries the run. */
async function connect(port) {
  const ceiling = startCeiling();
  const t0 = Date.now();
  let said = false;
  while (Date.now() - t0 < ceiling * 1000) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
      const page = list.find((x) => x.type === 'page');
      if (page) return { url: page.webSocketDebuggerUrl, seconds: (Date.now() - t0) / 1000, said };
    } catch {}
    if (!said && Date.now() - t0 >= ceiling * 50) {
      said = true;
      process.stderr.write('waiting for Chrome to start…\n');
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Object.assign(new Error(`Chrome did not start in ${ceiling} s: the machine is busy, or Chrome is missing or broken`), { browserStart: true });
}

/** How long Chrome may take over one thing once started (opening its socket, a command, a load), in seconds: 30.
 * Only under the test runner KIT_CHROME_STEP_S sets it (I-20261220-78: a stuck Chrome hung kit check and the judge). */
export const stepCeiling = () => (underTest() && Number(process.env.KIT_CHROME_STEP_S) > 0 ? Number(process.env.KIT_CHROME_STEP_S) : 30);

/** `p`, or past the step ceiling a named state: Chrome stopped answering during `what` (`browserStuck`), which is not
 * a failure of the code. Never retried. */
function within(p, what) {
  const s = stepCeiling();
  let timer;
  const out = new Promise((_, j) => {
    timer = setTimeout(() => j(Object.assign(new Error(`Chrome stopped answering after ${s} s (${what}): the machine is busy, or Chrome is stuck`), { browserStuck: true })), s * 1000);
  });
  return Promise.race([p, out]).finally(() => clearTimeout(timer));
}

/** A port nobody listens on now: browse never meets another call's Chrome on a port it guessed. */
function freePort() {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });
}

/** Where --out saves: an absolute path as given, a relative one under the project. */
export const outDir = (out) => (out ? path.resolve(file(), out) : '');

/** Run steps; returns { lines, files, errors }. */
export async function browse(steps, { out = '', headless = true } = {}) {
  if (typeof WebSocket === 'undefined') throw new Error('kit browse needs Node 22 or newer');
  const bin = chrome();
  if (!bin) throw new Error('no Chrome, Chromium or Edge found: install one, or set KIT_CHROME to its path');
  const profile = file('.kit', 'state', 'browser');
  fs.mkdirSync(profile, { recursive: true });
  const port = await freePort();
  const proc = spawn(bin, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', ...(headless ? ['--headless=new'] : []), 'about:blank'], { stdio: 'ignore' });
  const lines = [];
  const files = [];
  const errors = [];
  let ws;
  try {
    const up = await connect(port);
    if (up.said) lines.push(`Chrome started in ${up.seconds.toFixed(1)} s`);
    ws = new WebSocket(up.url);
    await within(
      new Promise((r, j) => {
        ws.onopen = r;
        ws.onerror = () => j(new Error('could not connect to Chrome'));
      }),
      'connecting',
    );
    let doing = 'opening the page';
    let n = 0;
    const waiting = new Map();
    const events = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && waiting.has(d.id)) {
        const { res, rej } = waiting.get(d.id);
        waiting.delete(d.id);
        d.error ? rej(new Error(d.error.message)) : res(d.result);
      } else if (d.method) events.push(d);
      if (d.method === 'Runtime.exceptionThrown') errors.push(`page error: ${d.params.exceptionDetails?.exception?.description?.split('\n')[0] || d.params.exceptionDetails?.text}`);
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(`console.error: ${d.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    };
    const send = (method, params = {}) =>
      within(
        new Promise((res, rej) => {
          const id = ++n;
          waiting.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        }),
        doing,
      );
    const evaluate = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] || 'script error');
      return r.result.value;
    };
    const settle = async () => {
      for (let i = 0; i < 50; i++) {
        if ((await evaluate('document.readyState')) === 'complete') break;
        await new Promise((r) => setTimeout(r, 100));
      }
      await new Promise((r) => setTimeout(r, 150));
    };
    const box = async (sel) => {
      const b = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (!b) throw new Error(`nothing matches ${sel}`);
      return b;
    };
    const key = async (k) => {
      const code = KEYS[k];
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, windowsVirtualKeyCode: code, ...(k === 'Enter' ? { text: '\r' } : {}) });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code });
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const dir = outDir(out);
    if (dir) fs.mkdirSync(dir, { recursive: true });
    for (const raw of steps) {
      if (!raw.trim() || raw.trim().startsWith('#')) continue;
      const [verb, a, b] = parseStep(raw);
      doing = raw.trim().slice(0, 80);
      try {
        if (verb === 'goto') {
          await send('Page.navigate', { url: a });
          await settle();
        } else if (verb === 'reload') {
          await send('Page.reload');
          await settle();
        } else if (verb === 'size') {
          const [w, h] = a.split('x').map(Number);
          await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w < 600 ? 2 : 1, mobile: w < 600 });
        } else if (verb === 'click') {
          const p = await box(a);
          for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
          await new Promise((r) => setTimeout(r, 150));
        } else if (verb === 'type') {
          const p = await box(a);
          for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 3 });
          await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(a)}); e.focus(); if ('select' in e) e.select(); })()`);
          await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', windowsVirtualKeyCode: 8 });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', windowsVirtualKeyCode: 8 });
          for (const ch of b) await send('Input.insertText', { text: ch });
          await new Promise((r) => setTimeout(r, 100));
        } else if (verb === 'press') await key(a);
        else if (verb === 'select') {
          await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(a)}); e.value = ${JSON.stringify(b)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
        } else if (verb === 'wait') {
          if (/^\d+$/.test(a)) await new Promise((r) => setTimeout(r, Math.min(Number(a), 10000)));
          else {
            let ok = false;
            for (let i = 0; i < 50 && !ok; i++) {
              ok = await evaluate(`!!document.querySelector(${JSON.stringify(a)})`);
              if (!ok) await new Promise((r) => setTimeout(r, 100));
            }
            if (!ok) throw new Error(`${a} did not appear within 5s`);
          }
        } else if (verb === 'text') lines.push(`text ${a || 'page'}:\n${await evaluate(`(document.querySelector(${JSON.stringify(a || 'body')})||{innerText:'(nothing matches)'}).innerText`)}`);
        else if (verb === 'expect') {
          const seen = await evaluate(`(document.querySelector(${JSON.stringify(a)})||{innerText:null}).innerText`);
          if (seen == null) throw new Error(`nothing matches ${a}`);
          const norm = (x) => x.replace(/\s+/g, ' ').trim();
          if (!norm(seen).includes(norm(b))) throw new Error(`expected "${b}" in ${a}, saw "${norm(seen).slice(0, 160)}"`);
          lines.push(`ok ${a} shows "${b}"`);
        } else if (verb === 'eval') lines.push(`eval ${a}\n= ${JSON.stringify(await evaluate(a))}`);
        else if (verb === 'shot' || verb === 'pdf') {
          if (!dir) throw new Error('give --out team/judge/<bet> to save evidence');
          const name = path.join(dir, `${a.replace(/[^\w.-]+/g, '-')}.${verb === 'shot' ? 'png' : 'pdf'}`);
          const r = verb === 'shot' ? await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }) : await send('Page.printToPDF', { paperWidth: 8.27, paperHeight: 11.69, printBackground: true, preferCSSPageSize: true });
          fs.writeFileSync(name, Buffer.from(r.data, 'base64'));
          files.push(path.isAbsolute(out) ? name : path.relative(file(), name));
          if (verb === 'pdf') {
            const pages = (Buffer.from(r.data, 'base64').toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
            lines.push(`pdf ${a}: ${pages} page(s)`);
          }
        } else if (verb === 'offline') await send('Network.emulateNetworkConditions', { offline: a === 'on', latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        else throw new Error(`unknown step "${verb}": ${Object.keys(STEPS).join(', ')}`);
        if (verb === 'offline') await send('Network.enable');
      } catch (e) {
        if (e.browserStuck) throw e; // the browser, not the step: its own state, as a Chrome that did not start
        errors.push(`step "${raw.trim()}": ${e.message}`);
        break;
      }
    }
  } finally {
    try {
      ws?.close();
    } catch {}
    proc.kill();
  }
  return { lines, files, errors };
}

// Exemplar: a surface. Thin: parse the input with the contract, call core with what adapters provide, render.
import http from 'node:http';
import { now } from '../adapters/clock.mjs';
import { parseGreetingRequest } from '../contracts/greeting.mjs';
import { greet } from '../core/greeting.mjs';

const port = Number(process.env.PORT || 4000);

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/') return res.writeHead(404).end('not found');
    const name = url.searchParams.get('name');
    if (name === null) return res.writeHead(200, { 'content-type': 'text/html' }).end('<form><input name="name" placeholder="Your name"><button>Greet me</button></form>');
    const parsed = parseGreetingRequest({ name, at: now() });
    if (!parsed.ok) return res.writeHead(400, { 'content-type': 'text/plain' }).end(parsed.error);
    res.writeHead(200, { 'content-type': 'text/plain' }).end(greet(parsed.value).text);
  })
  .listen(port, () => console.log(`listening on http://localhost:${port}`));

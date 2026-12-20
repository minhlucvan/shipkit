// An app port for a test project (I-20261220-88). A port the OS picked on listen(0) and let go is ephemeral: seconds
// later another process (a parallel run's Chrome, any client) may get it, and kit check rightly refuses an app url
// something else answers. So the port comes from below 32768, under macOS's (49152-65535) and Linux's (32768-60999)
// ephemeral ranges, from a block of this process's own (by pid), the next one each pick, and is checked free now.
import net from 'node:net';

const BASE = 20000;
const BLOCKS = 1000; // 20000..31999
const SIZE = 12;
const block = BASE + (process.pid % BLOCKS) * SIZE;
let next = 0;

/** Whether nothing listens on this port now, on IPv4 loopback or any address. */
const free = (port, host) =>
  new Promise((resolve) => {
    const srv = net.createServer().once('error', (e) => resolve(e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT'));
    srv.listen({ port, host, exclusive: true }, () => srv.close(() => resolve(true)));
  });

/** A port nothing listens on now, below every ephemeral range, never the same twice in this process. */
export async function appPort() {
  for (let i = 0; i < BLOCKS * SIZE; i++) {
    const n = next++;
    // this process's block first; past it, the blocks after it, wrapping inside the range
    const port = BASE + ((block - BASE + n) % (BLOCKS * SIZE));
    if ((await free(port, '127.0.0.1')) && (await free(port, '::'))) return port;
  }
  throw new Error(`no free port between ${BASE} and ${BASE + BLOCKS * SIZE - 1}`);
}

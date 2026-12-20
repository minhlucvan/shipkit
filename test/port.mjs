// An app port for a test project: the OS picks it, we let it go.
import net from 'node:net';

/** A port nothing listens on now. */
export const appPort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer().once('error', reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

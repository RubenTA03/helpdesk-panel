// Starts the Help Desk Panel: REST API + the built React app (client/dist) on one port.
// Run with: node server.js   (PORT and DATA_FILE can be changed with environment variables)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_HOSTS, createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
// There is no login, so by default only this computer can connect (127.0.0.1, not the whole network).
const HOST = process.env.HOST || '127.0.0.1';
// Extra host names to accept (for example a LAN name), comma separated: ALLOWED_HOSTS=myserver,192.168.1.20
const extraHosts = (process.env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
const clientDir = path.join(here, '..', 'client', 'dist');

const { server, flush } = await createApp({
  dataFile: process.env.DATA_FILE || path.join(here, 'data', 'tickets.json'),
  seedFile: path.join(here, '..', 'shared', 'seed.json'),
  clientDir: existsSync(clientDir) ? clientDir : null,
  allowedHosts: [...LOCAL_HOSTS, ...extraHosts],
});

server.listen(PORT, HOST, () => {
  console.log(`Help Desk Panel running on http://localhost:${PORT} (listening on ${HOST})`);
  if (!existsSync(clientDir)) console.log('API only: build the client (cd client && npm run build) to serve the app too.');
});

// On Ctrl+C, finish any pending write before exiting, so no change is lost.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    server.close();
    await flush();
    process.exit(0);
  });
}

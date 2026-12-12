// Two ways of storing tickets behind the same functions:
//  - remote store: talks to the Node.js API (when the server is running)
//  - local store:  keeps everything in the browser (the online demo, where there is no server)
// connect() picks one, so the rest of the app never needs to know which is in use.
import seed from '../../../shared/seed.json';
import { createLocalStore } from './localStore.js';
import { createRemoteStore } from './remoteStore.js';

export async function connect() {
  // The Node server adds <meta name="helpdesk-api"> to the page it serves. Static hosting
  // (GitHub Pages) has no such tag, so the demo goes straight to browser storage, with no failed request.
  if (document.querySelector('meta[name="helpdesk-api"]')) return createRemoteStore();
  // During development (Vite on its own port) the API may or may not be running: ask it.
  if (import.meta.env.DEV) {
    try {
      const response = await fetch('api/health', { signal: AbortSignal.timeout(1500) });
      if ((await response.json()).ok) return createRemoteStore();
    } catch {
      // No API answering: fall through to browser storage.
    }
  }
  return createLocalStore({ storage: window.localStorage, seedEntries: seed });
}

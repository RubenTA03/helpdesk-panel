// Store that keeps everything in the browser (localStorage). Used by the online demo,
// where there is no server. It runs the same ticket service as the server, so the
// demo behaves exactly like the real API: same validation, filters, history and errors.
import { createTicketService } from '../../../shared/service.js';
import { buildSeedTickets } from '../../../shared/seed.js';

// v3: sample tickets are dated relative to the moment they are seeded. Visitors with v2 data get a fresh seed
// (the old v2 entry is ignored and removed). v2 was: new ticket format with history and SLA fields.
const STORAGE_KEY = 'helpdesk.tickets.v3';
const LEGACY_KEYS = ['helpdesk.tickets.v2'];
// Untouched sample data older than this is dated again, so the SLA picture never ages into a sea of red.
export const SEED_MAX_AGE_MS = 20 * 60 * 1000;

export function createLocalStore({ storage, seedEntries, key = STORAGE_KEY, clock }) {
  const metaKey = `${key}.seed`; // { at: when it was seeded, touched: true once the user changed anything }
  const now = () => (clock ? clock() : Date.now());
  const readMeta = () => {
    try { return JSON.parse(storage.getItem(metaKey)) ?? null; } catch { return null; }
  };
  const repository = {
    async load() {
      const saved = storage.getItem(key);
      if (saved) {
        // Data edited by hand or cut short must not break the demo for good: start again instead.
        try {
          const list = JSON.parse(saved);
          if (Array.isArray(list) && list.every((t) => t && typeof t === 'object' && Number.isInteger(t.id))) {
            const meta = readMeta();
            const stale = meta && !meta.touched && now() - meta.at > SEED_MAX_AGE_MS;
            if (!stale) return list;
          }
        } catch {
          // not JSON: fall through and reseed
        }
      }
      const tickets = buildSeedTickets(seedEntries, now());
      for (const old of LEGACY_KEYS) storage.removeItem(old);
      storage.setItem(key, JSON.stringify(tickets));
      storage.setItem(metaKey, JSON.stringify({ at: now(), touched: false }));
      return tickets;
    },
    async save(tickets) {
      storage.setItem(key, JSON.stringify(tickets));
      storage.setItem(metaKey, JSON.stringify({ at: readMeta()?.at ?? now(), touched: true }));
    },
  };

  return {
    mode: 'local',
    ...createTicketService(repository, { clock }),
    // Only in the demo: start again from the sample tickets.
    async resetDemo() {
      storage.removeItem(key);
      storage.removeItem(metaKey);
    },
  };
}

// The ticket service: every action the app can do, in one place.
// It does not know where tickets are kept. It receives a "repository" with two functions:
//   load()        -> the list of tickets
//   save(tickets) -> stores the list
// The server gives it a JSON file; the online demo gives it the browser's localStorage.
// That is how both modes behave exactly the same.
import { HttpError, invalid, notFound } from './errors.js';
import { parseQuery, runQuery, filterTickets, sortTickets } from './query.js';
import { computeStats } from './stats.js';
import { toCsv } from './csv.js';
import { isValid, validateActor, validateChanges, validateNewTicket, validateNote } from './validation.js';
import { addNote, applyChanges, createTicket, markDeleted, markRestored, nextId } from './tickets.js';

export function createTicketService(repository, { clock = () => Date.now() } = {}) {
  const nowIso = () => new Date(clock()).toISOString();

  function checkActor(actor) {
    const { value, errors } = validateActor(actor);
    if (!isValid(errors)) throw new HttpError(400, 'Unknown agent');
    return value;
  }

  function readQuery(params) {
    const { query, errors } = parseQuery(params);
    if (!isValid(errors)) throw invalid(errors, Object.values(errors).join('; '));
    return query;
  }

  // Finds a ticket and its position. Deleted tickets count as not found, unless asked for.
  function find(tickets, id, { includeDeleted = false } = {}) {
    const index = tickets.findIndex((t) => t.id === Number(id));
    if (index === -1 || (tickets[index].deletedAt && !includeDeleted)) throw notFound();
    return index;
  }

  // Loads, finds, changes one ticket with `change` and saves. Returns the new ticket.
  async function updateOne(id, change, options) {
    const tickets = await repository.load();
    const index = find(tickets, id, options);
    tickets[index] = change(tickets[index]);
    await repository.save(tickets);
    return tickets[index];
  }

  return {
    async list(params) {
      return runQuery(await repository.load(), readQuery(params), clock());
    },

    async exportCsv(params) {
      const query = readQuery(params);
      const tickets = sortTickets(filterTickets(await repository.load(), query, clock()), query.sort, clock());
      return { csv: toCsv(tickets, clock()), count: tickets.length };
    },

    async get(id) {
      const tickets = await repository.load();
      return tickets[find(tickets, id)];
    },

    async create(input, actor) {
      const by = checkActor(actor);
      const { value, errors } = validateNewTicket(input);
      if (!isValid(errors)) throw invalid(errors);
      const tickets = await repository.load();
      const ticket = createTicket(value, { id: nextId(tickets), actor: by, at: nowIso() });
      tickets.push(ticket);
      await repository.save(tickets);
      return ticket;
    },

    async update(id, changes, actor) {
      const by = checkActor(actor);
      const { value, errors } = validateChanges(changes);
      if (!isValid(errors)) throw invalid(errors, errors._ || undefined);
      return updateOne(id, (t) => applyChanges(t, value, { actor: by, at: nowIso() }));
    },

    async addNote(id, text, actor) {
      const by = checkActor(actor);
      const { value, errors } = validateNote(text);
      if (!isValid(errors)) throw invalid(errors, errors.text);
      return updateOne(id, (t) => addNote(t, value, { actor: by, at: nowIso() }));
    },

    // "Delete" only marks the ticket, so restore() can undo it.
    async remove(id, actor) {
      const by = checkActor(actor);
      await updateOne(id, (t) => markDeleted(t, { actor: by, at: nowIso() }));
    },

    async restore(id, actor) {
      const by = checkActor(actor);
      return updateOne(id, (t) => (t.deletedAt ? markRestored(t, { actor: by, at: nowIso() }) : t), {
        includeDeleted: true,
      });
    },

    async stats() {
      return computeStats(await repository.load(), clock());
    },
  };
}

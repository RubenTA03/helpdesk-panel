# Help Desk Panel

A support-ticket panel for a small office help desk. Agents create tickets, assign them, track SLA deadlines, move them across a Kanban board, keep a full change history and see the numbers on a dashboard.

**Live demo:** https://rubenta03.github.io/portfolio/helpdesk/ (demo mode: tickets are saved in your browser)
**Source:** https://github.com/RubenTA03/helpdesk-panel
**Full portfolio:** https://rubenta03.github.io/portfolio/

Personal practice project by Rubén Tercero. All people and data in it are fictional. Built with AI assistance (Claude Code), with the author reviewing and testing the result. Licence: [MIT](LICENSE).

**What this is, honestly:** a UI and business-rules demo, not a production system. There is **no real login** (the "Acting as" selector only labels who made a change) and the server stores tickets in a **JSON file**. The online demo has no server at all: it keeps the tickets in your browser's `localStorage`.

## Features

- **Tickets**: create with inline validation; a detail drawer to edit every field, add notes, assign or delete. Unsaved edits are never lost silently.
- **Assignees**: an "Acting as" selector (there is no login). Quick filters for *My tickets*, *Unassigned* and *Needs attention*.
- **SLA**: response and resolution targets from the priority (urgent 1 h / 4 h, high 4 h / 24 h, medium 8 h / 72 h, low 24 h / 120 h). The panel shows a live countdown, *at risk* when 25% or less of the time is left, *overdue*, *met* and *breached*. You can sort by the nearest deadline.
- **History**: every change records who made it, when, and the old and new values.
- **Two views**: a sortable table, and a Kanban board with drag and drop. The board also works with the keyboard: Space picks a card up, arrows move it, Space drops it, Escape cancels. Screen-reader announcements describe each step.
- **Dashboard**: active, unassigned, overdue and at-risk counts; SLA compliance; average first response and resolution time; tickets by category, by priority and per agent; a 14-day created vs resolved chart. Every chart is plain SVG/CSS with a table fallback. Clicking a bar opens the filtered list.
- **Filtering**: search, filters, sorting and pagination run on the server through query parameters, and behave the same in demo mode. The whole state lives in the URL, so a view can be bookmarked or shared.
- **CSV export** of the current filtered list.
- **Feedback**: toasts, *Undo* after delete or move, accessible confirm dialogs, loading skeletons and empty states.
- **Spanish / English**: a switch in the header changes every text of the interface (and the page language). The choice is remembered; the first visit follows the browser language. The sample tickets are written in English and are data, not interface; CSV column names stay in English. A test checks that both languages have the same keys and placeholders.
- **Accessibility**: works fully by keyboard, with visible focus, labelled controls, focus returned after dialogs and WCAG AA contrast in light and dark themes. It is responsive down to phone width. Shortcuts: `/` search, `n` new ticket, `Esc` close.

## Architecture

```
shared/   domain logic used by BOTH sides: validation, SLA, filtering/sorting, stats, CSV, seed data
server/   Node.js REST API with no dependencies (node:http) + serves the built client
client/   React 18 + Vite, plain CSS
test/     node:test unit and API tests
```

- One **ticket service** (`shared/service.js`) holds all the rules. The server runs it on a JSON file. The static demo runs the same service on `localStorage`, so both modes give the same results (a test checks this).
- Writes are **atomic**: the data goes to a temp file first and is then renamed over the real one. A broken data file stops the server instead of being overwritten.
- Deleting is a **soft delete**, which is what makes *Undo* possible.
- The client decides its mode on start: a page served by the Node server goes through the API; the static build on GitHub Pages uses browser storage.

## API

All bodies are JSON. The acting agent is sent in the `X-Agent-Id` header. Errors answer `{ "error": "...", "fields": { ... } }`.

| Method | Route | What it does | Success |
|---|---|---|---|
| GET | `/api/health` | Health check | 200 |
| GET | `/api/meta` | Categories, priorities, statuses, agents, SLA policy | 200 |
| GET | `/api/tickets` | List with `q, status, priority, category, assignee, sla, sort, page, pageSize` | 200 |
| GET | `/api/tickets.csv` | Same filters, as a CSV file | 200 |
| POST | `/api/tickets` | Create a ticket | 201 + `Location` |
| GET | `/api/tickets/:id` | One ticket with its history | 200 |
| PATCH | `/api/tickets/:id` | Change any editable field | 200 |
| POST | `/api/tickets/:id/notes` | Add a note | 201 |
| DELETE | `/api/tickets/:id` | Soft delete | 204 |
| POST | `/api/tickets/:id/restore` | Undo a delete | 200 |
| GET | `/api/stats` | Dashboard numbers | 200 |

Example: `/api/tickets?status=open,in_progress&assignee=unassigned&sort=-priority&page=2`. Lists accept comma-separated values, and a `-` prefix sorts descending. Failure codes: 400 invalid input, 404 unknown ticket or route, 405 wrong method (with `Allow`), 413 body too large, 415 not JSON, 421 unexpected host.

## Security

**There is no authentication.** Anyone who can reach the server can read and change every ticket. The "Acting as" selector only labels who made a change; it does not prove it. The panel is meant for local use and as a demo, not for a real team on a network.

Within that scope, the server is hardened and the protections are covered by tests (`test/security.test.js`):

- **Listens on 127.0.0.1 only** by default, so other machines cannot connect. It also refuses unexpected `Host` headers (421), which blocks DNS-rebinding attacks from malicious web pages.
- **CORS stays closed**: the server sends no `Access-Control-*` headers and refuses preflights. Every route that changes data, including the bodiless `restore`, requires a JSON body (415 otherwise), so a plain HTML form on another site cannot post to the API.
- **Input validation** on every route runs the same shared rules as the forms: types, allowed values, length limits, unknown fields (including `__proto__`). Bodies over 100 kB get 413. Invalid query parameters get 400.
- **Static files**: paths are resolved and checked to stay inside `client/dist`. `../`, encoded `%2e%2e`, backslashes and null bytes are rejected.
- **Security headers** on every response: a strict `Content-Security-Policy` (only the site's own scripts and styles, no inline code, `frame-ancestors 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `X-Frame-Options: SAMEORIGIN`. The static build carries the same CSP in a `<meta>` tag.
- **Demo data**: if the tickets saved in `localStorage` are damaged, the demo starts again from the sample tickets instead of breaking.
- **No HTML injection**: React escapes all user text, and the code never uses `dangerouslySetInnerHTML` or `innerHTML`.
- **CSV injection**: exported cells that start with `=`, `+`, `-`, `@`, tab or CR get a leading `'`, so spreadsheets do not run them as formulas.
- **Errors** never send stack traces to the client. Slow requests time out.
- **Dependencies**: the server has none. The client uses React and Vite only, and `npm audit` reports 0 vulnerabilities.

Not covered, because they would need a login first: authorization, rate limiting, CSRF tokens and HTTPS.

## Run it

Requires Node.js 20 or newer.

```
npm --prefix client install
npm run build        # builds the client into client/dist
npm start            # http://localhost:3001
```

On first start the server creates `server/data/tickets.json` from the sample data. Delete that file to reset. Sample ticket dates are relative to the moment they are created (a new file is always fresh), but an existing data file keeps its dates and ages like real tickets.

In the online demo the sample tickets are dated relative to the moment they are first loaded, so the SLA picture is always healthy (of the open tickets: 2 overdue, 3 at risk, the rest on track; about 89% resolution compliance). While you have not changed anything, the sample is dated again if it is older than 20 minutes; once you edit anything your data is kept. *Reset demo data* starts again from a fresh sample.

Options (environment variables): `PORT` (default 3001), `HOST` (default 127.0.0.1), `DATA_FILE`, and `ALLOWED_HOSTS` (extra host names to accept, comma separated).

Development with hot reload: `npm start` in one terminal and `npm --prefix client run dev` in another, then open http://localhost:5173.

## Tests

```
npm test
```

85 tests with the built-in `node:test` runner and no extra packages:

- Unit tests for SLA, validation, history, filtering, sorting, stats, CSV and formatting.
- API tests on a real server, on a random port, with a temporary data file.
- Parity tests: the API and browser-storage modes give the same answers.
- The security tests listed above.
- Language tests: both dictionaries have the same keys and placeholders, every key used in the client exists, and validation messages are translated.

---

## En español

Construido con asistencia de IA (Claude Code); el autor ha revisado y probado el resultado.

Panel de incidencias para el servicio de soporte de una oficina pequeña. Permite crear tickets, asignarlos, vigilar los plazos de SLA, moverlos en un tablero Kanban (con ratón o teclado), guardar el historial de cambios y ver un panel de métricas. El frontend está hecho con React y Vite, y la API REST con Node.js sin dependencias. El filtrado, la paginación y el CSV funcionan igual en el servidor y en la demo, que guarda los datos en el navegador.

**No tiene inicio de sesión real** (el selector «Actuando como» solo etiqueta quién hizo un cambio) y el servidor guarda los tickets en un archivo JSON; la demo en línea los guarda en el navegador. La interfaz está en español e inglés con un selector en la cabecera. Está pensado para uso local y como demo. El servidor solo escucha en 127.0.0.1 por defecto y está reforzado: validación de entrada, límite de tamaño, cabeceras de seguridad, CORS cerrado y CSV sin fórmulas. Todo está cubierto por tests.

Proyecto personal de práctica de Rubén Tercero. Todos los datos son ficticios.

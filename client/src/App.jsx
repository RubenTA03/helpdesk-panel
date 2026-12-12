// The whole screen. App only wires the pieces together:
//  - the store (server API or browser storage, chosen at start)
//  - the state in the URL (view, filters, page, open ticket)
//  - the agent you are acting as and the colour theme (remembered in localStorage)
// Each view and dialog lives in its own component under ./components.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AGENTS } from '../../shared/constants.js';
import { DEFAULT_QUERY } from '../../shared/query.js';
import { connect } from './api/index.js';
import { useUrlState } from './hooks/useUrlState.js';
import { useLoader } from './hooks/useLoader.js';
import { useStoredState } from './hooks/useStoredState.js';
import { downloadText } from './lib/download.js';
import { ToastProvider, useToast } from './components/ToastProvider.jsx';
import { ConfirmProvider, useConfirm } from './components/ConfirmProvider.jsx';
import Header from './components/Header.jsx';
import Toolbar from './components/Toolbar.jsx';
import TicketTable from './components/TicketTable.jsx';
import Pagination from './components/Pagination.jsx';
import KanbanBoard from './components/KanbanBoard.jsx';
import Dashboard from './components/Dashboard.jsx';
import TicketDrawer from './components/TicketDrawer.jsx';
import NewTicketDialog from './components/NewTicketDialog.jsx';
import EmptyState, { LoadingRows } from './components/EmptyState.jsx';
import { useT } from './i18n/I18n.jsx';
import { translateError } from './i18n/translate.js';

const BOARD_LIMIT = 100; // the board shows up to 100 tickets at once (the API maximum per page)

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <HelpDesk />
      </ConfirmProvider>
    </ToastProvider>
  );
}

function HelpDesk() {
  const [store, setStore] = useState(null);
  const [url, setUrl] = useUrlState();
  const [agentId, setAgentId] = useStoredState('helpdesk.agent', AGENTS[0].id, (id) => AGENTS.some((a) => a.id === id));
  const [theme, setTheme] = useStoredState('helpdesk.theme', 'system', (t) => ['system', 'light', 'dark'].includes(t));
  const [refreshKey, setRefreshKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const searchRef = useRef(null);
  const toast = useToast();
  const confirm = useConfirm();
  const t = useT();

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    connect().then(setStore);
  }, []);

  // "system" follows the operating system; light/dark force a theme (see styles.css).
  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  const { view } = url;
  const query = {
    q: url.q, status: url.status, priority: url.priority, category: url.category,
    assignee: url.assignee, sla: url.sla, sort: url.sort, page: url.page, pageSize: url.pageSize,
  };
  // The board shows every status side by side, so it ignores the status filter and paging.
  const listQuery = view === 'board' ? { ...query, status: '', page: 1, pageSize: BOARD_LIMIT } : query;

  const list = useLoader(
    store && view !== 'dashboard' ? () => store.list(listQuery) : null,
    [store, view, JSON.stringify(listQuery), refreshKey]
  );
  const stats = useLoader(store && view === 'dashboard' ? () => store.stats() : null, [store, view, refreshKey]);

  const changeQuery = useCallback((patch) => setUrl(patch), [setUrl]);
  const openTicket = (id) => setUrl({ ticket: id }, { push: true });
  const closeTicket = () => setUrl({ ticket: null }, { push: true });

  // After a delete the current page may not exist any more: go to the last one.
  useEffect(() => {
    const data = list.data;
    if (view === 'list' && data && data.page > data.pageCount) setUrl({ page: data.pageCount });
  }, [list.data, view, setUrl]);

  // Keyboard shortcuts: "/" jumps to search, "n" opens the new ticket form.
  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const target = event.target;
      if (target.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
      if (document.querySelector('dialog[open]')) return;
      if (event.key === '/' && searchRef.current) {
        event.preventDefault();
        searchRef.current.focus();
      } else if (event.key === 'n') {
        event.preventDefault();
        setCreating(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  async function createTicket(input) {
    const ticket = await store.create(input, agentId); // errors go back to the form
    setCreating(false);
    refresh();
    toast(t('toast.created', { id: ticket.id }), { action: { label: t('toast.open'), run: () => openTicket(ticket.id) } });
  }

  async function deleteTicket(ticket) {
    closeTicket();
    try {
      await store.remove(ticket.id, agentId);
      refresh();
      toast(t('toast.deleted', { id: ticket.id }), {
        action: {
          label: t('toast.undo'),
          run: async () => {
            try {
              await store.restore(ticket.id, agentId);
              refresh();
              toast(t('toast.restored', { id: ticket.id }));
            } catch (error) {
              toast(translateError(error.message), { tone: 'error' });
            }
          },
        },
      });
    } catch (error) {
      toast(translateError(error.message), { tone: 'error' });
    }
  }

  // Used by the board. Returns true when the move was saved, so the board can undo its optimistic move.
  async function moveTicket(ticket, status) {
    try {
      await store.update(ticket.id, { status }, agentId);
      refresh();
      toast(t('toast.moved', { id: ticket.id, status: t(`label.${status}`) }), {
        action: {
          label: t('toast.undo'),
          run: async () => {
            try {
              await store.update(ticket.id, { status: ticket.status }, agentId);
              refresh();
            } catch (error) {
              toast(translateError(error.message), { tone: 'error' });
            }
          },
        },
      });
      return true;
    } catch (error) {
      toast(translateError(error.message), { tone: 'error' });
      return false;
    }
  }

  async function exportCsv() {
    try {
      const { csv, count } = await store.exportCsv({ ...query, page: 1 });
      downloadText(`tickets-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
      toast(t('toast.exported', { count }));
    } catch (error) {
      toast(translateError(error.message), { tone: 'error' });
    }
  }

  async function resetDemo() {
    const yes = await confirm({
      title: t('reset.title'),
      message: t('reset.message'),
      confirmLabel: t('reset.confirm'),
      danger: true,
    });
    if (!yes) return;
    await store.resetDemo();
    refresh();
    toast(t('reset.done'));
  }

  // Dashboard bars and tiles open the list with that filter applied.
  const drill = (filters) => setUrl({
    q: '', status: '', priority: '', category: '', assignee: '', sla: '', page: 1, ...filters, view: 'list',
  }, { push: true });

  const hasFilters = ['q', 'status', 'priority', 'category', 'assignee', 'sla'].some((key) => query[key] !== DEFAULT_QUERY[key]);
  const clearFilters = () => setUrl({ q: '', status: '', priority: '', category: '', assignee: '', sla: '', page: 1 });

  const data = list.data;
  const firstLoad = !data && list.loading;

  return (
    <>
      <a className="skip-link" href="#main">{t('app.skip')}</a>
      <Header
        mode={store?.mode} agentId={agentId} onAgentChange={setAgentId}
        theme={theme} onThemeChange={setTheme}
        view={view} onViewChange={(next) => setUrl({ view: next }, { push: true })}
        onNewTicket={() => setCreating(true)} onResetDemo={resetDemo}
      />

      <main id="main" tabIndex={-1}>
        {store?.mode === 'local' && (
          <div className="notice demo-notice" role="note">
            <p>{t('demo.notice')}</p>
            <p className="demo-try">{t('demo.try')}</p>
          </div>
        )}
        {!store && <p className="loading" role="status">{t('app.connecting')}</p>}

        {store && view !== 'dashboard' && (
          <>
            <h2 className="sr-only">{t(view === 'board' ? 'view.boardTitle' : 'view.listTitle')}</h2>
            <Toolbar query={query} onChange={changeQuery} agentId={agentId} searchRef={searchRef}
              total={data?.total ?? 0} loading={list.loading}
              onExport={exportCsv} showStatus={view === 'list'} />

            {list.error && (
              <EmptyState title={t('list.loadError')}
                action={<button type="button" className="btn" onClick={refresh}>{t('list.retry')}</button>}>
                {translateError(list.error.message)}
              </EmptyState>
            )}
            {firstLoad && <LoadingRows />}
            {data && data.total === 0 && !list.error && (
              <EmptyState title={t('list.empty')}
                action={(
                  <div className="empty-actions">
                    {hasFilters && <button type="button" className="btn" onClick={clearFilters}>{t('toolbar.clear')}</button>}
                    <button type="button" className="btn primary" onClick={() => setCreating(true)}>{t('header.newTicket')}</button>
                  </div>
                )}>
                {t('list.emptyHint')}
              </EmptyState>
            )}

            {data && data.total > 0 && view === 'list' && (
              <div className={list.loading ? 'is-reloading' : undefined}>
                <TicketTable tickets={data.items} sort={query.sort} onSort={(sort) => setUrl({ sort, page: 1 })} onOpen={openTicket} />
                <Pagination page={data.page} pageCount={data.pageCount} pageSize={data.pageSize} total={data.total} onChange={changeQuery} />
              </div>
            )}

            {data && data.total > 0 && view === 'board' && (
              <>
                {data.total > data.items.length && (
                  <p className="notice" role="note">
                    {t('board.limit', { shown: data.items.length, total: data.total })}
                  </p>
                )}
                <KanbanBoard tickets={data.items} onMove={moveTicket} onOpen={openTicket} />
              </>
            )}
          </>
        )}

        {store && view === 'dashboard' && (
          <>
            <h2 className="sr-only">{t('view.dashboard')}</h2>
            <Dashboard stats={stats.data} error={stats.error} onDrill={drill} />
          </>
        )}
      </main>

      <footer className="app-footer">
        <p>
          {t('footer.credit')}{' '}
          <a href="https://github.com/RubenTA03/helpdesk-panel">{t('footer.source')}</a>
        </p>
        <p className="muted small">{t('footer.shortcuts')} <kbd>/</kbd> {t('footer.kSearch')} · <kbd>n</kbd> {t('footer.kNew')} · <kbd>Esc</kbd> {t('footer.kClose')}</p>
      </footer>

      {creating && store && <NewTicketDialog onCreate={createTicket} onClose={() => setCreating(false)} />}
      {url.ticket && store && (
        <TicketDrawer key={url.ticket} store={store} ticketId={url.ticket} agentId={agentId}
          onClose={closeTicket} onChanged={refresh} onDelete={deleteTicket} />
      )}
    </>
  );
}

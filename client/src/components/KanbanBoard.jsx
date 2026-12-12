// Board with one column per status. Tickets move between columns in two ways:
//  - mouse/touchpad: drag a card and drop it on another column (HTML5 drag and drop)
//  - keyboard: focus the card's handle, Space to pick it up, ← → to choose a column,
//    Space to drop it there, Escape to cancel. Each step is announced to screen readers.
// The move is shown at once (optimistic) and undone if the server says no.
import { useEffect, useRef, useState } from 'react';
import { STATUSES } from '../../../shared/constants.js';
import { useT } from '../i18n/I18n.jsx';
import { categoryName } from '../i18n/translate.js';
import { Assignee, PriorityBadge, SlaBadge } from './Badges.jsx';

export default function KanbanBoard({ tickets, onMove, onOpen }) {
  const t = useT();
  const name = (status) => t(`label.${status}`);
  const [overrides, setOverrides] = useState({}); // ticket id -> status, while a move is saving
  const [picked, setPicked] = useState(null); // keyboard move in progress: { id, target }
  const [dropTarget, setDropTarget] = useState(null); // column under the mouse while dragging
  const [announcement, setAnnouncement] = useState('');
  const focusAfterMove = useRef(null);
  const boardRef = useRef(null);

  // Fresh data from the store replaces the optimistic guesses.
  useEffect(() => setOverrides({}), [tickets]);

  // A moved card is drawn in another column (a new element), so focus is put back on it.
  useEffect(() => {
    if (focusAfterMove.current === null) return;
    boardRef.current?.querySelector(`[data-move-id="${focusAfterMove.current}"]`)?.focus();
    focusAfterMove.current = null;
  });

  const statusOf = (t) => overrides[t.id] ?? t.status;

  async function move(ticket, status) {
    if (statusOf(ticket) === status) return;
    setOverrides((o) => ({ ...o, [ticket.id]: status }));
    setAnnouncement(t('board.moved', { id: ticket.id, status: name(status) }));
    const ok = await onMove(ticket, status);
    if (!ok) {
      setOverrides(({ [ticket.id]: _, ...rest }) => rest);
      setAnnouncement(t('board.moveFailed', { id: ticket.id, status: name(ticket.status) }));
    }
  }

  function onHandleKey(event, ticket) {
    const current = STATUSES.indexOf(statusOf(ticket));
    const isPicked = picked?.id === ticket.id;
    const key = event.key;

    if (!isPicked) {
      if (key === ' ' || key === 'Enter') {
        event.preventDefault();
        setPicked({ id: ticket.id, target: current });
        setAnnouncement(t('board.pickedUp', { id: ticket.id, status: name(STATUSES[current]) }));
      }
      return;
    }

    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      const target = Math.min(STATUSES.length - 1, Math.max(0, picked.target + (key === 'ArrowRight' ? 1 : -1)));
      setPicked({ ...picked, target });
      setAnnouncement(t('board.over', { status: name(STATUSES[target]) }));
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      setPicked(null);
      focusAfterMove.current = ticket.id;
      if (picked.target === current) setAnnouncement(t('board.dropped', { id: ticket.id, status: name(STATUSES[current]) }));
      else move(ticket, STATUSES[picked.target]);
    } else if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setPicked(null);
      setAnnouncement(t('board.cancelled', { id: ticket.id, status: name(STATUSES[current]) }));
    } else if (key === 'Tab') {
      setPicked(null);
    }
  }

  const byId = new Map(tickets.map((x) => [x.id, x]));

  return (
    <div className="board" ref={boardRef}>
      <p id="board-help" className="sr-only">
        {t('board.help')}
      </p>
      <div className="sr-only" aria-live="assertive">{announcement}</div>

      {STATUSES.map((status, index) => {
        const cards = tickets.filter((x) => statusOf(x) === status);
        const highlighted = dropTarget === status || picked?.target === index;
        return (
          <section key={status} className={`column column-${status}${highlighted ? ' drop-here' : ''}`}
            aria-labelledby={`col-${status}`}
            onDragOver={(e) => {
              e.preventDefault(); // allows dropping here
              e.dataTransfer.dropEffect = 'move';
              if (dropTarget !== status) setDropTarget(status);
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDropTarget(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDropTarget(null);
              const ticket = byId.get(Number(e.dataTransfer.getData('text/plain')));
              if (ticket) move(ticket, status);
            }}>
            <h2 id={`col-${status}`} className="column-head">
              <span className={`badge status-${status}`}>{name(status)}</span>
              <span className="count" aria-label={t('board.countLabel', { count: cards.length })}>{cards.length}</span>
            </h2>
            <ul className="cards">
              {cards.map((tk) => (
                <li key={tk.id} className={`card${picked?.id === tk.id ? ' picked' : ''}`} draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', String(tk.id));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => setDropTarget(null)}>
                  <div className="card-top">
                    <span className="muted small">#{tk.id} · {categoryName(tk.category)}</span>
                    <button type="button" className="move-handle" data-move-id={tk.id}
                      aria-label={t('board.moveHandle', { id: tk.id })} aria-describedby="board-help" aria-pressed={picked?.id === tk.id}
                      onKeyDown={(e) => onHandleKey(e, tk)} onBlur={() => picked?.id === tk.id && setPicked(null)}>
                      <span aria-hidden="true">⠿</span>
                    </button>
                  </div>
                  <button type="button" className="title-btn" onClick={() => onOpen(tk.id)}>{tk.title}</button>
                  <div className="card-meta">
                    <PriorityBadge priority={tk.priority} />
                    <SlaBadge ticket={tk} compact />
                  </div>
                  <Assignee agentId={tk.assignee} />
                </li>
              ))}
              {cards.length === 0 && <li className="column-empty muted small">{t('board.columnEmpty')}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

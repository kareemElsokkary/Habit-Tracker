import { moveList, normalizeLayout, SIDE_LISTS, toggleList } from '@move/shared';
import { useEffect, useRef, useState } from 'react';
import { useLayout } from '../layout/LayoutContext.jsx';
import { Modal } from './Modal.jsx';

const SIDE_TITLES = { left: 'Left side', right: 'Right side (on Today)' };
const labelOf = (side, key) => SIDE_LISTS[side].find((l) => l.key === key).label;

function ArrangeSide({ side, onSay }) {
  const { layout, setLayout } = useLayout();
  const [grabbed, setGrabbed] = useState(null); // the row whose grip is held
  const [dragging, setDragging] = useState(null); // key
  const [preview, setPreview] = useState(null); // the order while dragging
  const listRef = useRef(null);
  const focusNext = useRef(null);
  const shown = preview ?? layout;
  const order = shown[side];

  // Moving a row can drop the focus: give it back to the arrow just used.
  useEffect(() => {
    if (!focusNext.current) return;
    listRef.current?.querySelector(`[data-move="${focusNext.current}"]`)?.focus();
    focusNext.current = null;
  }, [layout]);

  const move = (key, by) => {
    const from = order.indexOf(key);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    focusNext.current = `${key}-${by}`;
    setLayout(moveList(layout, side, from, to));
    onSay(`${labelOf(side, key)} is now number ${to + 1} of ${order.length}.`);
  };

  const dragOver = (event, key) => {
    if (!dragging) return;
    event.preventDefault();
    setPreview(moveList(shown, side, order.indexOf(dragging), order.indexOf(key)));
  };
  const drop = (save) => {
    if (save && preview) setLayout(preview);
    setGrabbed(null);
    setDragging(null);
    setPreview(null);
  };

  return (
    <fieldset className="arrange__side">
      <legend>{SIDE_TITLES[side]}</legend>
      <ul ref={listRef} className="arrange__list">
        {order.map((key, i) => {
          const label = labelOf(side, key);
          const visible = !shown.hidden.includes(key);
          return (
            <li
              key={key}
              className={`arrange__item${visible ? '' : ' is-hidden'}${dragging === key ? ' is-dragging' : ''}`}
              // Only by its grip: otherwise a small slip of the mouse while
              // ticking a box starts a drag, and the click is lost.
              draggable={grabbed === key}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', key);
                setDragging(key);
              }}
              onDragOver={(e) => dragOver(e, key)}
              onDrop={(e) => {
                e.preventDefault();
                drop(true);
              }}
              onDragEnd={() => drop(false)}
            >
              <span
                className="arrange__grip"
                aria-hidden="true"
                onPointerDown={() => setGrabbed(key)}
                onPointerUp={() => setGrabbed(null)}
              >
                ⠿
              </span>
              <label className="arrange__show">
                <input
                  type="checkbox"
                  checked={visible}
                  aria-label={`Show ${label}`}
                  onChange={() => setLayout(toggleList(layout, key))}
                />
                {label}
              </label>
              <button
                type="button"
                className="arrange__move"
                data-move={`${key}--1`}
                aria-label={`Move ${label} up`}
                aria-disabled={i === 0}
                onClick={() => move(key, -1)}
              >
                <span aria-hidden="true">↑</span>
              </button>
              <button
                type="button"
                className="arrange__move"
                data-move={`${key}-1`}
                aria-label={`Move ${label} down`}
                aria-disabled={i === order.length - 1}
                onClick={() => move(key, 1)}
              >
                <span aria-hidden="true">↓</span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** A button that opens the window to show, hide and sort the side lists. */
export function ArrangeLists() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const { setLayout } = useLayout();
  return (
    <>
      <button
        type="button"
        className="button button--quiet arrange__open"
        onClick={() => setOpen(true)}
      >
        Arrange lists
      </button>
      {open && (
        <Modal title="Arrange lists" onClose={() => setOpen(false)}>
          <div className="stack arrange">
            <p className="muted">
              Tick the lists you want to see. Drag them by the dots, or use the arrows, to change
              the order. Changes are saved straight away.
            </p>
            <ArrangeSide side="left" onSay={setMessage} />
            <ArrangeSide side="right" onSay={setMessage} />
            <p className="visually-hidden" aria-live="polite">
              {message}
            </p>
            <div className="actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => setOpen(false)}
              >
                Finished
              </button>
              <button
                type="button"
                className="button button--quiet"
                onClick={() => {
                  setLayout(normalizeLayout(null));
                  setMessage('All lists show in the standard order.');
                }}
              >
                Back to standard
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

import { useEffect, useRef } from 'react';
import { useClimb } from '../climb/ClimbContext.jsx';
import { startFootsteps } from '../sound/sounds.js';
import { Boy } from './Boy.jsx';

const BOX_H = 100;
const BOX_W = 60;

const reducedMotion = () =>
  document.documentElement.hasAttribute('data-reduce-motion') ||
  (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * The climber from the logo walking from a habit's Done/Missed buttons to the
 * mountain on the left, in a fixed layer above the page. He hops off the
 * button, walks over (cheerful after Done, slow with his head down after
 * Missed), and jumps onto his ledge; then the climber on the mountain steps up
 * or down.
 */
export function WalkLayer() {
  const { walk, endWalk } = useClimb();
  const boxRef = useRef(null);
  const figureRef = useRef(null);

  useEffect(() => {
    if (!walk) return undefined;
    const box = boxRef.current;
    let animation = null;
    let frame = 0;
    let stopSteps = () => {};
    const timers = [];
    const finish = () => endWalk(walk.id);

    // Wait a frame so the panel has switched to this habit's climb.
    frame = requestAnimationFrame(() => {
      const target = document.querySelector('.scene__mover .boy__box');
      // Nowhere to walk to when "Your climb" is hidden.
      const hidden = target?.closest('[hidden]');
      if (!box || !target || hidden || typeof box.animate !== 'function' || reducedMotion()) {
        finish();
        return;
      }
      const to = target.getBoundingClientRect();
      const from = walk.from;
      const x0 = from.left + from.width / 2;
      const y0 = from.top + from.height; // bottom of the person on the button
      const x1 = to.left + to.width / 2;
      const y1 = to.bottom;
      const s0 = Math.max(0.35, from.height / BOX_H);
      const s1 = Math.max(0.5, to.height / BOX_H);
      const place = (x, y, s) => `translate(${x - BOX_W / 2}px, ${y - BOX_H}px) scale(${s})`;
      const lerp = (a, b, t) => a + (b - a) * t;
      const ground = Math.max(y0, y1) + 10; // walk along a low, gentle line
      const distance = Math.hypot(x1 - x0, y1 - y0);
      const goingLeft = x1 < x0;
      const sad = walk.direction === 'down';
      const figure = figureRef.current;
      figure?.classList.toggle('is-left', goingLeft);
      figure?.classList.add('is-hopping');

      // A sad walk takes longer.
      const duration = Math.min(4400, Math.max(2600, distance * 2.6)) * (sad ? 1.25 : 1);
      // Footsteps from landing off the button until the jump onto the ledge.
      timers.push(
        setTimeout(() => {
          figure?.classList.remove('is-hopping');
          stopSteps = startFootsteps(duration * 0.74, sad ? 540 : 360);
        }, duration * 0.14),
        // Up onto the ledge, turning towards the flag.
        setTimeout(() => {
          figure?.classList.add('is-hopping');
          figure?.classList.remove('is-left');
        }, duration * 0.88),
      );

      animation = box.animate(
        [
          { transform: place(x0, y0, s0), offset: 0 },
          { transform: place(x0, y0 - (sad ? 8 : 34), s0 * 1.05), offset: 0.07 }, // hop off the button
          { transform: place(lerp(x0, x1, 0.06), y0 + 8, s0 * 1.1), offset: 0.14 }, // land
          {
            transform: place(lerp(x0, x1, 0.45), lerp(y0, ground, 0.6), lerp(s0, s1, 0.45)),
            offset: 0.5,
          },
          {
            transform: place(lerp(x0, x1, 0.85), lerp(ground, y1, 0.4), lerp(s0, s1, 0.85)),
            offset: 0.82,
          },
          { transform: place(lerp(x0, x1, 0.95), y1 - 34, s1), offset: 0.92 }, // jump onto the ledge
          { transform: place(x1, y1, s1), offset: 1 },
        ],
        {
          duration,
          easing: 'linear',
          fill: 'forwards',
        },
      );
      animation.onfinish = finish;
    });

    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      stopSteps();
      animation?.cancel();
    };
  }, [walk, endWalk]);

  if (!walk) return null;
  return (
    <div className="walker" ref={boxRef} aria-hidden="true">
      <div ref={figureRef} className={`walker__figure is-${walk.direction}`}>
        <Boy
          pose="walk"
          mood={walk.direction === 'down' ? 'sad' : 'happy'}
          width={BOX_W}
          height={BOX_H}
        />
      </div>
    </div>
  );
}

/**
 * The climber waiting on a habit's buttons. He sits happily on Done; point at
 * Missed and he hops over there, slumped and sad.
 * seat: { on: 'done' | 'missed', x, y, excited }, x and y in pixels.
 */
export function Sitter({ sitterRef, seat }) {
  const sad = seat.on === 'missed';
  return (
    <span
      ref={sitterRef}
      className={`sitter${sad ? ' is-sad' : ''}${seat.excited ? ' is-excited' : ''}`}
      style={{ '--seat-x': `${seat.x}px`, '--seat-y': `${seat.y}px` }}
      data-seat={seat.on}
      aria-hidden="true"
    >
      <span className="sitter__hop">
        <Boy pose="sit" mood={sad ? 'sad' : 'happy'} width="44" height="73" />
      </span>
    </span>
  );
}

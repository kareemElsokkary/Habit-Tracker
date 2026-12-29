import { useEffect, useRef, useState } from 'react';
import { Boy } from './Boy.jsx';

// A faceted, snow-topped mountain in the style of the move logo: a trail of ledges
// winds up to the peak, where the star flag waits. The climber is the person
// from the logo. The mountain keeps its colours; the arc, the flag and the
// climbed path take the colour of the score.

const PERSON_H = 64;
const PERSON_W = Math.round((PERSON_H * 120) / 200);
const FOOT_X = 0.33; // where the back foot is across the picture

/** Trail points for a mountain of n steps: 0 = the foot, n = the peak. */
export function ledgesFor(n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return {
      x: Math.round(40 + t * 150 + Math.sin(t * Math.PI * 3) * 9),
      y: Math.round(250 - t * 178),
    };
  });
}

/** A point on the trail for a step. */
function pointAt(ledges, step) {
  const i = Math.min(Math.floor(step), ledges.length - 1);
  const next = ledges[Math.min(i + 1, ledges.length - 1)];
  const f = step - i;
  return {
    x: ledges[i].x + (next.x - ledges[i].x) * f,
    y: ledges[i].y + (next.y - ledges[i].y) * f,
  };
}

const pts = (list) => list.map(([x, y]) => `${x},${y}`).join(' ');

const CHEERS = [
  'You’ve got this!',
  'One day at a time.',
  'Keep climbing!',
  'Proud of you!',
  'Small steps count.',
];

function Ledge({ n, at, climbed }) {
  const { x, y } = at;
  return (
    <g className={`ledge${climbed ? ' is-climbed' : ''}`}>
      <title>{`Step ${n}`}</title>
      <polygon
        className="ledge__front"
        points={pts([
          [x - 12, y],
          [x + 12, y],
          [x + 9, y + 7],
          [x - 8, y + 6],
        ])}
      />
      <polygon
        className="ledge__top"
        points={pts([
          [x - 12, y],
          [x - 6, y - 4],
          [x + 14, y - 4],
          [x + 12, y],
        ])}
      />
    </g>
  );
}

/** Little bursts drawn where the climber lands: confetti up, pebbles down. */
function Burst({ type, x, y, big }) {
  const count = type === 'confetti' ? (big ? 16 : 10) : 5;
  return (
    <g className={`burst burst--${type}`} transform={`translate(${x} ${y})`}>
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const reach = type === 'confetti' ? (big ? 46 : 30) : 22;
        const style = {
          '--dx': `${Math.cos(angle) * reach}px`,
          '--dy': type === 'confetti' ? `${Math.sin(angle) * reach - 18}px` : `${20 + i * 6}px`,
          animationDelay: `${i * 25}ms`,
        };
        return type === 'confetti' ? (
          <rect
            key={i}
            className={`burst__bit burst__bit--${i % 3}`}
            x="-2"
            y="-3"
            width="4"
            height="6"
            rx="1"
            style={style}
          />
        ) : (
          <circle key={i} className="burst__bit" r={1.6 + (i % 2)} style={style} />
        );
      })}
    </g>
  );
}

export function ClimbScene({
  stepInLevel,
  stepsInLevel = 10,
  level,
  finalLevel = false,
  move,
  away = false,
  label,
  celebrate = 0,
  mood = 'happy',
}) {
  const LEDGES = ledgesFor(stepsInLevel);
  const at = pointAt(LEDGES, stepInLevel);
  const peak = LEDGES[stepsInLevel];
  const [cheer, setCheer] = useState(null); // { id, text }
  const cheerTimer = useRef(null);
  useEffect(() => () => clearTimeout(cheerTimer.current), []);

  const left = Math.ceil(stepsInLevel - stepInLevel);
  const onCheer = () => {
    const pool = [...CHEERS, left === 1 ? 'One step to the flag!' : `${left} steps to the flag!`];
    const text = pool[Math.floor(Math.random() * pool.length)];
    setCheer({ id: Date.now(), text });
    clearTimeout(cheerTimer.current);
    cheerTimer.current = setTimeout(() => setCheer(null), 2600);
  };

  const trail = LEDGES.map((p) => `${p.x},${p.y}`).join(' ');
  const climbedTrail = [...LEDGES.slice(0, Math.floor(stepInLevel) + 1), at]
    .map((p) => `${p.x},${p.y}`)
    .join(' ');

  return (
    <svg className="scene" viewBox="0 -16 260 292" role="img" aria-label={label}>
      <defs>
        <linearGradient id="scene-arc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--done)' }} />
          <stop offset="55%" style={{ stopColor: 'var(--teal)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--primary)' }} />
        </linearGradient>
        <radialGradient id="scene-sky" cx="0.55" cy="0.4" r="0.6">
          <stop offset="0%" style={{ stopColor: 'var(--surface)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--mist)' }} />
        </radialGradient>
        <linearGradient id="scene-rock-lit" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" className="rock-stop rock-stop--lit-top" />
          <stop offset="100%" className="rock-stop rock-stop--lit-bottom" />
        </linearGradient>
        <linearGradient id="scene-rock-dark" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" className="rock-stop rock-stop--dark-top" />
          <stop offset="100%" className="rock-stop rock-stop--dark-bottom" />
        </linearGradient>
      </defs>

      {/* sky disc and sweeping arc */}
      <circle cx="140" cy="138" r="104" fill="url(#scene-sky)" />
      <path
        className="scene__arc"
        d="M86 44 A104 104 0 0 0 74 222 Q140 266 246 214"
        stroke="url(#scene-arc)"
      />

      {/* the mountain: lit face, shadow face and facets */}
      <polygon
        className="mountain__base"
        points={pts([
          [8, 266],
          [252, 262],
          [244, 272],
          [20, 276],
        ])}
      />
      <polygon
        fill="url(#scene-rock-lit)"
        points={pts([
          [10, 266],
          [70, 214],
          [104, 196],
          [128, 150],
          [160, 128],
          [peak.x - 6, peak.y + 6],
          [peak.x + 6, peak.y + 2],
          [172, 170],
          [150, 214],
          [120, 266],
        ])}
      />
      <polygon
        fill="url(#scene-rock-dark)"
        points={pts([
          [peak.x + 6, peak.y + 2],
          [232, 150],
          [254, 222],
          [252, 266],
          [120, 266],
          [150, 214],
          [172, 170],
        ])}
      />
      <polygon
        className="mountain__facet"
        points={pts([
          [104, 196],
          [140, 186],
          [150, 214],
          [118, 230],
        ])}
      />
      <polygon
        className="mountain__facet mountain__facet--deep"
        points={pts([
          [200, 176],
          [232, 150],
          [244, 200],
          [214, 226],
        ])}
      />

      {/* snow: on the shoulders and, lit and shaded, on the peak */}
      <polygon
        className="mountain__snow"
        points={pts([
          [70, 214],
          [104, 196],
          [99, 205],
          [89, 207],
          [80, 216],
        ])}
      />
      <polygon
        className="mountain__snow"
        points={pts([
          [128, 150],
          [160, 128],
          [157, 139],
          [147, 140],
          [139, 151],
        ])}
      />
      <polygon
        className="mountain__snow"
        points={pts([
          [184, 78],
          [196, 74],
          [183, 127],
          [177, 118],
          [171, 131],
          [163, 121],
        ])}
      />
      <polygon
        className="mountain__snow mountain__snow--shade"
        points={pts([
          [196, 74],
          [218, 121],
          [211, 130],
          [205, 118],
          [196, 135],
          [189, 121],
          [183, 127],
        ])}
      />

      {/* the trail and its ledges */}
      <polyline className="trail" points={trail} />
      <polyline className="trail trail--climbed" points={climbedTrail} />
      {LEDGES.slice(1, stepsInLevel).map((p, i) => (
        <Ledge key={i + 1} n={i + 1} at={p} climbed={i + 1 <= stepInLevel} />
      ))}

      {/* peak with the star flag */}
      <g className="flag" transform={`translate(${peak.x + 2} ${peak.y + 2})`}>
        <line x1="0" y1="0" x2="0" y2="-54" />
        <path
          className="flag__cloth"
          d="M0 -54 C12 -60 24 -46 40 -52 L32 -40 L42 -29 C26 -24 14 -36 0 -32 Z"
        />
        {finalLevel && (
          <path
            className="flag__star"
            d="M19 -49 l2.1 4.4 4.8 .6 -3.6 3.3 1 4.8 -4.3 -2.4 -4.3 2.4 1 -4.8 -3.6 -3.3 4.8 -.6 Z"
          />
        )}
        <g className="flag__sparks">
          <line x1="-8" y1="-64" x2="-10" y2="-74" />
          <line x1="5" y1="-67" x2="10" y2="-76" />
          <line x1="17" y1="-62" x2="26" y2="-68" />
        </g>
      </g>

      <text className="scene__level" x="22" y="30">
        L{level}
      </text>

      {/* the climber from the logo */}
      <g
        className={`scene__mover${away ? ' is-away' : ''}`}
        style={{ transform: `translate(${at.x}px, ${at.y}px)` }}
      >
        <g
          className="climber-person"
          role="button"
          tabIndex={0}
          aria-label="Cheer the climber on"
          onClick={onCheer}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onCheer();
            }
          }}
        >
          <g
            key={`${move}-${stepInLevel}-${level}`}
            className={`climber-person__body${move ? ` is-${move}` : ''}${cheer ? ' is-cheering' : ''}${stepInLevel >= stepsInLevel ? ' is-summit' : ''}`}
          >
            <Boy
              pose="climb"
              mood={mood}
              x={-PERSON_W * FOOT_X}
              y={-PERSON_H + 1}
              width={PERSON_W}
              height={PERSON_H}
            />
          </g>
        </g>
        {cheer && (
          <g key={cheer.id} className="bubble" transform="translate(-6 -78)">
            <rect
              x={-cheer.text.length * 2.4 - 8}
              y="-15"
              width={cheer.text.length * 4.8 + 16}
              height="20"
              rx="8"
            />
            <path d="M-4 5 L2 12 L6 5 Z" />
            <text x="0" y="-1.5" textAnchor="middle">
              {cheer.text}
            </text>
          </g>
        )}
      </g>

      {/* bursts after a move (keyed so each move replays them) */}
      {celebrate > 0 && move === 'up' && (
        <Burst
          key={`c${celebrate}`}
          type="confetti"
          x={at.x}
          y={at.y - 36}
          big={stepInLevel === 0}
        />
      )}
      {celebrate > 0 && move === 'down' && (
        <Burst key={`p${celebrate}`} type="pebbles" x={at.x + 6} y={at.y + 2} />
      )}
    </svg>
  );
}

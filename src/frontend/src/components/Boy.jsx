// The climber from the move logo, drawn with joints so he can really walk,
// climb and sit. He faces right. Poses and movements are in styles/boy.css.

/** A bare limb: thick rounded lines from joint to joint. */
function Arm({ side }) {
  return (
    <g className={`boy__arm boy__arm--${side}`}>
      <path className="boy__skin-line" d="M0 0V23" strokeWidth="9" />
      <path className="boy__sleeve" d="M0 0V11" strokeWidth="13" />
      <g transform="translate(0 23)">
        <g className={`boy__forearm boy__forearm--${side}`}>
          <path className="boy__skin-line" d="M0 0V18" strokeWidth="8" />
          {side === 'front' && <path className="boy__watch" d="M-4 14H4" strokeWidth="5" />}
          <circle className="boy__skin" cx="0.5" cy="22" r="5.4" />
        </g>
      </g>
    </g>
  );
}

function Leg({ side }) {
  return (
    <g className={`boy__thigh boy__thigh--${side}`}>
      <path className="boy__trousers" d="M0 0V38" strokeWidth="15" />
      <g transform="translate(0 38)">
        <g className={`boy__shin boy__shin--${side}`}>
          <path className="boy__skin-line" d="M0 30V38" strokeWidth="7" />
          <path className="boy__trousers" d="M0 0V31" strokeWidth="12" />
          <path
            className="boy__shoe"
            d="M-7 36Q-1 39 4 35Q8 40 15 42Q18 44 18 47H-7Q-9 41 -7 36Z"
          />
          <path className="boy__sole" d="M-7 47.5H18" />
        </g>
      </g>
    </g>
  );
}

function Face() {
  return (
    <>
      <g className="boy__face boy__face--happy">
        <path className="boy__line" d="M0.5 -20Q3 -24.5 5.5 -20M9.5 -20Q12 -24.5 14.5 -20" />
        <path className="boy__mouth" d="M3 -15.5H13Q12.5 -7.5 8 -7.5Q3.5 -7.5 3 -15.5Z" />
        <path className="boy__teeth" d="M4 -15.5H12V-13.5H4Z" />
        <circle className="boy__cheek" cx="0" cy="-15" r="2.4" />
      </g>
      <g className="boy__face boy__face--sad">
        <g className="boy__eyes">
          <ellipse cx="3.5" cy="-19" rx="1.7" ry="2.2" />
          <ellipse cx="12" cy="-19" rx="1.7" ry="2.2" />
        </g>
        <path className="boy__line" d="M0.5 -23.5L5.5 -26.5M10 -26.5L15 -23.5" />
        <path className="boy__line" d="M4 -9Q8 -14 12 -9" />
        <path className="boy__tear" d="M3 -16Q5.5 -12.5 3 -11.5Q0.5 -12.5 3 -16Z" />
      </g>
    </>
  );
}

/**
 * pose: 'sit' | 'walk' | 'climb'; mood: 'happy' | 'sad'.
 * Extra props (x, y, width, height) place the picture; it is 120 by 200.
 */
export function Boy({ pose, mood = 'happy', ...props }) {
  return (
    <svg
      {...props}
      className={`boy boy--${pose} boy--${mood}`}
      viewBox="0 0 120 200"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="boy__box" width="120" height="200" fill="none" />
      <g className="boy__body">
        <g transform="translate(52 108)">
          <Leg side="back" />
        </g>
        <g transform="translate(55 108)">
          <g className="boy__torso">
            <g transform="translate(4 -45)">
              <Arm side="back" />
            </g>
          </g>
        </g>
        <g transform="translate(57 108)">
          <Leg side="front" />
        </g>
        <g transform="translate(55 108)">
          <g className="boy__torso">
            <path
              className="boy__shirt"
              d="M-13 3C-14 -14 -18 -28 -15 -41C-13 -50 -5 -53 2 -53C10 -53 16 -49 17 -41C18 -28 15 -12 14 3Q0 7 -13 3Z"
            />
            <path
              className="boy__shirt-shade"
              d="M-13 3C-14 -14 -18 -28 -15 -41Q-13 -47 -8 -50C-10 -32 -7 -12 0 5Q-7 5 -13 3Z"
            />
            <g transform="translate(3 -51) scale(1.22)">
              <g className="boy__head">
                <path className="boy__skin-line" d="M0 3V-8" strokeWidth="9" />
                <ellipse className="boy__skin" cx="3.5" cy="-20" rx="14.5" ry="15.5" />
                <circle className="boy__skin-shade" cx="-9" cy="-17" r="3.6" />
                <Face />
                <path
                  className="boy__hair"
                  d="M-11 -17C-18 -27 -15 -38 -6 -40C-5 -44 1 -45 4 -41C7 -45 13 -44 14 -40C19 -40 21 -34 18 -30C18 -27 17 -26 16 -25C13 -30 7 -29 2 -31C0 -27 -5 -27 -6 -23C-9 -23 -10 -20 -11 -17Z"
                />
              </g>
            </g>
            <g transform="translate(-3 -44)">
              <Arm side="front" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

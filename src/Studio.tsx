import { useRef, useState, type PointerEvent } from "react";
import { ChevronRight, ChevronLeft, Pause, Play } from "lucide-react";

export function Brand({ name = "دفتري" }: { name?: string }) {
  return (
    <span className="brand">
      <img src="/mark.svg" width="42" height="42" alt="" />
      <span>{name}</span>
    </span>
  );
}

// Each object sits on the same two 1:2 axes, with its origin at ground level.
function Box({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path fill="#d87b36" d="M-24 -43V-12L0 0V-31Z" />
      <path fill="#ffb55d" d="M24 -43V-12L0 0V-31Z" />
      <path fill="#ffda8c" d="M-24 -43L0 -55 24 -43 0 -31Z" />
      <path fill="#fff0c3" d="M-15 -47.5L-9 -50.5 15 -38.5 9 -35.5Z" />
      <path fill="#ffebbb" d="M9 -35.5V-25L15 -28V-38.5Z" />
      <path fill="#fff" d="M-21 -33V-25L-10 -19.5V-27.5Z" />
      <path
        stroke="#914221"
        strokeWidth="1.6"
        d="M5 -7L12 -10.5M5 -11L12 -14.5"
      />
    </g>
  );
}
function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cy="-3" rx="16" ry="7" fill="#322a92" opacity=".2" />
      <rect x="-2.5" y="-26" width="5" height="23" fill="#443278" />
      <path d="M0-15C-35-15-12-87 0-87 12-87 35-15 0-15" fill="#199f91" />
      <path d="M0-15C-35-15-12-87 0-87Z" fill="#50ddbb" />
    </g>
  );
}
function Pin({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse
        className="echo"
        rx="19"
        ry="8"
        fill="none"
        stroke="#54edce"
        strokeWidth="2"
      />
      <g className="pin-float">
        <path
          fill="#15b8ac"
          d="M0-8Q-33-40-29-57A31 31 0 1 1 29-40Q19-22 0-8"
        />
        <path
          fill="url(#jade)"
          d="M0-8C-10-21-31-36-31-56A31 31 0 0 1 31-56C31-36 10-21 0-8"
        />
        <circle cy="-56" r="17" fill="#fff" />
        <path
          d="M-8-56l6 6 11-12"
          fill="none"
          stroke="#078f84"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}
function Depot() {
  return (
    <g>
      <Tree x={102} y={228} s={0.86} />
      <path fill="#aaa6f8" d="M92 248L299 352 454 275 252 174Z" />
      <g className="building">
        <path fill="#fbfbff" d="M112 239V131L206 67 300 225V333Z" />
        <path fill="#d2d3ff" d="M300 333V225L448 151V259Z" />
        <g transform="matrix(1 -.5 0 1 300 225)">
          <rect width="148" height="108" fill="url(#wall)" />
          {Array.from({ length: 18 }, (_, i) => (
            <path
              key={i}
              d={`M${i * 8 + 6} 0v103`}
              stroke="#b3b4eb"
              strokeWidth="1"
            />
          ))}
          <path d="M0 97h148v11H0" fill="#635ada" />
          <path d="M14 27h119v30H14z" fill="#eeefff" />
          {Array.from({ length: 6 }, (_, i) => (
            <path
              key={i}
              d={`M${i * 19 + 18} 30h16v23h-16z`}
              fill="url(#window)"
            />
          ))}
          <path d="M23 68h24v34H23" fill="#584ec7" />
          <path d="M28 73h14v12H28" fill="#b9dcff" />
          <path d="M13 59h122" stroke="#8580d9" strokeWidth="3" />
        </g>
        <g transform="matrix(1 .5 0 1 112 131)">
          <path d="M0 0L94-60 188 0v12L94-48 0 14" fill="#dfddff" />
          <path fill="#847aed" d="M0 97h188v11H0Z" />
          <path fill="#5540cd" d="M34 108V18h120v90Z" />
          <path fill="#201e64" d="M40 108V24h108v84Z" />
          <path d="M42 108L95 55 147 80v28Z" fill="#3a3692" />
          {[-1, 1].map((i) => (
            <g key={i} transform={`translate(${94 + 75 * i} 36)`}>
              <rect width="11" height="27" rx="2" fill="#564fbc" />
              <path stroke="#91ceff" d="M4 3v21" strokeWidth="3" />
            </g>
          ))}
          <path fill="#6341ed" d="M74 -8l20-11 20 11L94 3Z" />
          <path fill="#4f36c2" d="M74 -5L92 5v9L74 4Z" />
          <path fill="#9588fb" d="M96 5l18-10v9l-18 10Z" />
        </g>
        <path
          d="M99 130L206 60 462 142 302 223 206 76 99 145Z"
          fill="#352091"
        />
        <path d="M99 130L255 52 362 0 206 60" fill="#c7baff" />
        <path fill="#5f4bd5" d="M206 60L362 0 462 142 302 223Z" />
        <path fill="url(#roof)" d="M206 60L362 0 462 136 302 216Z" />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            stroke="#c6bfff"
            opacity=".38"
            strokeWidth="2.4"
            d={`M${212 + 13 * i} ${58 - 5 * i}L${308 + 13.33 * i} ${213 - 6.66 * i}`}
          />
        ))}
        <path
          d="M208 62L361 2"
          stroke="#cfc7ff"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M100 130L206 60 302 217 462 137"
          stroke="#a89dfa"
          fill="none"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path d="M302 218v8l160-80v-9" fill="#4032ad" />
        <path
          d="M32 0L80 -24H151L102 0Z"
          transform="translate(75 269) skewY(26.565)"
          fill="#a3a1e4"
        />
        <Box x={215} y={279} s={0.83} />
        <Box x={255} y={298} s={0.82} />
        <Box x={215} y={253} s={0.82} />
        <g transform="matrix(1 .5 0 1 152 175)">
          <g className="shutter">
            <path d="M0 0h108v84H0Z" fill="#a6a7f6" />
            {Array.from({ length: 10 }, (_, i) => (
              <path
                key={i}
                stroke="#6f66ce"
                strokeWidth="2"
                d={`M0 ${i * 8 + 4}h108`}
              />
            ))}
          </g>
        </g>
      </g>
      <Tree x={464} y={265} s={0.96} />
      <Tree x={489} y={270} s={0.65} />
      <g className="pallet">
        <path fill="#6451bf" d="M318 332l66-33 52 26-66 33z" />
        <path d="M318 332v8l52 26 66-33v-8l-66 33" fill="#3d3197" />
        <Box x={381} y={327} s={0.88} />
        <Box x={357} y={339} s={0.88} />
        <Box x={382} y={351} s={0.88} />
        <Box x={382} y={300} s={0.88} />
      </g>
      <g className="van">
        <path d="M49 284l101-50 62 31-102 50" fill="#42329c" opacity=".35" />
        <path d="M64 238l80-40 58 29v44l-80 40-58-29" fill="#d4d6ff" />
        <path d="M64 238l80-40 58 29-80 40" fill="white" />
        <path d="M122 267l80-40v44l-80 40" fill="#aca9f4" />
        <path d="M64 238l58 29v44l-58-29" fill="#6d61dc" />
        <path d="M121 302l81-40v9l-81 41" fill="#5a4bca" />
        <path
          fill="#7060df"
          d="M151 261l10-11 10 1-10 10zM151 264l9 1v11l-9-1zM163 264l9-10v11l-9 10z"
        />
        <path fill="#6350e2" d="M43 276l15-25 16-7 49 24v44l-24 12-56-28z" />
        <path fill="#a194ff" d="M58 251l16-7 49 24-16 8Z" />
        <path fill="#4630bd" d="M99 324v-20l8-28 16-8v44Z" />
        <path d="M49 276l12-20 41 21-7 22Z" fill="url(#window)" />
        <path d="M104 298l6-19 9-5v17Z" fill="#262561" />
        <path d="M43 291l56 28v7l-56-28" fill="#332a86" />
        <path d="M47 284l9 5M84 303l10 5" stroke="#ffe3aa" strokeWidth="5" />
        {[114, 179].map((x) => (
          <g
            key={x}
            transform={`translate(${x} ${321 - (x - 100) * 0.5}) skewY(-26.565)`}
          >
            <ellipse rx="10" ry="12" fill="#282049" />
            <ellipse rx="5" ry="6.5" fill="#d4d7f7" />
          </g>
        ))}
      </g>
      <Pin x={117} y={151} />
    </g>
  );
}
function Accounts() {
  return (
    <g>
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${128 + i * 75} ${280 - i * 24})`}>
          <g className="bar-grow" style={{ animationDelay: 0.08 * i + "s" }}>
            <path
              fill={i === 3 ? "#00a58e" : "#5340ce"}
              d={`M0 0l32 -16v${-64 - i * 31}l-32 16Z`}
            />
            <path
              d={`M0 0l-32-16v${-64 - i * 31}l32 16Z`}
              fill={i === 3 ? "#50e4b8" : "#9689fa"}
            />
            <path
              transform={`translate(0 ${-64 - i * 31})`}
              d="M0 0l-32-16 32-16 32 16Z"
              fill={i === 3 ? "#affbe3" : "#d8d2ff"}
            />
          </g>
        </g>
      ))}
      <path
        className="draw"
        pathLength="1"
        d="M87 152L180 76 228 100 320 14m-36 1 36-1v36"
        fill="none"
        stroke="#53e8c6"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="10"
      />
      {[0, 1, 2].map((j) => (
        <g key={j} transform={`translate(${255 + j * 77} ${340 - 28 * j})`}>
          {Array.from({ length: 3 + j * 3 }, (_, i) => (
            <g key={i} transform={`translate(0 ${-i * 12})`}>
              <rect fill="#f1943e" x="-46" y="-12" width="92" height="13" />
              <ellipse fill="#d7782a" rx="46" ry="21" />
              <ellipse fill="#ffbe56" cy="-3" rx="46" ry="21" />
              <ellipse fill="#ffdf8f" cy="-12" rx="46" ry="21" />
              <ellipse
                fill="none"
                stroke="#eaa448"
                strokeWidth="2"
                cy="-12"
                rx="36"
                ry="15"
              />
            </g>
          ))}
        </g>
      ))}
    </g>
  );
}
function Calendar() {
  return (
    <g>
      <g transform="matrix(1 .5 0 1 112 26)">
        <rect x="15" y="-11" rx="20" width="248" height="222" fill="#a5a2f0" />
        <rect rx="20" width="248" height="222" fill="white" />
        <path d="M0 56V22Q0 0 22 0H226Q248 0 248 22V56Z" fill="url(#roof)" />
        {[32, 91, 150, 209].map((x) => (
          <rect
            key={x}
            x={x}
            y="-22"
            rx="8"
            width="13"
            height="51"
            fill="#f4b355"
          />
        ))}
        {Array.from({ length: 20 }, (_, i) => (
          <rect
            key={i}
            className="calendar-cell"
            x={22 + (i % 5) * 43}
            y={74 + Math.floor(i / 5) * 34}
            rx="6"
            width="29"
            height="23"
            fill={i === 7 ? "#17c7aa" : "#d6d3fb"}
            style={{ animationDelay: i * 28 + "ms" }}
          />
        ))}
      </g>
      <g transform="translate(390 249) skewY(-17)">
        <circle cx="16" cy="-3" r="80" fill="#6c61c3" />
        <circle r="80" fill="#5034c9" />
        <circle r="69" fill="#fafaff" />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            stroke="#827ad6"
            strokeWidth="4"
            d="M0 -59v8"
            transform={`rotate(${30 * i})`}
          />
        ))}
        <path
          stroke="#352374"
          d="M-32-20L0 0"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          className="minute"
          d="M0 0L20-40"
          stroke="#12bca5"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle r="7" fill="#352374" />
      </g>
      <Pin x={425} y={144} />
    </g>
  );
}
export function Scene({ index }: { index: number }) {
  return (
    <svg
      className="scene"
      viewBox="0 -12 560 430"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="roof" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#b4aaff" />
          <stop offset="1" stopColor="#6955ed" />
        </linearGradient>
        <linearGradient id="wall" x2="1" y2="1">
          <stop stopColor="#b9bcf7" />
          <stop offset="1" stopColor="#e3e3ff" />
        </linearGradient>
        <linearGradient id="jade" x2="0" y2="1">
          <stop stopColor="#7df4d5" />
          <stop offset="1" stopColor="#17cbae" />
        </linearGradient>
        <linearGradient id="window" x2="1" y2="1">
          <stop stopColor="#5150ab" />
          <stop offset="1" stopColor="#202268" />
        </linearGradient>
      </defs>
      <path
        className="orbit"
        d="M0 198l243-122q30-15 60 0l241 120q35 18 0 36L306 351q-27 13-59 0L6 230Q-24 215 0 198Z"
        stroke="#cbc8ff"
        strokeDasharray="5 8"
        opacity=".68"
      />
      <path
        d="M26 280l254-127 254 127q16 8 0 16L296 415q-16 8-32 0L26 296q-16-8 0-16Z"
        fill="#1a1371"
        opacity=".32"
      />
      <path
        fill="#9690e3"
        d="M18 260v17q0 7 10 12l236 118q16 8 32 0l236-118q10-5 10-12v-17Z"
      />
      <path fill="#7368cf" d="M280 398v13q8 0 16-4l236-118q10-5 10-12v-17Z" />
      <path
        d="M28 250l236-118q16-8 32 0l236 118q20 10 0 20L296 388q-16 8-32 0L28 270q-20-10 0-20Z"
        stroke="#f7f6ff"
        strokeWidth="3"
        fill="#e2e1ff"
      />
      {index === 0 ? <Depot /> : index === 1 ? <Accounts /> : <Calendar />}
    </svg>
  );
}
const slides = [
  ["كل مستودعاتك بمكان واحد", "تابع الكميات وحركات المخزون لكل مستودع."],
  ["حساباتك تحت عينك", "راجع رصيدك واعرف كم إلك وكم عليك."],
  ["يومك مرتّب", "تابع المواعيد والدفعات المستحقة من مكان واحد."],
];
export function Studio() {
  const [slide, select] = useState(0),
    [paused, pause] = useState(false);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  function start(e: PointerEvent<HTMLElement>) {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      (e.target as Element).closest("button")
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  function end(e: PointerEvent<HTMLElement>) {
    const origin = swipe.current;
    if (!origin || origin.id !== e.pointerId) return;
    swipe.current = null;
    e.currentTarget.style.removeProperty("--pull");
    const delta = e.clientX - origin.x;
    if (
      e.type === "pointerup" &&
      Math.abs(delta) > Math.max(36, Math.abs(e.clientY - origin.y) * 1.4)
    ) {
      select((slide + (delta > 0 ? 1 : slides.length - 1)) % slides.length);
    }
  }
  function tilt(e: PointerEvent<HTMLElement>) {
    if (paused) return;
    if (swipe.current?.id === e.pointerId) {
      const x = Math.max(
        -32,
        Math.min(32, (e.clientX - swipe.current.x) * 0.3),
      );
      e.currentTarget.style.setProperty("--pull", x + "px");
      return;
    }
    if (e.pointerType !== "mouse") return;
    const el = e.currentTarget,
      rect = el.getBoundingClientRect();
    el.style.setProperty(
      "--rx",
      ((e.clientY - rect.top) / rect.height - 0.5) * -8 + "deg",
    );
    el.style.setProperty(
      "--ry",
      ((e.clientX - rect.left) / rect.width - 0.5) * 12 + "deg",
    );
  }
  return (
    <aside
      className={"studio" + (paused ? " paused" : "")}
      onPointerDown={start}
      onPointerMove={tilt}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--rx");
        e.currentTarget.style.removeProperty("--ry");
      }}
      aria-label="جولة في دفتري"
    >
      <div className="studio-grid" />
      <div className="studio-art" key={slide}>
        <Scene index={slide} />
      </div>
      <div className="caption" aria-live="polite">
        <div key={slide}>
          <h2>{slides[slide][0]}</h2>
          <p>{slides[slide][1]}</p>
        </div>
      </div>
      <div className="studio-nav">
        <button
          type="button"
          aria-label="السابق"
          onClick={() => select((slide + 2) % 3)}
        >
          <ChevronRight />
        </button>
        {slides.map(([title], i) => (
          <button
            type="button"
            className="step"
            key={title}
            aria-label={title}
            aria-pressed={slide === i}
            onClick={() => select(i)}
          />
        ))}
        <button
          type="button"
          aria-label="التالي"
          onClick={() => select((slide + 1) % 3)}
        >
          <ChevronLeft />
        </button>
      </div>
      <button
        type="button"
        className="studio-toggle"
        aria-label={paused ? "تشغيل الحركة" : "إيقاف الحركة"}
        onClick={() => pause(!paused)}
      >
        {paused ? <Play /> : <Pause />}
      </button>
    </aside>
  );
}

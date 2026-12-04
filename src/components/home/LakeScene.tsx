/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";

/*
  The animated lake behind the homepage. The painting is split into a still
  background plus a few cut-out layers (tree canopy, two cattail clusters, the
  bobber) that sway and bob with CSS. Ripples and twinkles are drawn on top in
  SVG. Everything is positioned in the painting's own 2172 x 724 grid, as
  percentages, so the layers stay locked to the background at any size.
*/

const SCENE_W = 2172;
const SCENE_H = 724;

type Layer = { name: string; x: number; y: number; w: number; h: number; origin: string };

// x/y/w/h from the layer cutter; origin is where each piece pivots from
const LAYERS: Layer[] = [
  { name: "tree", x: 0, y: 0, w: 743, h: 193, origin: "17.5% 171%" }, // pivots from the trunk
  { name: "cattails-left", x: 171, y: 331, w: 165, h: 140, origin: "50% 100%" },
  { name: "cattails-right", x: 1841, y: 473, w: 331, h: 251, origin: "50% 100%" },
  { name: "bobber", x: 1040, y: 473, w: 29, h: 32, origin: "50% 50%" },
];

const BOBBER = { x: 1055, y: 499 };

// [x, y, size, delay seconds], all on open water
const SPARKLES: [number, number, number, number][] = [
  [1157, 396, 7, 0.33],
  [1388, 598, 7, 4.09],
  [1203, 318, 13, 1.91],
  [1833, 331, 13, 2.63],
  [912, 448, 11, 0.65],
  [1237, 438, 8, 0.46],
  [1444, 311, 13, 0.27],
  [1428, 431, 11, 3.5],
  [1568, 485, 9, 1.12],
  [1479, 357, 7, 2.58],
  [1343, 529, 9, 2.74],
  [1342, 402, 8, 3.41],
  [1813, 460, 9, 3.13],
  [1827, 533, 7, 3.78],
  [1610, 333, 7, 3.29],
  [1277, 383, 7, 4.23],
  [1086, 447, 8, 3.32],
  [1334, 315, 8, 2.02],
  [1210, 512, 9, 3.07],
  [1157, 354, 8, 0.05],
  [1013, 434, 9, 0.02],
  [1981, 327, 11, 4.05],
  [2033, 586, 11, 1.79],
  [1738, 351, 9, 2.76],
  [1620, 382, 13, 0.1],
  [1721, 485, 8, 3.11],
  [1721, 452, 7, 3.13],
  [1267, 337, 9, 3.47],
  [1895, 399, 8, 3.68],
  [1889, 300, 11, 4.09],
];

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export function LakeScene() {
  return (
    <div className="gs-scene-wrap" aria-hidden="true">
      <div className="gs-scene">
        <img className="gs-layer gs-base" src="/home/lake/base.webp" alt="" fetchPriority="high" />
        {LAYERS.map((l) => (
          <img
            key={l.name}
            className={`gs-layer gs-anim gs-${l.name}`}
            src={`/home/lake/${l.name}.webp`}
            alt=""
            style={{
              left: pct(l.x, SCENE_W),
              top: pct(l.y, SCENE_H),
              width: pct(l.w, SCENE_W),
              transformOrigin: l.origin,
            }}
          />
        ))}
        <svg className="gs-fx" viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} preserveAspectRatio="none">
          {[0, 1, 2].map((i) => (
            <ellipse
              key={i}
              className="gs-anim gs-ripple"
              cx={BOBBER.x}
              cy={BOBBER.y}
              rx={130}
              ry={26}
              style={{ animationDelay: `${-i * 1.4}s` } as CSSProperties}
            />
          ))}
          {SPARKLES.map(([x, y, s, d], i) => (
            <g key={i} className="gs-anim gs-sparkle" style={{ animationDelay: `${d}s`, animationDuration: `${2.4 + (i % 5) * 0.45}s` }}>
              <rect x={x - s} y={y - 1.5} width={s * 2} height={3} />
              <rect x={x - 1.5} y={y - s} width={3} height={s * 2} />
              <rect x={x - 3} y={y - 3} width={6} height={6} />
            </g>
          ))}
        </svg>
      </div>
      <div className="gs-shade" />
    </div>
  );
}

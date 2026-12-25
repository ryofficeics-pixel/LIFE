import { SPECIES_COLOUR } from '../render/palette';
import { OUTLINE, OUTLINES, SPECIES_SHAPE } from '../render/shapes';
import type { Species } from '../sim/protocol';

const points = (outline: readonly (readonly [number, number])[]) => outline.map(([x, y]) => `${x},${y}`).join(' ');

/** The same shape and colour as on the map. */
export function SpeciesMark({ species }: { species: Species }) {
  const paint = { fill: SPECIES_COLOUR[species], stroke: OUTLINE, strokeWidth: 0.25 };
  const shape = SPECIES_SHAPE[species];
  return (
    <svg className="mark" viewBox="-1.4 -1.4 2.8 2.8" aria-hidden="true">
      {shape === 'circle' ? (
        <circle r="0.95" {...paint} />
      ) : (
        <polygon points={points(OUTLINES[shape])} {...paint} />
      )}
    </svg>
  );
}

export function HexMark({ colour }: { colour: string }) {
  return (
    <svg className="mark" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true">
      <polygon points="0,-1 0.87,-0.5 0.87,0.5 0,1 -0.87,0.5 -0.87,-0.5" fill={colour} />
    </svg>
  );
}

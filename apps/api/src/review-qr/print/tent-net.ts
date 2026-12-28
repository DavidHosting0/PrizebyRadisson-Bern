/**
 * Flat shape of the table tent: one sheet, three folds, no glue.
 *
 *   flap · side 1 (upside down) · ridge · side 2 · flap
 *
 * The two flaps form the base. Each has a slit from one edge to the middle, one from the left,
 * the other from the right, so they slide into each other and hold.
 */

/** Millimetres; the sides are A6 upright. */
export const TENT = {
  width: 105,
  face: 148,
  /** Depth of the standing tent. */
  base: 64,
  /** Part of a flap beyond its slit. */
  lock: 14,
};

export const TENT_FLAP = TENT.base / 2 + TENT.lock;
export const TENT_HEIGHT = (TENT.face + TENT_FLAP) * 2;

/** Distance of each fold from the top edge of the sheet. */
export const TENT_FOLDS = [TENT_FLAP, TENT_FLAP + TENT.face, TENT_FLAP + TENT.face * 2];

/** The flaps are a little narrower than the sides, so the base never sticks out. */
const INSET = 1.5;
const CORNER = 8;
/** Each slit goes slightly past the middle, otherwise the flaps would not close completely. */
const OVERCUT = 0.5;

/** Slit in the upper and in the lower flap, as seen on the flat sheet. */
export const TENT_SLITS = [
  { y: TENT.lock, from: INSET, to: TENT.width / 2 + OVERCUT },
  { y: TENT_HEIGHT - TENT.lock, from: TENT.width - INSET, to: TENT.width / 2 - OVERCUT },
];

/** Outline as an SVG path. Turned by 180° it is the same, so the sheet cannot be cut the wrong way round. */
export const TENT_OUTLINE = (() => {
  const left = INSET;
  const right = TENT.width - INSET;
  const [top, , bottom] = TENT_FOLDS as [number, number, number];
  const step = 3;
  return [
    `M0 ${top} L${left} ${top - step} L${left} ${CORNER} Q${left} 0 ${left + CORNER} 0`,
    `L${right - CORNER} 0 Q${right} 0 ${right} ${CORNER} L${right} ${top - step} L${TENT.width} ${top}`,
    `L${TENT.width} ${bottom} L${right} ${bottom + step} L${right} ${TENT_HEIGHT - CORNER}`,
    `Q${right} ${TENT_HEIGHT} ${right - CORNER} ${TENT_HEIGHT} L${left + CORNER} ${TENT_HEIGHT}`,
    `Q${left} ${TENT_HEIGHT} ${left} ${TENT_HEIGHT - CORNER} L${left} ${bottom + step} L0 ${bottom} Z`,
  ].join(' ');
})();

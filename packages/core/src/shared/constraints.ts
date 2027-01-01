// packages/core/src/shared/constraints.ts

export interface NormalizedNodeConstraints {
  availableWidth: number;
  requestedMinWidth: number;
  effectiveMinWidth: number;
  requestedIdealWidth: number;
  effectiveIdealWidth: number;
  idealHeight: number;
  minHeight: number;
  maxHeight: number;
}

/**
 * Normalizes a widget's declarative constraints against the actual usable container width.
 *
 * Responsive policy:
 * - Preserves `requestedMinWidth` whenever `availableWidth >= requestedMinWidth`.
 * - Explicitly relaxes `effectiveMinWidth` to `availableWidth` when the container
 *   is narrower than `requestedMinWidth`, preventing horizontal container overflow.
 * - Never mutates declarative DOM attributes.
 */
export function normalizeNodeConstraints(
  availableWidth: number,
  requestedMinWidth: number,
  requestedIdealWidth: number,
  requestedIdealHeight: number,
  maxWidth: number = 1600,
  explicitMinHeight?: number,
  explicitMaxHeight?: number
): NormalizedNodeConstraints {
  const safeAvail = Math.max(1, Number.isFinite(availableWidth) ? availableWidth : 320);
  const reqMin = Math.max(1, Number.isFinite(requestedMinWidth) ? requestedMinWidth : 200);
  const reqIdealW = Math.max(1, Number.isFinite(requestedIdealWidth) ? requestedIdealWidth : 400);
  const idealH = Math.max(1, Number.isFinite(requestedIdealHeight) ? requestedIdealHeight : 300);

  const effectiveMinWidth = Math.min(reqMin, safeAvail);
  const upperW = Math.min(maxWidth, safeAvail);
  const effectiveIdealWidth = Math.min(upperW, Math.max(effectiveMinWidth, reqIdealW));

  const minHeight = explicitMinHeight ?? idealH * 0.5;
  const maxHeight = explicitMaxHeight ?? idealH * 2.5;

  return {
    availableWidth: safeAvail,
    requestedMinWidth: reqMin,
    effectiveMinWidth,
    requestedIdealWidth: reqIdealW,
    effectiveIdealWidth,
    idealHeight: idealH,
    minHeight,
    maxHeight,
  };
}

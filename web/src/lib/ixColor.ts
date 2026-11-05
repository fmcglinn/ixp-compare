// One colour per selected IX, keyed by its 1-based position in the selection (the number on
// its picker chip). Eight validated hues; IX 9 onward share a neutral grey and are told apart
// by the number, which is always shown next to the colour.
export const IX_HUES = 8

/** 1..IX_HUES for a colour slot, null past that. */
export function ixSlot(ordinal: number): number | null {
  return Number.isInteger(ordinal) && ordinal >= 1 && ordinal <= IX_HUES ? ordinal : null
}

/** CSS colour for an IX ordinal. */
export function ixColor(ordinal: number): string {
  const slot = ixSlot(ordinal)
  return slot === null ? 'var(--muted)' : `var(--ix-${slot})`
}

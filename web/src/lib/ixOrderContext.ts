import { createContext, useContext } from 'react'

/** The selected IX ids in picker order. Colours and numbers follow this, not the loaded list,
 *  so an IX that failed to load does not shift the others' colours. */
export const IxOrderContext = createContext<readonly number[] | null>(null)

/** id -> 1-based ordinal. Without a provider (tests), falls back to the order of `fallback`. */
export function useIxOrdinal(fallback: readonly { id: number }[] = []): (id: number) => number {
  const ids = useContext(IxOrderContext) ?? fallback.map((x) => x.id)
  return (id) => {
    const i = ids.indexOf(id)
    return i === -1 ? ids.length + 1 : i + 1
  }
}


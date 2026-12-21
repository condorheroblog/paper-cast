// Linear undo/redo stack of immutable snapshots.
export function createHistory<T>(limit = 80) {
  let entries: T[] = []
  let index = -1

  function same(a: T, b: T) {
    return JSON.stringify(a) === JSON.stringify(b)
  }

  return {
    /** Append a snapshot unless it repeats the current one. */
    push(state: T) {
      if (index >= 0 && same(entries[index], state))
        return false
      entries = entries.slice(0, index + 1)
      entries.push(state)
      if (entries.length > limit)
        entries.shift()
      index = entries.length - 1
      return true
    },
    /** Drop every entry and start over from the given snapshot. */
    reset(state: T) {
      entries = [state]
      index = 0
    },
    undo() {
      return index > 0
        ? entries[--index]
        : undefined
    },
    redo() {
      return index < entries.length - 1
        ? entries[++index]
        : undefined
    },
    get canUndo() {
      return index > 0
    },
    get canRedo() {
      return index < entries.length - 1
    },
  }
}

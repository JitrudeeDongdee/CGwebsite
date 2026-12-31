import { useEffect, useRef } from 'react'

/** By place on the keyboard, so WASD works with the Thai layout on too. */
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
}

/** Somewhere the keys mean something else: a field, a menu, a window on top. */
const TAKEN =
  'input,textarea,select,[contenteditable=true],[role=dialog],[role=menu],[role=listbox],[role=combobox],[role=slider],[role=radiogroup],[role=tablist]'

/**
 * Arrow keys and WASD, for as long as they are held down: `move` is called on
 * every frame with the direction (right and up are positive) and the seconds
 * since the last one.
 */
export function useMoveKeys(move: (x: number, y: number, seconds: number) => void) {
  const latest = useRef(move)
  useEffect(() => {
    latest.current = move
  })
  useEffect(() => {
    const held = new Set<string>()
    let frame = 0
    let last = 0
    const step = (now: number) => {
      const seconds = Math.min(0.1, (now - last) / 1000)
      last = now
      let [x, y] = [0, 0]
      for (const code of held) {
        x += KEYS[code][0]
        y += KEYS[code][1]
      }
      const length = Math.hypot(x, y)
      if (length) latest.current(x / Math.max(1, length), y / Math.max(1, length), seconds)
      frame = held.size ? requestAnimationFrame(step) : 0
    }
    const down = (e: KeyboardEvent) => {
      if (!(e.code in KEYS) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof Element && e.target.closest(TAKEN)) return
      e.preventDefault()
      held.add(e.code)
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }
    const up = (e: KeyboardEvent) => {
      // On a Mac a letter's keyup never comes while ⌘ is down.
      if (e.key === 'Meta') held.clear()
      held.delete(e.code)
    }
    const drop = () => held.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', drop)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', drop)
    }
  }, [])
}

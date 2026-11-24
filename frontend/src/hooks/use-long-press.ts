import { useEffect, useRef, type PointerEvent } from "react"

/** How long a finger rests before the press counts (ms), and how far it may wander meanwhile (px) before it is a drag instead. */
const DELAY = 600
const SLOP = 8

type Press = { timer: ReturnType<typeof setTimeout>; x: number; y: number }

/**
 * A long press with a finger or pen (a mouse has right-click): `onPress` gets the pressed element and the point after `DELAY` ms
 * without moving more than `SLOP` px. Any larger move cancels it, so dragging stays dragging and a press never starts a drag.
 * Spread the returned handlers on the element whose descendants are pressed.
 */
export function useLongPress(onPress: (target: Element, at: { x: number; y: number }) => void) {
  const press = useRef<Press | null>(null)
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => cancel, [])
  return {
    onPointerDown: (event: PointerEvent) => {
      cancel()
      if (event.pointerType === "mouse" || !(event.target instanceof Element)) return
      const { target, clientX: x, clientY: y } = event
      const timer = setTimeout(() => {
        press.current = null
        onPress(target, { x, y })
      }, DELAY)
      press.current = { timer, x, y }
    },
    onPointerMove: (event: PointerEvent) => {
      const start = press.current
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
  }
}

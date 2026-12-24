import { useRef, type ReactNode } from 'react'
import type * as THREE from 'three'
import { useGlide } from './interact'

type Place = [number, number, number]

/** Turns about a hinge standing at `hinge`. Children stay in the outer frame. */
export function Hinged({
  open,
  hinge,
  angle,
  axis = 'y',
  children,
}: {
  open: boolean
  hinge: Place
  /** Radians when fully open. */
  angle: number
  axis?: 'x' | 'y'
  children: ReactNode
}) {
  const group = useRef<THREE.Group>(null)
  useGlide(open ? 1 : 0, (t) => {
    if (group.current) group.current.rotation[axis] = angle * t
  })
  return (
    <group ref={group} position={hinge}>
      <group position={[-hinge[0], -hinge[1], -hinge[2]]}>{children}</group>
    </group>
  )
}

/** Slides along by `by` when open. */
export function Sliding({ open, by, children }: { open: boolean; by: Place; children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useGlide(open ? 1 : 0, (t) => group.current?.position.set(by[0] * t, by[1] * t, by[2] * t))
  return <group ref={group}>{children}</group>
}

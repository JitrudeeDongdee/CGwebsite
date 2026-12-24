import { useRef } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Glow } from './Garden'
import { useSolid } from './Surfaces'

/** A small fire: three tongues that never stand still, and the light round them. */
export function Flames({ size, at }: { size: number; at: [number, number, number] }) {
  const group = useRef<THREE.Group>(null)
  const outer = useSolid(
    { color: '#FF5A00', roughness: 1, metalness: 0 },
    { emissive: '#FF4A00', emissiveIntensity: 0.55, transparent: true, opacity: 0.8 },
  )
  const core = useSolid({ color: '#FFE08A', roughness: 1, metalness: 0 }, { emissive: '#FFD060', emissiveIntensity: 0.6 })
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    group.current?.children.forEach((tongue, i) => {
      tongue.scale.y = 1 + Math.sin(t * (7 + i * 2.3) + i) * 0.18 + Math.sin(t * 13 + i * 2) * 0.08
      tongue.rotation.z = Math.sin(t * 4 + i * 1.7) * 0.1
    })
  })
  return (
    <group position={at}>
      <group ref={group}>
        {[[0, 0, 1], [0.22, 0.1, 0.65], [-0.2, -0.12, 0.7]].map(([x, z, s], i) => (
          <group key={i} position={[x * size, 0, z * size]}>
            <mesh position={[0, size * 0.42 * s, 0]} material={outer}>
              <coneGeometry args={[size * 0.24 * s, size * 0.95 * s, 10]} />
            </mesh>
            <mesh position={[0, size * 0.24 * s, 0]} material={core}>
              <coneGeometry args={[size * 0.13 * s, size * 0.52 * s, 10]} />
            </mesh>
          </group>
        ))}
      </group>
      <Glow size={[size * 6, size * 6]} at={[0, 0.02 - at[1] + 0.03, 0]} strength={0.4} />
    </group>
  )
}

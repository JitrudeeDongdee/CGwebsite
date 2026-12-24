import { useSolid } from './Surfaces'
import { Glow } from './Garden'

export interface Downlight {
  x: number
  y: number
  z: number
  /** Face of the wall it washes, if one is close. */
  wall?: { x: number; z: number; turn: number }
}

/** Recessed lamps in a soffit. Lit faces and painted-on light, not real lamps. */
export function Downlights({ lamps, lit }: { lamps: Downlight[]; lit: boolean }) {
  const lens = useSolid(
    { color: '#FFE8C4', roughness: 1, metalness: 0 },
    { emissive: '#FFC97A', emissiveIntensity: lit ? 4 : 0.7 },
  )
  return (
    <>
      {lamps.map((lamp, i) => (
        <group key={i}>
          <mesh position={[lamp.x, lamp.y, lamp.z]} material={lens}>
            <cylinderGeometry args={[0.055, 0.055, 0.02, 16]} />
          </mesh>
          {lit && <Glow size={[0.9, 0.9]} at={[lamp.x, lamp.y - 0.012, lamp.z]} turn={[Math.PI / 2, 0, 0]} strength={0.5} />}
          {lit && lamp.wall && (
            <Glow
              size={[1.3, 2.6]}
              at={[lamp.wall.x, lamp.y - 0.75, lamp.wall.z]}
              turn={[0, lamp.wall.turn, 0]}
              strength={0.42}
            />
          )}
        </group>
      ))}
    </>
  )
}

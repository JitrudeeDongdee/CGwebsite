import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/** A programme on: sky over hills, bright enough to read as a lit screen. */
export function Screen({ width, height, at }: { width: number; height: number; at: [number, number, number] }) {
  const map = useMemo(() => {
    const el = document.createElement('canvas')
    el.width = 160
    el.height = 90
    const ctx = el.getContext('2d')!
    const sky = ctx.createLinearGradient(0, 0, 0, 90)
    sky.addColorStop(0, '#2B6FC2')
    sky.addColorStop(0.6, '#F6C78B')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 160, 90)
    for (const [y, tone] of [[56, '#3D6E63'], [68, '#244A3F']] as const) {
      ctx.fillStyle = tone
      ctx.beginPath()
      ctx.moveTo(0, 90)
      for (let x = 0; x <= 160; x += 4) ctx.lineTo(x, y + Math.sin(x / 17 + y) * 8)
      ctx.lineTo(160, 90)
      ctx.fill()
    }
    const made = new THREE.CanvasTexture(el)
    made.colorSpace = THREE.SRGBColorSpace
    return made
  }, [])
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh position={at}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  )
}

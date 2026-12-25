/**
 * Where make-piece-pictures.mjs photographs each piece, on the dev server only:
 * /scripts/piece-studio.html, then `show('sofa')`. Not part of the build.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { fixtureSpec, isBalcony } from '../src/drawing/fixtures'
import type { DrawFixture, FixtureKind } from '../src/drawing/types'
import { Attached } from '../src/scene3d/Balcony'
import { PieceModel } from '../src/scene3d/Furniture'

const BACKDROP = '#D5DCD8'
/** Long thin things read better seen less from the end. */
const TURN: Partial<Record<FixtureKind, number>> = { steppingStones: 0.75, stairStraight: 0.95, lounger: 0.85 }
/** How far above the horizon, in degrees: flat things need looking down on. */
const FLAT: FixtureKind[] = ['pool', 'patio', 'steppingStones', 'rug', 'tatami', 'solar']

/** Leaves and firelight measure bigger than they look. */
const CLOSER: Partial<Record<FixtureKind, number>> = { firePit: 1.9, tree: 1.6, shrub: 1.6, grassClump: 1.25, plantPot: 1.4, planterBed: 1.2, palm: 1.35, flowerClump: 1.3, dogBrown: 1.18, dogBlack: 1.18, dogSpotted: 1.18, dogRunning: 1.1, dogPlaying: 1.15 }

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} renderOrder={1}>
      <planeGeometry args={[200, 200]} />
      {/* Gives way to a pool, like the lawn does: see useGroundMaterial. */}
      <meshBasicMaterial color={BACKDROP} toneMapped={false} stencilWrite stencilRef={1} stencilFunc={THREE.NotEqualStencilFunc} />
    </mesh>
  )
}

function Studio() {
  const [kind, setKind] = useState<FixtureKind>('sofa')
  useEffect(() => {
    Object.assign(window, { show: setKind })
  }, [])
  const spec = fixtureSpec(kind)
  const fixture = useMemo<DrawFixture>(
    () => ({ id: `studio-${kind}`, kind, x: 0, y: 0, width: spec.width, depth: spec.depth, rotation: 0 }),
    [kind, spec],
  )
  const { scene, camera, gl } = useThree()
  const piece = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.42
  }, [gl, scene])

  useLayoutEffect(() => {
    const frame = () => {
      if (!piece.current) return
      const box = new THREE.Box3().setFromObject(piece.current)
      // The basin is under the ground.
      if (kind === 'pool') box.min.y = 0
      // The stove, not the length of its flue or the reach of its light.
      if (kind === 'woodStove') box.set(new THREE.Vector3(-0.45, 0, -0.45), new THREE.Vector3(0.45, 1.25, 0.45))
      // The lamps, not the drop from the ceiling.
      if (kind === 'pendant') box.max.y = 2.15
      const cam = camera as THREE.OrthographicCamera
      const up = THREE.MathUtils.degToRad(FLAT.includes(kind) ? 42 : 24)
      const round = TURN[kind] ?? 0.6
      const centre = box.getCenter(new THREE.Vector3())
      cam.position.set(Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up)).multiplyScalar(60).add(centre)
      cam.lookAt(centre)
      cam.updateMatrixWorld()
      const seen = new THREE.Box3()
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z]) seen.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse))
      const half = (Math.max(seen.max.x - seen.min.x, seen.max.y - seen.min.y) / 2) * (1.12 / (CLOSER[kind] ?? 1))
      const [mx, my] = [(seen.min.x + seen.max.x) / 2, (seen.min.y + seen.max.y) / 2]
      Object.assign(cam, { left: mx - half, right: mx + half, top: my + half, bottom: my - half, near: 1, far: 200, zoom: 1 })
      cam.updateProjectionMatrix()
    }
    frame()
    // Again once photographs of the surfaces and leaves are in.
    const timer = setInterval(frame, 300)
    return () => clearInterval(timer)
  }, [camera, kind])

  const reach = Math.max(spec.width, spec.depth, 3) * 1.2
  return (
    <>
      <color attach="background" args={[BACKDROP]} />
      <hemisphereLight args={['#FFFFFF', '#B9BDB2', 0.4]} />
      <directionalLight
        position={[6, 14, 9]}
        intensity={1.75}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
      />
      <Ground />
      {kind !== 'pool' && !isBalcony(kind) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.006, 0]} receiveShadow renderOrder={2}>
          <planeGeometry args={[60, 60]} />
          <shadowMaterial opacity={0.3} />
        </mesh>
      )}
      <group ref={piece} key={kind}>
        {isBalcony(kind) ? (
          <Attached
            fixture={fixture}
            covered={false}
            look={{ color: '#FBFAF7', pattern: 'paint', soffit: '#B08152', roofed: true, night: false }}
          />
        ) : kind === 'column' ? (
          <mesh position={[0, 0.6, 0]} castShadow>
            <boxGeometry args={[spec.width, 1.2, spec.depth]} />
            <meshStandardMaterial color="#C9C6BF" roughness={0.9} />
          </mesh>
        ) : (
          <PieceModel fixture={fixture} on={kind === 'floorLamp' || kind === 'woodStove' || kind === 'firePit' || kind === 'tv' || kind === 'mediaWall' || kind === 'litShelf' || kind === 'pendant' || kind === 'closetIsland'} />
        )}
      </group>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <Canvas orthographic shadows="percentage" dpr={1} gl={{ antialias: true, stencil: true, toneMapping: THREE.NeutralToneMapping }} camera={{ position: [10, 8, 10] }}>
    <Studio />
  </Canvas>,
)

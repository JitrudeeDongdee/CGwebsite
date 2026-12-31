import type { DoorLeaf } from '../drawing/types'

export interface Finish {
  color: string
  roughness: number
  metalness: number
  grain?: boolean
}

/** The leaf of each kind, and its frame where it does not take the house's. */
export const FINISH: Record<DoorLeaf, { leaf: Finish; frame?: Finish; glass?: { color: string; opacity: number; roughness: number } }> = {
  teak: { leaf: { color: '#8F5630', roughness: 0.55, metalness: 0, grain: true } },
  oak: { leaf: { color: '#D9B683', roughness: 0.6, metalness: 0, grain: true } },
  slats: { leaf: { color: '#6A4128', roughness: 0.6, metalness: 0, grain: true } },
  white: { leaf: { color: '#F1F0EC', roughness: 0.5, metalness: 0 } },
  upvc: { leaf: { color: '#F6F7F7', roughness: 0.28, metalness: 0 }, frame: { color: '#F6F7F7', roughness: 0.28, metalness: 0 } },
  steel: {
    leaf: { color: '#5A636B', roughness: 0.45, metalness: 0.35 },
    frame: { color: '#4B535A', roughness: 0.45, metalness: 0.35 },
    glass: { color: '#C3D3CD', opacity: 0.9, roughness: 0.5 },
  },
  aluminium: {
    leaf: { color: '#C3C7CA', roughness: 0.35, metalness: 0.65 },
    frame: { color: '#C3C7CA', roughness: 0.35, metalness: 0.65 },
    glass: { color: '#A9C0C4', opacity: 0.38, roughness: 0.03 },
  },
  smoked: {
    leaf: { color: '#1F2124', roughness: 0.4, metalness: 0.3 },
    frame: { color: '#1F2124', roughness: 0.4, metalness: 0.3 },
    glass: { color: '#4A535A', opacity: 0.72, roughness: 0.03 },
  },
  reeded: {
    leaf: { color: '#A98954', roughness: 0.32, metalness: 0.75 },
    frame: { color: '#A98954', roughness: 0.32, metalness: 0.75 },
    glass: { color: '#D5DEDA', opacity: 0.72, roughness: 0.18 },
  },
}

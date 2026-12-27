import type { DrawingState } from '../drawing/types'
import type { MaterialGrade, PriceEstimate } from '../pricing/types'

export const LEAD_STATUSES = ['new', 'contacted', 'won', 'lost'] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export interface LeadContact {
  name: string
  phone: string
  email: string
  province: string
  /** When they want to start building (selected from preset ranges). */
  timeline: string
}

/** What stands in the house as asked for; null for a house with nothing in it. */
export interface LeadFurniture {
  count: number
  price: number
  /** Pieces with no price in the shop yet. */
  unpriced: number
}

export interface Lead {
  id: string
  contact: LeadContact
  status: LeadStatus
  createdAt: string
  /**
   * Frozen snapshot of the plan as submitted. Deliberately a copy, not a
   * reference to live editor state: the sales team needs to see exactly
   * what the customer sent, even if the customer keeps editing afterwards.
   */
  plan: DrawingState
  /**
   * Every storey, ground floor first. Optional and additive: `plan` stays the
   * ground floor, so leads saved before houses had floors still read back.
   */
  floors?: DrawingState[]
  grade: MaterialGrade
  /** Estimate as shown to the customer at submit time, including the rate used. */
  estimate: (PriceEstimate & { furniture?: LeadFurniture | null }) | null
}

export interface LeadRepository {
  list(): Promise<Lead[]>
  create(input: Omit<Lead, 'id' | 'createdAt' | 'status'>): Promise<Lead>
  updateStatus(id: string, status: LeadStatus): Promise<void>
}

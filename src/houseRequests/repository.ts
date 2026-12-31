import { supabase } from '../supabase/client'
import { LocalHouseRequests } from './localRepository'
import { SupabaseHouseRequests } from './supabaseRepository'
import type { HouseRequestRepository } from './types'

/**
 * A dev server keeps requests in this browser: its `.env.local` points at the
 * live project, and trying the form must not put test rows in front of the
 * team. `VITE_HOUSE_REQUESTS=live` opts in to the real one.
 */
export const requestsReachTheTeam =
  supabase !== null && (!import.meta.env.DEV || import.meta.env.VITE_HOUSE_REQUESTS === 'live')

export const houseRequests: HouseRequestRepository = requestsReachTheTeam
  ? new SupabaseHouseRequests()
  : new LocalHouseRequests()

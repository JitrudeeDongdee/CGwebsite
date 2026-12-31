import { supabase } from '../supabase/client'
import type { HouseRequest, HouseRequestInput, HouseRequestRepository, RequestStatus } from './types'

const BUCKET = 'house-requests'
/** Long enough to look a request over; the page asks again when reloaded. */
const LINK_SECONDS = 60 * 60

/**
 * Requests in Postgres, photos in a private bucket. RLS decides: anyone may
 * send one, only staff may read, change or delete.
 */
export class SupabaseHouseRequests implements HouseRequestRepository {
  private get db() {
    if (!supabase) throw new Error('supabase is not configured')
    return supabase
  }

  async create(input: HouseRequestInput, photos: Blob[]): Promise<void> {
    const id = crypto.randomUUID()
    const paths = photos.map((_, i) => `${id}/${i + 1}.jpg`)
    // Photos first: a request that arrives without them is no use to anyone.
    await Promise.all(
      photos.map(async (photo, i) => {
        const { error } = await this.db.storage.from(BUCKET).upload(paths[i], photo, { contentType: 'image/jpeg' })
        if (error) throw error
      }),
    )
    // No `.select()`: a visitor may insert but not read, and asking for the row
    // back makes Postgres refuse the insert (see MEMORY.md).
    const { error } = await this.db.from('house_requests').insert({
      id,
      name: input.name,
      phone: input.phone,
      line_id: input.lineId || null,
      storeys: input.storeys || null,
      bedrooms: input.bedrooms || null,
      bathrooms: input.bathrooms || null,
      size: input.size || null,
      budget: input.budget || null,
      note: input.note || null,
      photos: paths,
    })
    if (error) throw error
  }

  async list(): Promise<HouseRequest[]> {
    const { data, error } = await this.db.from('house_requests').select('*').order('created_at', { ascending: false })
    if (error) throw error
    const rows = data ?? []
    const paths = rows.flatMap((row) => row.photos as string[])
    const links = new Map<string, string>()
    if (paths.length > 0) {
      const signed = await this.db.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS)
      if (signed.error) throw signed.error
      for (const { path, signedUrl } of signed.data) if (path && signedUrl) links.set(path, signedUrl)
    }
    return rows.map((row) => ({
      id: row.id as string,
      name: row.name ?? '',
      phone: row.phone ?? '',
      lineId: row.line_id ?? '',
      storeys: row.storeys ?? '',
      bedrooms: row.bedrooms ?? '',
      bathrooms: row.bathrooms ?? '',
      size: row.size ?? '',
      budget: row.budget ?? '',
      note: row.note ?? '',
      status: row.status as RequestStatus,
      houseUrl: row.house_url ?? '',
      createdAt: row.created_at as string,
      photos: (row.photos as string[]).flatMap((path) => links.get(path) ?? []),
    }))
  }

  async update(id: string, change: Partial<Pick<HouseRequest, 'status' | 'houseUrl'>>): Promise<void> {
    const { data, error } = await this.db
      .from('house_requests')
      .update({
        ...(change.status && { status: change.status }),
        ...(change.houseUrl !== undefined && { house_url: change.houseUrl || null }),
      })
      .eq('id', id)
      .select('id')
    if (error) throw error
    // Refused by RLS is an empty answer, not an error.
    if (data.length === 0) throw new Error('บัญชีนี้ไม่มีสิทธิ์แก้คำขอ')
  }

  async remove(id: string): Promise<void> {
    const { data, error } = await this.db.from('house_requests').select('photos').eq('id', id).maybeSingle()
    if (error) throw error
    // The photos first: with the row gone nothing would point at them any more.
    if (data) {
      const photos = await this.db.storage.from(BUCKET).remove(data.photos as string[])
      if (photos.error) throw photos.error
    }
    const gone = await this.db.from('house_requests').delete().eq('id', id).select('id')
    if (gone.error) throw gone.error
    if (gone.data.length === 0) throw new Error('บัญชีนี้ไม่มีสิทธิ์ลบคำขอ')
  }

  async countNew(): Promise<number> {
    const { count, error } = await this.db
      .from('house_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'new')
    if (error) throw error
    return count ?? 0
  }
}

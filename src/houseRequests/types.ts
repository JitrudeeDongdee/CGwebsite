export const REQUEST_STATUSES = ['new', 'building', 'done', 'declined'] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

export const MAX_PHOTOS = 3

/** What a customer fills in. Everything but the name and phone may be blank. */
export interface HouseRequestInput {
  name: string
  phone: string
  lineId: string
  /** '' when they are not sure. */
  storeys: string
  bedrooms: string
  bathrooms: string
  size: string
  budget: string
  note: string
}

export interface HouseRequest extends HouseRequestInput {
  id: string
  createdAt: string
  status: RequestStatus
  /** Where the finished house is, to send back to the customer. */
  houseUrl: string
  /** Links that open the photos for a short while. */
  photos: string[]
}

export interface HouseRequestRepository {
  create(input: HouseRequestInput, photos: Blob[]): Promise<void>
  /** Newest first. */
  list(): Promise<HouseRequest[]>
  update(id: string, change: Partial<Pick<HouseRequest, 'status' | 'houseUrl'>>): Promise<void>
  remove(id: string): Promise<void>
  countNew(): Promise<number>
}

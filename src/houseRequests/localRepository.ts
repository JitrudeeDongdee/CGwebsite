import type { HouseRequest, HouseRequestInput, HouseRequestRepository } from './types'

type Stored = Omit<HouseRequest, 'photos'> & { photos: Blob[] }

const STORE = 'requests'

/** Requests kept in this browser, for trying the form out. IndexedDB, since photos outgrow localStorage. */
export class LocalHouseRequests implements HouseRequestRepository {
  /** Links made for the last list, let go when the next one is read. */
  private links: string[] = []

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('cg-house-requests', 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  private async run<T>(mode: IDBTransactionMode, ask: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open()
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode)
        const request = ask(transaction.objectStore(STORE))
        // On complete, not on success: only then is it really stored.
        transaction.oncomplete = () => resolve(request.result)
        transaction.onerror = () => reject(transaction.error)
        transaction.onabort = () => reject(transaction.error)
      })
    } finally {
      db.close()
    }
  }

  async create(input: HouseRequestInput, photos: Blob[]): Promise<void> {
    const row: Stored = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'new',
      houseUrl: '',
      photos,
    }
    await this.run('readwrite', (store) => store.add(row))
  }

  async list(): Promise<HouseRequest[]> {
    const rows = await this.run<Stored[]>('readonly', (store) => store.getAll())
    this.links.forEach((link) => URL.revokeObjectURL(link))
    const list = rows
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((row) => ({ ...row, photos: row.photos.map((photo) => URL.createObjectURL(photo)) }))
    this.links = list.flatMap((row) => row.photos)
    return list
  }

  async update(id: string, change: Partial<Pick<HouseRequest, 'status' | 'houseUrl'>>): Promise<void> {
    const row = await this.run<Stored | undefined>('readonly', (store) => store.get(id))
    if (!row) throw new Error('ไม่พบคำขอนี้')
    await this.run('readwrite', (store) => store.put({ ...row, ...change }))
  }

  async remove(id: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(id))
  }

  async countNew(): Promise<number> {
    const rows = await this.run<Stored[]>('readonly', (store) => store.getAll())
    return rows.filter((row) => row.status === 'new').length
  }
}

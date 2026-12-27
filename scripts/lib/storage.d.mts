// Types for storage.mjs — see facebook.d.mts.
export const BUCKET: string
export const WEB_WIDTHS: number[]
export function webPath(path: string, width: number): string
export function isCopy(path: string): boolean
export function putWebCopies(path: string, body: Buffer, widths?: number[]): Promise<number>
export function storageConfigured(): boolean
export function uploadCatalogImage(path: string, body: Buffer, contentType: string): Promise<string>
export function deleteCatalogImage(path: string): Promise<void>
export function contentTypeFor(file: string): string

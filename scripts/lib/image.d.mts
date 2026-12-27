// Types for image.mjs — see facebook.d.mts.
export function downscaleJpeg(body: Buffer, maxWidth: number): Buffer
export function webCopy(body: Buffer, width: number): Promise<Buffer>

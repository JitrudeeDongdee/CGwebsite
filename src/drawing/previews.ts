import versions from './previewVersions.json'

/**
 * The picture of a house's 3D model. The address changes with the picture:
 * browsers keep these for hours, and went on showing the house before it was
 * changed. `scripts/make-plan-previews.mjs` writes the versions.
 */
export const previewOf = (id: string) => {
  const version = (versions as Record<string, string>)[id]
  return `${import.meta.env.BASE_URL}plans/previews/${id}.webp${version ? `?v=${version}` : ''}`
}

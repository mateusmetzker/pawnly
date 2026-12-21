export function openingPath(id: string): string {
  return `/app/aberturas/${encodeURIComponent(id)}`
}

export const OPENINGS_PATH = '/app/aberturas'

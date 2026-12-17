export const EDITIONS = ['Steel / Obsidian', 'Silver / Bauhaus', 'Rose Gold / Midnight'] as const
export const BANDS = ['Bracelet', 'Leather', 'Head'] as const
export const VIEWS = ['Studio', 'Dial', 'Escapement', 'Caseback', 'Explode'] as const
export type View = (typeof VIEWS)[number]
export type Band = (typeof BANDS)[number]
export type Edition = 0 | 1 | 2
export interface StudioState {
  view: View
  shot: number
  edition: Edition
  band: Band
  night: boolean
  cut: number
  explode: number
}
export const initialStudio: StudioState = {
  view: 'Studio', shot: 0, edition: 0, band: 'Bracelet', night: false, cut: 0, explode: 0,
}

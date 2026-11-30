/** Works out what a pasted share code is. Pure. */
import type { ResolvedTheme, VibeBundle } from '../types'
import { importThemeFromJSON } from './themeBuilder'
import { parseVibe } from './vibe'

export type SharedCode = { kind: 'vibe'; vibe: VibeBundle } | { kind: 'skin'; theme: ResolvedTheme }

export function readSharedCode(text: string): SharedCode | null {
	const code = text.trim()
	if (!code) return null
	const vibe = parseVibe(code)
	if (vibe) return { kind: 'vibe', vibe }
	const theme = importThemeFromJSON(code)
	return theme ? { kind: 'skin', theme } : null
}

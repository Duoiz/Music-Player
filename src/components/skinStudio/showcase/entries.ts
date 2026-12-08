/** Which skins the showcase pages through, and in what order. */
import { READY_SKINS } from '../../../canvas/library'
import type { CanvasSkin } from '../../../canvas/types'
import { readyRef, type SavedSkin, type SkinRef } from '../../../stores/canvasSkinStore'

export interface Entry {
	key: string
	/** what wearing it stores */
	ref: SkinRef
	/** what the Studio is asked to remix: a ready skin's id or a saved skin's id */
	remix: string
	name: string
	vibe: string
	skin: CanvasSkin
	/** the one just built, which leads and is celebrated */
	made: boolean
}

/** `finished` is a saved skin's id, or `ready:<id>` when a ready skin stands in for it */
export function showcaseEntries(saved: SavedSkin[], finished?: string): Entry[] {
	const ready: Entry[] = READY_SKINS.map((r) => ({
		key: readyRef(r.id),
		ref: readyRef(r.id),
		remix: r.id,
		name: r.name,
		vibe: r.vibe,
		skin: r.skin,
		made: false,
	}))
	if (!finished) return ready

	const standIn = ready.find((e) => e.ref === finished)
	if (standIn) return [{ ...standIn, made: true }, ...ready.filter((e) => e !== standIn)]

	const mine = saved.find((s) => s.id === finished)
	if (!mine) return ready
	const lead: Entry = {
		key: mine.id,
		ref: mine.id,
		remix: mine.id,
		name: mine.skin.name,
		vibe: 'Built by you',
		skin: mine.skin,
		made: true,
	}
	return [lead, ...ready]
}

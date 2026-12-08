/** Every change the Studio makes to the draft. */
import { Alert } from 'react-native'
import {
	addLayers,
	duplicateLayers,
	removeLayers,
	reorderLayers,
	updateBackground,
	updateLayers,
} from '../../canvas/edit'
import { LAYER_DEFAULTS, type CanvasLayer, type CanvasSkin } from '../../canvas/types'
import { useCanvasSkinStore } from '../../stores/canvasSkinStore'
import { useGuideStore, type OfferedTile } from '../../stores/guideStore'
import { usePlayerStore } from '../../stores/playerStore'
import { buzz } from './feel'
import { describe, freshGroups, groupPick, type Picked } from './selection'
import { useStudioUi } from './ui'

type Patch = Partial<CanvasLayer>

export const draftNow = () => useCanvasSkinStore.getState().draft

/** which face of the play / pause sign the canvas is showing; the made-up song always plays */
export const shownPlaying = () => {
	const { currentTrack, isPlaying } = usePlayerStore.getState()
	return currentTrack ? isPlaying : true
}

/** changes sharing a key in quick succession undo together */
export const change = (edit: (skin: CanvasSkin) => CanvasSkin, key?: string) =>
	useCanvasSkinStore.getState().apply(edit, key)

export const pickedNow = (): Picked | null => {
	const skin = draftNow()
	return skin ? describe(skin, useStudioUi.getState().selection) : null
}

export const patch = (ids: readonly string[], values: Patch, key?: string) =>
	change((skin) => updateLayers(skin, ids, values), key)

/** a change worked out separately for each layer */
export const patchEach = (ids: readonly string[], values: (layer: Patch) => Patch, key?: string) =>
	change(
		(skin) => ({
			...skin,
			layers: skin.layers.map((l) => (l.id && ids.includes(l.id) ? { ...l, ...values(l), id: l.id } : l)),
		}),
		key
	)

export const patchBackground = (values: Patch, key?: string) =>
	change((skin) => updateBackground(skin, values), key)

/** picks what was just added, as one group when it is one */
function pickAdded(skin: CanvasSkin, ids: string[]) {
	const picked = groupPick(skin, ids[0])
	useStudioUi.getState().select(picked)
}

/** loads a copy into the Studio, asking first if unsaved work would be lost */
export function openSkin(skin: CanvasSkin, draftId: string | null, then?: () => void) {
	const { draft, dirty } = useCanvasSkinStore.getState()
	const load = () => {
		useCanvasSkinStore.getState().open(skin, draftId)
		useStudioUi.getState().select(null)
		then?.()
	}
	if (!draft || !dirty || useGuideStore.getState().running) load()
	else
		Alert.alert('Drop unsaved changes?', `“${draft.name}” has changes you haven't saved.`, [
			{ text: 'Keep editing', style: 'cancel' },
			{ text: 'Drop them', style: 'destructive', onPress: load },
		])
}

/** adds parts on top and picks them; false when the skin has no room */
export function addParts(layers: Patch[]): boolean {
	const skin = draftNow()
	if (!skin || !layers.length) return false
	const added = addLayers(skin, freshGroups(skin, layers))
	if (!added.ids.length) {
		useStudioUi.getState().say('This skin is full. Delete a part first.')
		buzz.no()
		return false
	}
	change(() => added.skin)
	pickAdded(added.skin, added.ids)
	return true
}

/** what a walkthrough tile does: add its parts, then restyle the ones it names */
export function applyOffer(tile: OfferedTile) {
	const skin = draftNow()
	if (!skin) return
	let next = skin
	let ids: string[] = []
	if (tile.add?.length) {
		const added = addLayers(next, tile.add)
		next = added.skin
		ids = added.ids
	}
	if (tile.patch) {
		const { to, change: values } = tile.patch
		next = {
			...next,
			layers: next.layers.map((l) =>
				to.includes(l.name ?? LAYER_DEFAULTS.name) ? { ...l, ...values, id: l.id } : l
			),
		}
	}
	if (next === skin) return
	change(() => next)
	if (ids.length) pickAdded(next, ids)
}

export function removePicked() {
	const picked = pickedNow()
	if (!picked) return
	change((skin) => removeLayers(skin, picked.ids))
	useStudioUi.getState().select(null)
	useStudioUi.getState().say(`Deleted ${picked.label}. Undo brings it back.`)
}

export function copyPicked() {
	const skin = draftNow()
	const picked = pickedNow()
	if (!skin || !picked) return
	const copied = duplicateLayers(skin, picked.ids)
	if (!copied.ids.length) {
		useStudioUi.getState().say('This skin is full. Delete a part first.')
		return
	}
	const rest = copied.skin.layers.filter((l) => !copied.ids.includes(l.id as string))
	const copies = copied.skin.layers.filter((l) => copied.ids.includes(l.id as string))
	const next = { ...copied.skin, layers: [...rest, ...freshGroups({ ...skin, layers: rest }, copies)] }
	change(() => next)
	pickAdded(next, copied.ids)
}

export function stepPicked(direction: 1 | -1) {
	const picked = pickedNow()
	if (picked) change((skin) => reorderLayers(skin, picked.ids, direction))
}

/** hides or locks the whole pick; if any of it already is, shows or unlocks it all */
export function toggleFlag(flag: 'hide' | 'lock') {
	const picked = pickedNow()
	if (picked) patch(picked.ids, { [flag]: !picked.layers.some((l) => l[flag]) })
}

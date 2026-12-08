/** Working out what is picked, and where it sits on the design surface. Pure. */
import { groupOf } from '../../canvas/edit'
import { layerBoxes, type Box } from '../../canvas/hit'
import { resolveLayer, type CanvasLayer, type CanvasSkin } from '../../canvas/types'
import type { Selection } from './ui'

export interface Picked {
	/** every picked layer, bottom to top */
	ids: string[]
	layers: CanvasLayer[]
	/** the layer that was touched */
	anchor: CanvasLayer
	/** the piece that stands for the pick: the biggest solid one */
	main: CanvasLayer
	/** ids of the main piece and others just like it, which painting changes */
	body: string[]
	group: string
	name: string
	/** what to call the pick on screen */
	label: string
	whole: boolean
}

/** centre and full size, with no turn */
export interface Area {
	x: number
	y: number
	w: number
	h: number
}

/** the upright area that holds all the boxes */
export function unionOf(boxes: Box[]): Area | null {
	if (!boxes.length) return null
	let left = Infinity
	let top = Infinity
	let right = -Infinity
	let bottom = -Infinity
	for (const b of boxes) {
		const a = (b.r * Math.PI) / 180
		const hw = (Math.abs(b.w * Math.cos(a)) + Math.abs(b.h * Math.sin(a))) / 2
		const hh = (Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a))) / 2
		left = Math.min(left, b.x - hw)
		right = Math.max(right, b.x + hw)
		top = Math.min(top, b.y - hh)
		bottom = Math.max(bottom, b.y + hh)
	}
	return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
}

export const areaOf = (layers: Partial<CanvasLayer>[]): Area | null => unionOf(layers.flatMap(layerBoxes))

/**
 * How big a piece counts as. A drawing's sheet says nothing, so its strokes are
 * measured; other parts go by width and height, which restyling leaves alone.
 */
const size = (layer: CanvasLayer) => {
	if (layer.type !== 'draw') return layer.w * layer.h
	const box = layerBoxes(layer)[0]
	return box ? box.w * box.h : 0
}

/** the pieces fit to stand for a group: solid ones first, then drawings, then words */
function candidates(layers: CanvasLayer[]): CanvasLayer[] {
	const shown = layers.filter((l) => !l.hide)
	for (const wanted of [['shape', 'meter'], ['draw']]) {
		const found = shown.filter((l) => wanted.includes(l.type))
		if (found.length) return found
	}
	return layers
}

export function describe(skin: CanvasSkin, selection: Selection | null): Picked | null {
	if (!selection) return null
	const touched = skin.layers.find((l) => l.id === selection.anchor)
	if (!touched) return null
	const ids = selection.whole ? groupOf(skin, selection.anchor) : [selection.anchor]
	const layers = skin.layers.filter((l) => !!l.id && ids.includes(l.id)).map(resolveLayer)
	const anchor = resolveLayer(touched)
	const main = candidates(layers).reduce((best, l) => (size(l) > size(best) ? l : best))
	const body = layers
		.filter((l) => l.id === main.id || (l.type === main.type && l.shape === main.shape && size(l) >= size(main) * 0.75))
		.map((l) => l.id)
	const whole = ids.length > 1
	return {
		ids,
		layers,
		anchor,
		main,
		body,
		group: anchor.group,
		name: anchor.name,
		label: whole ? anchor.group : anchor.name,
		whole,
	}
}

/** the group that `id` belongs to, or just that layer when it is on its own */
export const groupPick = (skin: CanvasSkin, id: string): Selection => ({
	anchor: id,
	whole: groupOf(skin, id).length > 1,
})

/** a first tap picks the group, the next one the single layer, then back again */
export function pickAt(skin: CanvasSkin, id: string, current: Selection | null): Selection {
	const now = describe(skin, current)
	if (!now || !now.ids.includes(id)) {
		// already looking at single pieces: a neighbour is picked on its own
		const single = now && !now.whole && !!now.group && groupOf(skin, now.anchor.id).includes(id)
		return single ? { anchor: id, whole: false } : groupPick(skin, id)
	}
	return now.whole ? { anchor: id, whole: false } : groupPick(skin, id)
}

/** renames incoming groups whose names are taken, so two buttons don't move as one */
export function freshGroups(skin: CanvasSkin, layers: Partial<CanvasLayer>[]): Partial<CanvasLayer>[] {
	const taken = new Set(skin.layers.map((l) => l.group).filter(Boolean))
	const renamed = new Map<string, string>()
	return layers.map((layer) => {
		const group = layer.group
		if (!group) return layer
		let next = renamed.get(group)
		if (!next) {
			next = group
			for (let n = 2; taken.has(next); n++) next = `${group.slice(0, 44)} ${n}`
			renamed.set(group, next)
		}
		return { ...layer, group: next }
	})
}

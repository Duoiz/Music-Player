/** Changes to a skin as pure functions: each returns a new skin and leaves the old one alone. */
import { newLayerId } from './sanitize'
import { LIMITS, resolveLayer, type CanvasLayer, type CanvasSkin } from './types'

type Patch = Partial<CanvasLayer>

const matching = (ids: readonly string[]) => (l: Patch) => !!l.id && ids.includes(l.id)

export const layerById = (skin: CanvasSkin, id: string): CanvasLayer | null => {
	const found = skin.layers.find((l) => l.id === id)
	return found ? resolveLayer(found) : null
}

/** the layer and everything grouped with it */
export function groupOf(skin: CanvasSkin, id: string): string[] {
	const layer = skin.layers.find((l) => l.id === id)
	if (!layer) return []
	if (!layer.group) return [id]
	return skin.layers.filter((l) => l.group === layer.group).map((l) => l.id as string)
}

/** adds on top, with fresh ids so the same group can be added twice */
export function addLayers(skin: CanvasSkin, layers: Patch[]): { skin: CanvasSkin; ids: string[] } {
	const added = layers
		.slice(0, Math.max(0, LIMITS.layers - skin.layers.length))
		.map((l) => ({ ...l, id: newLayerId() }))
	return { skin: { ...skin, layers: [...skin.layers, ...added] }, ids: added.map((l) => l.id) }
}

export const updateLayers = (skin: CanvasSkin, ids: readonly string[], patch: Patch): CanvasSkin => ({
	...skin,
	layers: skin.layers.map((l) => (matching(ids)(l) ? { ...l, ...patch, id: l.id } : l)),
})

export const updateBackground = (skin: CanvasSkin, patch: Patch): CanvasSkin => ({
	...skin,
	bg: { ...skin.bg, ...patch },
})

export const removeLayers = (skin: CanvasSkin, ids: readonly string[]): CanvasSkin => ({
	...skin,
	layers: skin.layers.filter((l) => !matching(ids)(l)),
})

export function duplicateLayers(skin: CanvasSkin, ids: readonly string[]): { skin: CanvasSkin; ids: string[] } {
	const copies = skin.layers.filter(matching(ids)).map((l) => ({
		...l,
		x: (l.x ?? 180) + 12,
		y: (l.y ?? 380) + 12,
		group: l.group ? `${l.group} copy`.slice(0, 48) : '',
	}))
	return addLayers(skin, copies)
}

/** moves, resizes and turns layers together around (cx, cy); the result of a finished drag */
export function transformLayers(
	skin: CanvasSkin,
	ids: readonly string[],
	t: { dx: number; dy: number; scale: number; rotate: number; cx: number; cy: number }
): CanvasSkin {
	const a = (t.rotate * Math.PI) / 180
	const cos = Math.cos(a) * t.scale
	const sin = Math.sin(a) * t.scale
	return {
		...skin,
		layers: skin.layers.map((partial) => {
			if (!matching(ids)(partial)) return partial
			const l = resolveLayer(partial)
			const px = l.x - t.cx
			const py = l.y - t.cy
			return {
				...partial,
				x: t.cx + px * cos - py * sin + t.dx,
				y: t.cy + px * sin + py * cos + t.dy,
				r: ((l.r + t.rotate + 540) % 360) - 180,
				...(t.scale !== 1
					? {
							w: Math.max(2, Math.min(900, l.w * t.scale)),
							h: Math.max(2, Math.min(900, l.h * t.scale)),
							size: Math.max(6, Math.min(140, l.size * t.scale)),
							brush: Math.max(1, Math.min(60, l.brush * t.scale)),
							spread: Math.min(400, l.spread * t.scale),
							stepX: l.stepX * t.scale,
							stepY: l.stepY * t.scale,
							corner: Math.min(450, l.corner * t.scale),
						}
					: {}),
			}
		}),
	}
}

/** one step towards the front (+1) or the back (-1), keeping the picked layers together */
export function reorderLayers(skin: CanvasSkin, ids: readonly string[], direction: 1 | -1): CanvasSkin {
	const picked = skin.layers.filter(matching(ids))
	if (!picked.length) return skin
	const rest = skin.layers.filter((l) => !matching(ids)(l))
	const lowest = skin.layers.findIndex(matching(ids))
	const below = skin.layers.slice(0, lowest).filter((l) => !matching(ids)(l)).length
	const at = Math.max(0, Math.min(rest.length, below + direction))
	return { ...skin, layers: [...rest.slice(0, at), ...picked, ...rest.slice(at)] }
}

/** a skin can only be worn if there is a way to start the music */
export const hasPlayControl = (skin: CanvasSkin) => skin.layers.some((l) => l.action === 'play' && !l.hide)

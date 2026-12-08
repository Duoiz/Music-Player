/** The size and turn tiles: one part by its own measures, a group as a whole. */
import { transformLayers } from '../../../canvas/edit'
import type { CanvasLayer } from '../../../canvas/types'
import { change, patch, pickedNow } from '../actions'
import { emit } from '../guide'
import { areaOf, type Picked } from '../selection'
import { degrees, dialTile, panelView, toggleTile, type Entry, type PanelContext, type PanelView } from './common'

/** where a size drag began, so the walkthrough hears the whole change once */
let began: { size: number } | null = null
/** a group turns and grows around the middle it had when the drag began */
let pivot: { x: number; y: number } | null = null

const report = (size: number) => {
	const picked = pickedNow()
	if (picked && began && Math.abs(size / began.size - 1) > 0.01)
		emit({ type: 'resized', group: picked.group, name: picked.name, scale: size / began.size })
	began = null
}

const widthNow = () => areaOf(pickedNow()?.layers ?? [])?.w ?? 0

function transform(scale: number, rotate: number, key: string) {
	const picked = pickedNow()
	const at = pivot ?? areaOf(picked?.layers ?? [])
	if (!picked || !at) return
	change((skin) => transformLayers(skin, picked.ids, { dx: 0, dy: 0, scale, rotate, cx: at.x, cy: at.y }), key)
}

/** grows or shrinks the whole pick to a width in design units */
function scaleDial(ctx: PanelContext, picked: Picked): Entry {
	const width = Math.round(areaOf(picked.layers)?.w ?? 100)
	return dialTile(
		ctx,
		{
			prop: 'scale',
			label: 'Size',
			min: Math.min(12, width),
			max: Math.max(420, width),
			step: 2,
			at: width,
			begin: () => {
				began = { size: widthNow() }
				pivot = areaOf(pickedNow()?.layers ?? [])
			},
			change: (v) => {
				const now = widthNow()
				if (now > 0 && Math.abs(v - now) > 0.5) transform(v / now, 0, 'dial:scale')
			},
			done: () => {
				report(widthNow())
				pivot = null
			},
		},
		{ icon: 'resize' }
	)
}

/** one measure of a single part */
function measure(
	ctx: PanelContext,
	layer: CanvasLayer,
	prop: 'w' | 'h' | 'size',
	label: string,
	min: number,
	max: number
): Entry {
	const now = () => pickedNow()?.anchor[prop] ?? layer[prop]
	return dialTile(
		ctx,
		{
			prop,
			label,
			min,
			max,
			step: prop === 'size' ? 1 : 2,
			at: Math.round(layer[prop]),
			begin: () => {
				began = { size: now() }
			},
			change: (v) => patch([layer.id], { [prop]: v }, `dial:${prop}`),
			done: () => report(now()),
		},
		{ icon: prop === 'h' ? 'swap-vertical' : 'swap-horizontal' }
	)
}

export function sizeView(ctx: PanelContext, picked: Picked): PanelView {
	const { main, whole, ids } = picked
	const turn = dialTile(
		ctx,
		{
			prop: 'r',
			label: 'Turn',
			min: -180,
			max: 180,
			step: 1,
			at: Math.round(main.r),
			format: degrees,
			begin: () => {
				pivot = areaOf(pickedNow()?.layers ?? [])
			},
			change: (v) => {
				const now = pickedNow()
				if (!now) return
				if (now.whole) transform(1, v - now.main.r, 'dial:r')
				else patch(now.ids, { r: v }, 'dial:r')
			},
			done: () => {
				pivot = null
			},
		},
		{ icon: 'refresh' }
	)
	const centre: Entry = {
		value: 'centre',
		label: 'Centre it',
		icon: 'git-commit',
		press: () => {
			const now = pickedNow()
			const area = areaOf(now?.layers ?? [])
			if (now && area)
				change((skin) =>
					transformLayers(skin, now.ids, { dx: 180 - area.x, dy: 0, scale: 1, rotate: 0, cx: area.x, cy: area.y })
				)
		},
	}
	const flip = toggleTile('flip', 'Mirror', main.flip, (v) => patch(ids, { flip: v }), { icon: 'swap-horizontal' })

	let entries: Entry[]
	if (whole) entries = [{ ...scaleDial(ctx, picked), span: [2, 2] }, { ...turn, span: [2, 1] }, { ...centre, span: [2, 1] }]
	else if (main.type === 'text')
		entries = [
			measure(ctx, main, 'size', 'Letter size', 6, 120),
			measure(ctx, main, 'w', 'Room for words', 20, 360),
			turn,
			centre,
		]
	else
		entries = [
			{ ...scaleDial(ctx, picked), span: [2, 1] },
			{ ...turn, span: [2, 1] },
			{ ...measure(ctx, main, 'w', 'Width', 4, 420), span: [1, 1] },
			{ ...measure(ctx, main, 'h', 'Height', 4, 780), span: [1, 1] },
			{ ...flip, span: [1, 1] },
			{ ...centre, span: [1, 1] },
		]
	return panelView(ctx, 'Size and turn', picked.label, entries)
}

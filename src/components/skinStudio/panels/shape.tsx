/** The outline of the picked part: its shape, edge warp, repeats, size, and what its type adds. */
import React from 'react'
import {
	METERS,
	REPEATS,
	SHAPES,
	SYMMETRIES,
	TIPS,
	WARPS,
	type CanvasLayer,
	type MeterName,
	type ShapeName,
	type WarpName,
} from '../../../canvas/types'
import { patch } from '../actions'
import { MeterArt, ShapeArt } from '../art/ShapeArt'
import type { Picked } from '../selection'
import {
	dialTile,
	drill,
	nameOf,
	needPart,
	panelView,
	percent,
	toggleTile,
	type Entry,
	type IconName,
	type PanelContext,
	type PanelView,
} from './common'
import { sizeView } from './size'
import { wordsRoot, wordsView } from './words'

const SHAPE_FAMILIES: { id: string; label: string; items: ShapeName[] }[] = [
	{ id: 'basic', label: 'Basics', items: ['round', 'rect', 'ellipse', 'ring', 'frame', 'triangle', 'poly'] },
	{ id: 'fun', label: 'Fun', items: ['star', 'blob', 'gear', 'cross', 'heart', 'bolt'] },
	{ id: 'more', label: 'Curios', items: ['shield', 'arch', 'drop', 'crescent'] },
	{ id: 'signs', label: 'Signs', items: ['ic_pp', 'ic_play', 'ic_next', 'ic_prev', 'ic_shuffle', 'ic_repeat'] },
]

const METER_FAMILIES: { id: string; label: string; items: MeterName[] }[] = [
	{ id: 'sound', label: 'Sound', items: ['bars', 'mirror', 'line', 'dots', 'pixels', 'neural'] },
	{ id: 'gauge', label: 'Gauges', items: ['vu', 'radar', 'reel', 'ring', 'bar', 'sparks'] },
	{ id: 'odd', label: 'Curious', items: ['spiral', 'orbit'] },
]

const set = (picked: Picked, values: Partial<CanvasLayer>, key?: string) => patch(picked.body, values, key)

/** a slider for one of the part's own numbers */
function number(
	ctx: PanelContext,
	picked: Picked,
	prop: 'sides' | 'inner' | 'corner' | 'warpAmt' | 'warpN' | 'copies' | 'spread' | 'stepX' | 'stepY' | 'count' | 'brush',
	label: string,
	[min, max, step]: [number, number, number],
	icon: IconName = 'options'
): Entry {
	return dialTile(
		ctx,
		{
			prop,
			label,
			min,
			max,
			step,
			at: picked.main[prop],
			format: step < 1 ? percent : undefined,
			change: (v) => set(picked, { [prop]: v }, `dial:${prop}`),
		},
		{ icon }
	)
}

/** the sliders a particular shape understands */
function shapeExtras(ctx: PanelContext, picked: Picked): Entry[] {
	const { shape } = picked.main
	const extras: Entry[] = []
	if (['round', 'frame', 'arch', 'cross'].includes(shape))
		extras.push(number(ctx, picked, 'corner', 'Corners', [0, 180, 2], 'square-outline'))
	if (['poly', 'star', 'gear'].includes(shape))
		extras.push(number(ctx, picked, 'sides', 'Points', [3, 40, 1], 'star-outline'))
	if (['ring', 'frame', 'star', 'blob', 'cross', 'crescent', 'gear'].includes(shape))
		extras.push(
			number(ctx, picked, 'inner', shape === 'blob' ? 'Wobble' : 'Inner size', [0, 1, 0.02], 'contract')
		)
	if (shape === 'blob')
		extras.push({
			value: 'reseed',
			label: 'Another blob',
			icon: 'dice',
			press: () => set(picked, { seed: Math.floor(Math.random() * 9999) }),
		})
	return extras.slice(0, 2)
}

const shapeDrill = (picked: Picked, label: string): Entry =>
	drill('shapes', label, 'shapes', {
		note: nameOf(SHAPES, picked.main.shape),
		art: (w, h) => <ShapeArt shape={picked.main.shape} width={w} height={h} />,
		span: [2, 2],
	})

const repeatDrill = (picked: Picked): Entry =>
	drill('repeat', 'Repeat', 'repeat', { icon: 'copy', note: nameOf(REPEATS, picked.main.repeat) })

const sizeDrill: Entry = drill('size', 'Size and turn', 'size', { icon: 'resize' })

function shapeRoot(ctx: PanelContext, picked: Picked): PanelView {
	const extras = shapeExtras(ctx, picked)
	const bottom = [repeatDrill(picked), ...extras]
	// the last row shares four columns between repeat and the shape's own sliders
	const widths = bottom.length === 1 ? [4] : bottom.length === 2 ? [2, 2] : [2, 1, 1]
	return panelView(ctx, 'Shape', picked.label, [
		shapeDrill(picked, 'Shapes'),
		{ ...sizeDrill, span: [2, 1] },
		drill('warp', 'Warp', 'warp', { icon: 'color-wand', note: nameOf(WARPS, picked.main.warp), span: [2, 1] }),
		...bottom.map((e, i): Entry => ({ ...e, span: [widths[i], 1] })),
	])
}

function meterRoot(ctx: PanelContext, picked: Picked): PanelView {
	return panelView(ctx, 'Live part', picked.label, [
		drill('meters', 'Kind', 'meters', {
			note: nameOf(METERS, picked.main.meter),
			art: (w, h) => <MeterArt meter={picked.main.meter} width={w} height={h} />,
			span: [2, 2],
		}),
		{ ...number(ctx, picked, 'count', 'Detail', [3, 80, 1], 'grid'), span: [2, 1] },
		{ ...sizeDrill, span: [2, 1] },
		drill('shapes', 'Outline', 'shapes', { icon: 'shapes', note: nameOf(SHAPES, picked.main.shape), span: [2, 1] }),
		{ ...repeatDrill(picked), span: [2, 1] },
	])
}

function drawRoot(ctx: PanelContext, picked: Picked): PanelView {
	return panelView(ctx, 'Drawing', picked.label, [
		{ ...number(ctx, picked, 'brush', 'Line width', [1, 60, 1], 'brush'), span: [2, 1] },
		drill('tip', 'Brush tip', 'tip', { icon: 'pencil', note: nameOf(TIPS, picked.main.tip), span: [2, 1] }),
		drill('sym', 'Symmetry', 'sym', { icon: 'git-compare', note: nameOf(SYMMETRIES, picked.main.sym), span: [2, 1] }),
		{ ...repeatDrill(picked), span: [2, 1] },
		{ ...sizeDrill, span: [4, 1] },
	])
}

const warpEntry = (picked: Picked, warp: WarpName): Entry => ({
	value: `warp:${warp || 'none'}`,
	label: nameOf(WARPS, warp),
	art: (w, h) => <ShapeArt shape="ellipse" warp={warp} width={w} height={h} />,
	on: picked.main.warp === warp,
	press: () => set(picked, { warp }),
})

/** the choices behind each drill tile */
function deeper(ctx: PanelContext, picked: Picked): PanelView | null {
	const { view } = ctx
	const { main, label } = picked

	if (view === 'size') return sizeView(ctx, picked)

	const shapes = SHAPE_FAMILIES.find((f) => view === `shapes:${f.id}`)
	if (shapes)
		return panelView(
			ctx,
			shapes.label,
			label,
			shapes.items.map((shape) => ({
				value: `shape:${shape}`,
				label: nameOf(SHAPES, shape),
				art: (w, h) => <ShapeArt shape={shape} width={w} height={h} />,
				on: main.shape === shape,
				press: () => set(picked, { shape }),
			}))
		)
	if (view === 'shapes')
		return panelView(
			ctx,
			'Shapes',
			label,
			SHAPE_FAMILIES.map((f) =>
				drill(`shapes:${f.id}`, f.label, `shapes:${f.id}`, {
					art: (w, h) => (
						<ShapeArt shape={f.items.includes(main.shape) ? main.shape : f.items[0]} width={w} height={h} />
					),
					on: f.items.includes(main.shape),
				})
			)
		)

	if (view === 'warp')
		return panelView(ctx, 'Warp', label, [
			...(['', 'spikes', 'hooks', 'wave', 'scallop', 'jagged'] as const).map((w) => warpEntry(picked, w)),
			drill('warp-more', 'More', 'warp-more', { icon: 'ellipsis-horizontal' }),
			drill('warp-fine', 'Adjust', 'warp-fine', {
				icon: 'options',
				off: !main.warp,
				why: 'Pick a warp first',
				note: 'Strength, how many',
			}),
		])
	if (view === 'warp-more')
		return panelView(
			ctx,
			'Warp',
			label,
			(['notch', 'melt'] as const).map((w) => warpEntry(picked, w))
		)
	if (view === 'warp-fine')
		return panelView(ctx, 'Adjust warp', label, [
			number(ctx, picked, 'warpAmt', 'Strength', [0, 1, 0.02]),
			number(ctx, picked, 'warpN', 'How many', [1, 60, 1]),
		])

	if (view === 'repeat') {
		const adjustable = ['radial', 'circle', 'line'].includes(main.repeat)
		return panelView(ctx, 'Repeat', label, [
			...REPEATS.map(([repeat, name]) => ({
				value: `repeat:${repeat || 'one'}`,
				label: name,
				icon: 'copy' as const,
				on: main.repeat === repeat,
				press: () => set(picked, { repeat }),
			})),
			drill('repeat-fine', 'Adjust', 'repeat-fine', {
				icon: 'options',
				off: !adjustable,
				why: 'Only rows and rings of copies can be adjusted',
				note: 'How many, how far',
			}),
		])
	}
	if (view === 'repeat-fine') {
		const ring = main.repeat === 'radial' || main.repeat === 'circle'
		return panelView(ctx, 'Adjust copies', label, [
			number(ctx, picked, 'copies', 'Copies', [2, 72, 1], 'copy'),
			...(main.repeat === 'circle' ? [number(ctx, picked, 'spread', 'Circle size', [0, 260, 2], 'resize')] : []),
			...(main.repeat === 'line'
				? [
						number(ctx, picked, 'stepX', 'Step across', [-200, 200, 2], 'swap-horizontal'),
						number(ctx, picked, 'stepY', 'Step down', [-200, 200, 2], 'swap-vertical'),
					]
				: []),
			...(ring
				? [toggleTile('turnCopies', 'Turn each copy', main.turnCopies, (turnCopies) => set(picked, { turnCopies }))]
				: []),
		])
	}

	const meters = METER_FAMILIES.find((f) => view === `meters:${f.id}`)
	if (meters)
		return panelView(
			ctx,
			meters.label,
			label,
			meters.items.map((meter) => ({
				value: `meter:${meter}`,
				label: nameOf(METERS, meter),
				art: (w, h) => <MeterArt meter={meter} width={w} height={h} />,
				on: main.meter === meter,
				press: () => set(picked, { meter }),
			}))
		)
	if (view === 'meters')
		return panelView(
			ctx,
			'Live part',
			label,
			METER_FAMILIES.map((f) =>
				drill(`meters:${f.id}`, f.label, `meters:${f.id}`, {
					art: (w, h) => <MeterArt meter={f.items[0]} width={w} height={h} />,
					on: f.items.includes(main.meter),
				})
			)
		)

	if (view === 'tip')
		return panelView(
			ctx,
			'Brush tip',
			label,
			TIPS.map(([tip, name]) => ({
				value: `tip:${tip}`,
				label: name,
				icon: 'pencil' as const,
				on: main.tip === tip,
				press: () => set(picked, { tip }),
			}))
		)
	if (view === 'sym')
		return panelView(
			ctx,
			'Symmetry',
			label,
			SYMMETRIES.map(([sym, name]) => ({
				value: `sym:${sym || 'free'}`,
				label: name,
				icon: 'git-compare' as const,
				on: main.sym === sym,
				press: () => set(picked, { sym }),
			}))
		)
	return null
}

export function shapeView(ctx: PanelContext): PanelView {
	const { picked } = ctx
	if (!picked) return needPart(ctx, 'Shape', 'Then change its outline here')
	const words = picked.main.type === 'text'
	const found = deeper(ctx, picked) ?? (words ? wordsView(ctx, picked) : null)
	if (found) return found
	if (words) return wordsRoot(ctx, picked)
	if (picked.main.type === 'meter') return meterRoot(ctx, picked)
	if (picked.main.type === 'draw') return drawRoot(ctx, picked)
	return shapeRoot(ctx, picked)
}

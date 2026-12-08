/** New parts: ready groups by shelf, a basic shape, words or a live part. */
import React from 'react'
import { buildGroup, GROUPS, SHELVES, type Shelf } from '../../../canvas/groups'
import {
	BINDS,
	METERS,
	SHAPES,
	type BindName,
	type CanvasLayer,
	type CanvasSkin,
	type MeterName,
	type ShapeName,
} from '../../../canvas/types'
import { STUDIO } from '../../studio/controls'
import { addParts } from '../actions'
import { MeterArt, ShapeArt } from '../art/ShapeArt'
import { partsArt } from '../art/thumbs'
import { buzz } from '../feel'
import { useStudioUi } from '../ui'
import {
	closeWhenDone,
	drill,
	nameOf,
	paged,
	panelView,
	type Entry,
	type IconName,
	type PanelContext,
	type PanelView,
} from './common'

type Layers = Partial<CanvasLayer>[]

/** groups are built to suit a skin, so previews are kept per skin */
const built = new WeakMap<CanvasSkin, Map<string, Layers>>()

function groupLayers(id: string, skin: CanvasSkin): Layers {
	const cache = built.get(skin) ?? new Map<string, Layers>()
	built.set(skin, cache)
	const known = cache.get(id)
	if (known) return known
	const layers = buildGroup(id, skin)
	cache.set(id, layers)
	return layers
}

function add(layers: Layers, name: string) {
	if (!addParts(layers)) return
	buzz.done()
	closeWhenDone()
	useStudioUi.getState().say(`${name} added. Drag it where you like.`)
}

const colours = (skin: CanvasSkin) => ({
	accent: skin.kit?.accent ?? STUDIO.accent,
	ink: skin.kit?.ink ?? '#FFFFFF',
})

const SPOT = { x: 180, y: 380 }

const BASIC_SHAPES: ShapeName[] = ['round', 'rect', 'ellipse', 'ring', 'star', 'blob', 'poly', 'heart']

function addShape(skin: CanvasSkin, shape: ShapeName) {
	const name = nameOf(SHAPES, shape)
	add(
		[
			{
				...SPOT,
				type: 'shape',
				name,
				shape,
				w: 110,
				h: 110,
				corner: 26,
				inner: shape === 'ring' ? 0.66 : 0.5,
				mat: 'gradient',
				c1: colours(skin).accent,
				c2: '#12305a',
				bevel: 0.4,
				shadow: 0.35,
			},
		],
		name
	)
}

function addWords(skin: CanvasSkin, bind: BindName) {
	const name = bind ? nameOf(BINDS, bind) : 'Words'
	add(
		[
			{
				...SPOT,
				type: 'text',
				name,
				bind,
				text: bind ? '' : 'Your words',
				w: 300,
				h: 44,
				size: 26,
				mat: 'color',
				c1: colours(skin).ink,
			},
		],
		name
	)
}

const ROUND_METERS: MeterName[] = ['radar', 'vu', 'reel', 'ring', 'spiral', 'orbit']

function addMeter(skin: CanvasSkin, meter: MeterName) {
	const name = nameOf(METERS, meter)
	const round = ROUND_METERS.includes(meter)
	add(
		[
			{
				...SPOT,
				type: 'meter',
				name,
				meter,
				shape: 'rect',
				mat: 'none',
				w: round ? 130 : 230,
				h: meter === 'bar' ? 18 : meter === 'vu' ? 96 : round ? 130 : 84,
				count: 24,
				m1: colours(skin).accent,
				m2: '#ff4fa3',
			},
		],
		name
	)
}

const WORD_ICONS: [BindName, string, IconName][] = [
	['title', 'Song title', 'musical-note'],
	['artist', 'Artist', 'person'],
	['', 'Your words', 'text'],
	['time', 'Time played', 'time'],
	['left', 'Time left', 'hourglass'],
	['next', 'Next song', 'play-forward'],
]

const meterEntry = (skin: CanvasSkin, meter: MeterName): Entry => ({
	value: `live:${meter}`,
	label: nameOf(METERS, meter),
	art: (w, h) => <MeterArt meter={meter} width={w} height={h} />,
	press: () => addMeter(skin, meter),
})

const SHELF_ICONS: Record<Shelf, IconName> = {
	Covers: 'image',
	'Play buttons': 'play-circle',
	Volume: 'volume-high',
	'Seek bars': 'swap-horizontal',
	Panels: 'tablet-landscape',
}

function shelfEntry(ctx: PanelContext, shelf: Shelf, span: [number, number]): Entry {
	const groups = GROUPS.filter((g) => g.shelf === shelf)
	// the big tiles show what is inside; small ones keep to an icon
	const show = groups.length && span[0] > 1 ? partsArt(groupLayers(groups[0].id, ctx.skin)) : undefined
	return drill(`shelf:${shelf}`, shelf, `shelf:${shelf}`, {
		span,
		art: show,
		icon: SHELF_ICONS[shelf],
		note: groups.length ? `${groups.length} ready` : 'Nothing yet',
		off: !groups.length,
		why: `No ${shelf.toLowerCase()} to add yet`,
	})
}

export function addView(ctx: PanelContext): PanelView {
	const { view, skin } = ctx

	if (view.startsWith('shelf:')) {
		const shelf = view.slice(6) as Shelf
		const groups = GROUPS.filter((g) => g.shelf === shelf)
		if (groups.length)
			return panelView(
				ctx,
				shelf,
				'Tap to add, then take it apart',
				paged(ctx, groups, 6, (g) => ({
					value: `group:${g.id}`,
					label: g.name,
					art: partsArt(groupLayers(g.id, skin)),
					press: () => add(buildGroup(g.id, skin), g.name),
				}))
			)
	}
	if (view === 'shapes')
		return panelView(
			ctx,
			'Basic shape',
			'Change it later under Shape',
			BASIC_SHAPES.map((shape) => ({
				value: `shape:${shape}`,
				label: nameOf(SHAPES, shape),
				art: (w, h) => <ShapeArt shape={shape} width={w} height={h} />,
				press: () => addShape(skin, shape),
			}))
		)
	if (view === 'words')
		return panelView(
			ctx,
			'Words',
			'Typed, or filled in by the player',
			WORD_ICONS.map(([bind, label, icon]) => ({
				value: `words:${bind || 'typed'}`,
				label,
				icon,
				press: () => addWords(skin, bind),
			}))
		)
	if (view === 'live')
		return panelView(ctx, 'Live part', 'Moves with the music', [
			...(['bars', 'mirror', 'line', 'dots', 'radar', 'vu', 'ring'] as const).map((m) => meterEntry(skin, m)),
			drill('live-more', 'More', 'live-more', { icon: 'ellipsis-horizontal' }),
		])
	if (view === 'live-more')
		return panelView(
			ctx,
			'Live part',
			'Moves with the music',
			(['pixels', 'reel', 'bar', 'sparks', 'neural', 'spiral', 'orbit'] as const).map((m) => meterEntry(skin, m))
		)

	return panelView(ctx, 'Add', 'Everything can be reshaped after', [
		shelfEntry(ctx, SHELVES[0], [2, 2]),
		shelfEntry(ctx, SHELVES[1], [2, 1]),
		shelfEntry(ctx, SHELVES[2], [1, 1]),
		shelfEntry(ctx, SHELVES[3], [1, 1]),
		shelfEntry(ctx, SHELVES[4], [1, 1]),
		drill('shape', 'Shape', 'shapes', { icon: 'shapes', span: [1, 1] }),
		drill('words', 'Words', 'words', { icon: 'text', span: [1, 1] }),
		drill('live', 'Live', 'live', { icon: 'stats-chart', span: [1, 1] }),
	])
}

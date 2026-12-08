/** Materials, colours and finishes, for the picked part or else the background. */
import React from 'react'
import { StyleSheet, View } from 'react-native'
import { BLENDS, MATERIALS, backgroundLayer, type CanvasLayer, type MaterialName } from '../../../canvas/types'
import { patch, patchBackground, patchEach } from '../actions'
import { MaterialArt } from '../art/MaterialArt'
import { MATERIAL_FAMILIES, MATERIAL_LOOKS } from '../art/materials'
import { PALETTES, paletteFor, type Palette } from '../art/palettes'
import { buzz } from '../feel'
import { useStudioUi } from '../ui'
import {
	degrees,
	dialTile,
	drill,
	mixColour,
	nameOf,
	paged,
	panelView,
	percent,
	toggleTile,
	type Entry,
	type PanelContext,
	type PanelView,
} from './common'

type Colour = 'c1' | 'c2' | 'm1' | 'm2' | 'strokeC' | 'glowC'

/** the properties that make up a part's look */
const LOOK = [
	'mat', 'c1', 'c2', 'angle', 'tex', 'strokeW', 'strokeC', 'metalEdge', 'double',
	'bevel', 'gloss', 'inset', 'glow', 'glowC', 'shadow', 'o', 'blend',
] as const

const dot = (color: string, size: number) => (
	<View style={[styles.dot, { backgroundColor: color, width: size, height: size, borderRadius: size / 2 }]} />
)

/** what painting changes: the picked pieces, or the background */
function canvasTarget(ctx: PanelContext) {
	const { picked, skin, allPieces } = ctx
	const ids = picked ? (allPieces ? picked.ids : picked.body) : []
	const shown: CanvasLayer = picked ? picked.main : backgroundLayer(skin.bg)
	const apply = (values: Partial<CanvasLayer>, key?: string) => {
		if (picked) patch(ids, values, key)
		else patchBackground(values, key)
	}
	const name = !picked
		? 'The background'
		: picked.whole
			? `${picked.label} · ${allPieces ? 'every piece' : 'main piece'}`
			: picked.label
	return { shown, apply, name }
}

type Target = ReturnType<typeof canvasTarget>

function colourTile({ shown, apply }: Target, key: Colour, label: string): Entry {
	return {
		value: key,
		label,
		art: function colourDot(w, h) {
			return dot(shown[key], Math.min(w, h, 44))
		},
		press: () => mixColour(label, shown[key], (colour) => apply({ [key]: colour }, `colour:${key}`)),
	}
}

function materialEntry({ shown, apply }: Target, mat: MaterialName): Entry {
	return {
		value: `mat:${mat}`,
		label: nameOf(MATERIALS, mat),
		art: (w, h) => <MaterialArt mat={mat} c1={shown.c1} c2={shown.c2} width={w} height={h} />,
		on: shown.mat === mat,
		press: () =>
			apply({
				mat,
				...MATERIAL_LOOKS[mat],
				// an empty part needs an edge or it disappears
				...(mat === 'none' && !shown.strokeW ? { strokeW: 1.5 } : {}),
			}),
	}
}

function applyPalette(ctx: PanelContext, p: Palette) {
	const { picked, skin } = ctx
	if (!picked) {
		const flat = skin.bg.mat === 'color'
		patchBackground({ c1: flat ? p.night : p.shade, c2: p.night, glowC: p.accent })
		return
	}
	// a palette dresses the whole pick, so signs stay readable on their buttons
	const big = picked.layers.length > 1 ? picked.body : picked.ids
	patchEach(picked.ids, (layer) => paletteFor(p, layer, big.includes(layer.id as string)))
}

const paletteArt = (p: Palette) =>
	function paletteBands(width: number, height: number) {
		return (
			<View style={[styles.palette, { width: Math.min(width, 120), height: Math.min(height, 34) }]}>
				{[p.base, p.accent, p.pop, p.shade].map((color, i) => (
					<View key={i} style={[styles.band, { backgroundColor: color }]} />
				))}
			</View>
		)
	}

function colourView(ctx: PanelContext, target: Target): PanelView {
	const meter = target.shown.type === 'meter'
	const shelf = paged(ctx, PALETTES, 5, (p) => ({
		value: `palette:${p.id}`,
		label: p.name,
		art: paletteArt(p),
		press: () => applyPalette(ctx, p),
	}))
	return panelView(ctx, 'Colours', target.name, [
		{ ...colourTile(target, meter ? 'm1' : 'c1', 'First colour'), span: [2, 1] },
		{ ...colourTile(target, meter ? 'm2' : 'c2', 'Second colour'), span: [2, 1] },
		...shelf.map((e, i): Entry => ({ ...e, span: i < 4 ? [1, 1] : [2, 1] })),
	])
}

function finishView(ctx: PanelContext, target: Target): PanelView | null {
	const { shown, apply, name } = target
	const amount = (prop: 'bevel' | 'gloss' | 'inset' | 'shadow' | 'glow' | 'o', label: string): Entry =>
		dialTile(ctx, {
			prop,
			label,
			min: 0,
			max: 1,
			step: 0.05,
			at: shown[prop],
			format: percent,
			change: (v) => apply({ [prop]: v }, `dial:${prop}`),
		})

	if (ctx.view === 'finishes')
		return panelView(ctx, 'Finishes', name, [
			...(ctx.picked ? [drill('edge', 'Edge', 'edge', { icon: 'square-outline' })] : []),
			drill('light', 'Light and depth', 'light', { icon: 'sunny' }),
			drill('mix', 'Mix', 'mix', { icon: 'contrast' }),
		])
	if (ctx.view === 'edge')
		return panelView(ctx, 'Edge', name, [
			dialTile(ctx, {
				prop: 'strokeW',
				label: 'Width',
				min: 0,
				max: 16,
				step: 0.5,
				at: shown.strokeW,
				change: (v) => apply({ strokeW: v }, 'dial:strokeW'),
			}),
			colourTile(target, 'strokeC', 'Edge colour'),
			toggleTile('metalEdge', 'Metal edge', shown.metalEdge, (metalEdge) =>
				apply({ metalEdge, ...(metalEdge && !shown.strokeW ? { strokeW: 3 } : {}) })
			),
			toggleTile('double', 'Double line', shown.double, (double) =>
				apply({ double, ...(double && !shown.strokeW ? { strokeW: 2 } : {}) })
			),
		])
	if (ctx.view === 'light')
		return panelView(ctx, 'Light and depth', name, [
			amount('bevel', 'Bevel'),
			amount('gloss', 'Gloss'),
			amount('inset', 'Sunken'),
			amount('shadow', 'Shadow'),
			amount('glow', 'Glow'),
			colourTile(target, 'glowC', 'Glow colour'),
		])
	if (ctx.view === 'mix')
		return panelView(ctx, 'Mix', name, [
			amount('o', 'Opacity'),
			dialTile(ctx, {
				prop: 'angle',
				label: 'Direction',
				min: 0,
				max: 360,
				step: 5,
				at: shown.angle,
				format: degrees,
				change: (v) => apply({ angle: v }, 'dial:angle'),
			}),
			dialTile(ctx, {
				prop: 'tex',
				label: 'Grain size',
				min: 0.3,
				max: 4,
				step: 0.1,
				at: shown.tex,
				change: (v) => apply({ tex: v }, 'dial:tex'),
			}),
			drill('blend', 'Blending', 'blend', { icon: 'color-filter', note: nameOf(BLENDS, shown.blend) }),
		])
	if (ctx.view === 'blend')
		return panelView(
			ctx,
			'Blending',
			name,
			BLENDS.map(([blend, label]) => ({
				value: `blend:${blend}`,
				label,
				icon: 'color-filter' as const,
				on: shown.blend === blend,
				press: () => apply({ blend }),
			}))
		)
	return null
}

export function paintView(ctx: PanelContext): PanelView {
	const target = canvasTarget(ctx)
	const { shown, apply, name } = target
	const { view, picked, clip } = ctx

	if (view === 'colours') return colourView(ctx, target)
	const finish = finishView(ctx, target)
	if (finish) return finish

	const family = MATERIAL_FAMILIES.find((f) => view === `family:${f.id}`)
	if (family)
		return panelView(ctx, family.label, name, family.items.map((mat) => materialEntry(target, mat)))

	if (view === 'materials')
		return panelView(
			ctx,
			'Materials',
			name,
			MATERIAL_FAMILIES.map((f, i) => {
				const mat = f.items.includes(shown.mat) ? shown.mat : f.items[0]
				return drill(`family:${f.id}`, f.label, `family:${f.id}`, {
					art: (w, h) => <MaterialArt mat={mat} c1={shown.c1} c2={shown.c2} width={w} height={h} />,
					on: f.items.includes(shown.mat),
					span: i < 4 || i === 6 ? [2, 1] : [1, 1],
				})
			})
		)

	const meter = shown.type === 'meter'
	const extras: Entry[] = [
		drill('finishes', 'Finishes', 'finishes', { icon: 'sparkles' }),
		...(picked?.whole
			? [
					{
						value: 'scope',
						label: ctx.allPieces ? 'Every piece' : 'Main piece',
						note: 'Tap to switch',
						icon: ctx.allPieces ? ('albums' as const) : ('disc' as const),
						press: () => useStudioUi.getState().toggleAllPieces(),
					},
				]
			: []),
		...(picked
			? [
					{
						value: 'copy-look',
						label: 'Copy look',
						icon: 'eyedrop' as const,
						press: () => {
							const look = Object.fromEntries(LOOK.map((k) => [k, shown[k]]))
							useStudioUi.getState().copyLook(look)
							useStudioUi.getState().say('Look copied. Pick another part and paste it.')
						},
					},
				]
			: []),
		{
			value: 'paste-look',
			label: 'Paste look',
			icon: 'brush',
			off: !clip,
			press: () => {
				if (clip) {
					apply(clip)
					buzz.done()
				} else useStudioUi.getState().say('Copy a look from a part first')
			},
		},
	]
	// the second row of the grid shares four columns between the smaller tiles
	const widths = extras.length === 4 ? [1, 1, 1, 1] : extras.length === 3 ? [2, 1, 1] : [2, 2]

	return panelView(ctx, 'Paint', name, [
		drill('materials', 'Materials', 'materials', {
			note: nameOf(MATERIALS, shown.mat),
			art: (w, h) => <MaterialArt mat={shown.mat} c1={shown.c1} c2={shown.c2} width={w} height={h} />,
			span: [2, 2],
		}),
		drill('colours', 'Colours', 'colours', {
			span: [2, 2],
			art: (w, h) => {
				const size = Math.min(h, w / 2, 52)
				return (
					<View style={styles.dots}>
						{dot(meter ? shown.m1 : shown.c1, size)}
						<View style={{ marginLeft: -size / 4 }}>{dot(meter ? shown.m2 : shown.c2, size)}</View>
					</View>
				)
			},
		}),
		...extras.map((e, i): Entry => ({ ...e, span: [widths[i], 1] })),
	])
}

const styles = StyleSheet.create({
	dot: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)' },
	dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
	palette: { flexDirection: 'row', borderRadius: 10, overflow: 'hidden' },
	band: { flex: 1 },
})

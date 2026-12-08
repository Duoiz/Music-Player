/** What a words part says and how it is lettered. */
import { BINDS, FONTS, type BindName, type CanvasLayer } from '../../../canvas/types'
import { patch } from '../actions'
import { throttle } from '../feel'
import type { Picked } from '../selection'
import { useStudioUi } from '../ui'
import {
	degrees,
	dialTile,
	drill,
	nameOf,
	panelView,
	toggleTile,
	type Entry,
	type PanelContext,
	type PanelView,
} from './common'

const FONT_FAMILIES: { id: string; label: string; fonts: (typeof FONTS)[number][] }[] = [
	{ id: 'clean', label: 'Clean', fonts: ['Roboto', 'Rajdhani', 'M PLUS Rounded 1c', 'Cormorant Garamond'] },
	{ id: 'screen', label: 'Screen', fonts: ['Orbitron', 'Audiowide', 'VT323', 'DotGothic16'] },
	{ id: 'carved', label: 'Carved', fonts: ['Reggae One', 'Cinzel', 'UnifrakturCook', 'Pirata One', 'Noto Sans Runic'] },
]

function typeWords(layer: CanvasLayer) {
	const live = throttle((text: string) => patch([layer.id], { text, bind: '' }, 'words'), 120)
	useStudioUi.getState().typeText({
		title: 'Words on the skin',
		value: layer.bind ? '' : layer.text,
		max: 160,
		onChange: live.push,
	})
}

/** the tiles at the top of the Shape panel for a words part */
export function wordsRoot(ctx: PanelContext, picked: Picked): PanelView {
	const { main, body } = picked
	return panelView(ctx, 'Words', picked.label, [
		{
			value: 'type',
			label: 'Type words',
			note: main.bind ? `Showing ${nameOf(BINDS, main.bind).toLowerCase()}` : main.text,
			icon: 'create',
			span: [2, 1],
			press: () => typeWords(main),
		},
		drill('shows', 'Shows', 'shows', { icon: 'sync', note: nameOf(BINDS, main.bind), span: [2, 1] }),
		drill('fonts', 'Lettering', 'fonts', { icon: 'text', note: main.font, span: [2, 1] }),
		dialTile(
			ctx,
			{
				prop: 'arc',
				label: 'Bend',
				min: -360,
				max: 360,
				step: 10,
				at: main.arc,
				format: degrees,
				change: (v) => patch(body, { arc: v }, 'dial:arc'),
			},
			{ icon: 'ellipse-outline', span: [2, 1] }
		),
		drill('style', 'Style', 'style', { icon: 'color-wand', span: [2, 1] }),
		drill('size', 'Size and turn', 'size', { icon: 'resize', span: [2, 1] }),
	])
}

const BIND_ENTRY = (picked: Picked, bind: BindName): Entry => ({
	value: `bind:${bind || 'typed'}`,
	label: nameOf(BINDS, bind),
	icon: bind ? 'musical-notes' : 'create',
	on: picked.main.bind === bind,
	press: () => {
		patch(picked.body, bind ? { bind } : { bind, text: picked.main.text || 'Words' })
		if (!bind) typeWords({ ...picked.main, bind: '' })
	},
})

export function wordsView(ctx: PanelContext, picked: Picked): PanelView | null {
	const { view } = ctx
	const { main, body, label } = picked

	if (view === 'shows')
		return panelView(ctx, 'Shows', label, [
			...(['title', 'artist', 'time', 'left', ''] as const).map((b) => BIND_ENTRY(picked, b)),
			drill('shows-queue', 'Up next', 'shows-queue', { icon: 'list' }),
		])
	if (view === 'shows-queue')
		return panelView(
			ctx,
			'Up next',
			label,
			(['next', 'next2', 'next3', 'next4'] as const).map((b) => BIND_ENTRY(picked, b))
		)

	const family = FONT_FAMILIES.find((f) => view === `fonts:${f.id}`)
	if (family)
		return panelView(
			ctx,
			`${family.label} lettering`,
			label,
			family.fonts.map((font) => ({
				value: `font:${font}`,
				label: font,
				icon: 'text' as const,
				on: main.font === font,
				press: () => patch(body, { font }),
			}))
		)
	if (view === 'fonts')
		return panelView(
			ctx,
			'Lettering',
			label,
			FONT_FAMILIES.map((f) =>
				drill(`fonts:${f.id}`, f.label, `fonts:${f.id}`, {
					icon: 'text',
					note: f.fonts.slice(0, 2).join(', '),
					on: f.fonts.includes(main.font as (typeof FONTS)[number]),
				})
			)
		)

	if (view === 'style')
		return panelView(ctx, 'Style', label, [
			toggleTile('upper', 'Capitals', main.upper, (upper) => patch(body, { upper, lower: false })),
			toggleTile('lower', 'Small letters', main.lower, (lower) => patch(body, { lower, upper: false })),
			toggleTile('vertical', 'Stand upright', main.vertical, (vertical) => patch(body, { vertical })),
			toggleTile('wrap', 'Break lines', main.wrap, (wrap) => patch(body, { wrap })),
			dialTile(ctx, {
				prop: 'weight',
				label: 'Thickness',
				min: 100,
				max: 900,
				step: 100,
				at: main.weight,
				change: (v) => patch(body, { weight: v }, 'dial:weight'),
			}),
			dialTile(ctx, {
				prop: 'spacing',
				label: 'Spacing',
				min: -6,
				max: 30,
				step: 1,
				at: main.spacing,
				change: (v) => patch(body, { spacing: v }, 'dial:spacing'),
			}),
		])
	return null
}

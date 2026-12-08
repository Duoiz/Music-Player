/**
 * What a bubble's panel is made of. Each panel is worked out from the skin and
 * what is picked: a title, a handful of tiles and at most one slider.
 */
import type React from 'react'
import type { Ionicons } from '@expo/vector-icons'
import type { CanvasLayer, CanvasSkin } from '../../../canvas/types'
import type { SavedSkin, SkinRef } from '../../../stores/canvasSkinStore'
import { useGuideStore } from '../../../stores/guideStore'
import { throttle } from '../feel'
import type { Picked } from '../selection'
import { useStudioUi } from '../ui'

export type IconName = keyof typeof Ionicons.glyphMap

export interface TileSpec {
	/** the last part of its walkthrough id, tile:<bubble>:<value> */
	value: string
	label: string
	note?: string
	/** columns (of four) and rows it covers */
	span?: [number, number]
	icon?: IconName
	art?: (width: number, height: number) => React.ReactNode
	/** the current choice */
	on?: boolean
	tone?: 'plain' | 'accent' | 'danger' | 'offer'
	/** not available; pressing it says why */
	off?: boolean
	why?: string
	/** opens more choices */
	drill?: boolean
	press: () => void
}

export interface Dial {
	/** also the value of the tile that shows it */
	prop: string
	label: string
	min: number
	max: number
	step: number
	at: number
	format?: (value: number) => string
	/** a finger went down on the slider */
	begin?: () => void
	change: (value: number) => void
	/** the finger lifted */
	done?: () => void
}

export type Entry = TileSpec & { dial?: Dial }

export interface PanelView {
	title: string
	subtitle: string
	tiles: TileSpec[]
	dial?: Dial
}

export interface PanelContext {
	skin: CanvasSkin
	picked: Picked | null
	/** the category drilled into; empty at the top */
	view: string
	page: number
	prop: string | null
	allPieces: boolean
	clip: Partial<CanvasLayer> | null
	saved: SavedSkin[]
	activeRef: SkinRef | null
	/** the saved skin that saving would overwrite */
	draftId: string | null
	dirty: boolean
	navigate: (path: '/skin-showcase' | '/skin-creator') => void
}

/** bento shapes that fill a four-column grid neatly, by how many tiles there are */
const SPANS: Record<number, string> = {
	1: '42',
	2: '22 22',
	3: '22 21 21',
	4: '21 21 21 21',
	5: '22 11 11 11 11',
	6: '21 21 21 21 21 21',
	7: '22 11 11 11 11 21 21',
	8: '22 11 11 11 11 21 11 11',
	9: '22 11 11 11 11 11 11 11 11',
}

export function panelView(ctx: PanelContext, title: string, subtitle: string, entries: Entry[]): PanelView {
	const shapes = SPANS[entries.length]?.split(' ')
	return {
		title,
		subtitle,
		tiles: entries.map((entry, i) => ({
			...entry,
			span: entry.span ?? (shapes ? [Number(shapes[i][0]), Number(shapes[i][1])] : [1, 1]),
		})),
		dial: entries.find((e) => e.dial && e.dial.prop === ctx.prop)?.dial,
	}
}

const ui = () => useStudioUi.getState()

/** says why a dimmed tile can't be used; false when it can */
const refused = (extra: Partial<Entry>) => {
	if (extra.off) ui().say(extra.why ?? 'Not for this part yet')
	return !!extra.off
}

export const drill = (value: string, label: string, to: string, extra: Partial<Entry> = {}): Entry => ({
	value,
	label,
	drill: true,
	press: () => {
		if (!refused(extra)) ui().go(to)
	},
	...extra,
})

export const percent = (v: number) => `${Math.round(v * 100)}%`
export const degrees = (v: number) => `${Math.round(v)}°`

/** a tile for one property; its slider appears once the tile is chosen */
export function dialTile(ctx: PanelContext, dial: Dial, extra: Partial<Entry> = {}): Entry {
	const open = ctx.prop === dial.prop
	return {
		value: dial.prop,
		label: dial.label,
		note: dial.format ? dial.format(dial.at) : String(Math.round(dial.at * 10) / 10),
		icon: 'options',
		on: open,
		press: () => {
			if (!refused(extra)) ui().setProp(open ? null : dial.prop)
		},
		dial,
		...extra,
	}
}

export const toggleTile = (
	value: string,
	label: string,
	on: boolean,
	change: (on: boolean) => void,
	extra: Partial<Entry> = {}
): Entry => ({
	value,
	label,
	note: on ? 'On' : 'Off',
	icon: on ? 'checkmark-circle' : 'ellipse-outline',
	on,
	press: () => change(!on),
	...extra,
})

/** opens the colour mixer; changes show on the skin as they are mixed */
export function mixColour(title: string, value: string, change: (colour: string) => void) {
	const live = throttle(change, 70)
	ui().pickColour({
		title,
		value,
		alpha: false,
		// skins only keep hex colours
		onChange: (colour) => {
			if (colour.startsWith('#')) live.push(colour)
		},
	})
}

/** one screenful of a long list, with a tile that turns to the next */
export function paged<T>(ctx: PanelContext, items: readonly T[], per: number, toEntry: (item: T) => Entry): Entry[] {
	if (items.length <= per) return items.map(toEntry)
	const pages = Math.ceil(items.length / per)
	const page = ctx.page % pages
	return [
		...items.slice(page * per, (page + 1) * per).map(toEntry),
		{
			value: 'more',
			label: 'More',
			note: `${page + 1} of ${pages}`,
			icon: 'arrow-forward-circle',
			press: () => ui().setPage((page + 1) % pages),
		},
	]
}

/** puts the panel away so the result can be seen; the walkthrough paces itself */
export function closeWhenDone() {
	if (!useGuideStore.getState().running) ui().openPanel(null)
}

export const nameOf = (list: readonly (readonly [string, string])[], value: string) =>
	list.find(([v]) => v === value)?.[1] ?? value

/** a message in place of tiles, for panels that need a picked part first */
export const needPart = (ctx: PanelContext, title: string, why: string): PanelView =>
	panelView(ctx, title, 'Nothing picked', [
		{
			value: 'pick-hint',
			label: 'Tap a part on your skin',
			note: why,
			icon: 'finger-print',
			span: [4, 2],
			off: true,
			press: () => ui().say('Tap any part of the skin above'),
		},
		{
			value: 'pick-list',
			label: 'Or pick from the list',
			icon: 'layers',
			span: [4, 1],
			press: () => ui().openPanel('layers'),
		},
	])

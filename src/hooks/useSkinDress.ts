/**
 * Dresses the app in the worn skin: paints its card, bar and background once,
 * keeps them as files, loads its lettering and builds the matching theme.
 */
import { useEffect, useMemo, useState } from 'react'
import * as FileSystem from 'expo-file-system/legacy'
import * as Font from 'expo-font'
import { FONT_INFO } from '../canvas/fonts'
import { paintSurface, type PaintedSurface } from '../canvas/surfaces'
import { CANVAS, type CanvasSkin } from '../canvas/types'
import { logFailure } from '../stores/apiLogStore'
import type { ResolvedTheme } from '../types'
import { kitOf, plainColors, themeFromSkin, type SurfaceColors } from '../utils/skinTheme'

/** addresses of the painted pictures */
export interface Surfaces {
	card: string
	/** the card's material painted tall, for cards much higher than a list row */
	panel: string
	bar: string
	background: string
}

export interface Dress {
	theme: ResolvedTheme
	/** null while painting, or if the phone could not paint */
	surfaces: Surfaces | null
	/** the skin's lettering, once it has loaded */
	font: string | undefined
}

interface Painted {
	key: string
	colors: SurfaceColors
	surfaces: Surfaces | null
}

/** short and stable for the same look, so a picture is only written once */
function hashOf(text: string): string {
	let h = 5381
	for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
	return (h >>> 0).toString(36)
}

async function keep(name: string, surface: PaintedSurface): Promise<string> {
	const uri = `${FileSystem.cacheDirectory}dress-${name}.${surface.format}`
	await FileSystem.writeAsStringAsync(uri, surface.base64, { encoding: 'base64' })
	return uri
}

async function paint(skin: CanvasSkin, key: string): Promise<Painted> {
	const kit = kitOf(skin)
	const behind = plainColors(skin).background[1]
	const card = paintSurface({
		layer: kit.card,
		width: 340,
		height: 110,
		scale: 2,
		behind,
		ink: kit.ink,
		contrast: 4.5,
		format: 'png',
	})
	const panel = paintSurface({
		layer: kit.card,
		width: 340,
		height: 520,
		scale: 1.5,
		behind,
		ink: kit.ink,
		contrast: 4.5,
		format: 'png',
	})
	const bar = paintSurface({
		layer: kit.bar,
		width: 340,
		height: 76,
		scale: 2,
		behind,
		ink: kit.ink,
		contrast: 4.5,
		format: 'png',
	})
	const background = paintSurface({
		layer: skin.bg,
		width: CANVAS.width,
		height: CANVAS.height,
		scale: 1.5,
		behind,
		ink: kit.ink,
		contrast: 3.5,
		format: 'jpg',
	})
	if (!card || !panel || !bar || !background) return { key, colors: plainColors(skin), surfaces: null }
	const colors = { card: card.colors, bar: bar.colors, background: background.colors }
	const [cardUri, panelUri, barUri, backgroundUri] = await Promise.all([
		keep(`${key}-card`, card),
		keep(`${key}-panel`, panel),
		keep(`${key}-bar`, bar),
		keep(`${key}-background`, background),
	])
	return {
		key,
		colors,
		surfaces: { card: cardUri, panel: panelUri, bar: barUri, background: backgroundUri },
	}
}

/** the name the skin's lettering is loaded under for ordinary text */
function useSkinFont(family: string | undefined): string | undefined {
	const [loaded, setLoaded] = useState<string>()
	// the heavier file reads best at small sizes
	const file = family ? FONT_INFO[family as keyof typeof FONT_INFO]?.files.slice(-1)[0] : undefined
	const name = file ? `skin-${family?.replace(/\s/g, '')}-${file[0]}` : undefined

	useEffect(() => {
		if (!name || !file) return
		let stale = false
		Font.loadAsync({ [name]: file[1]() })
			.then(() => {
				if (!stale) setLoaded(name)
			})
			// the phone's own lettering stands in
			.catch((error) => logFailure('storage', error))
		return () => {
			stale = true
		}
		// the file is decided by the name
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [name])

	return loaded === name ? name : undefined
}

/** null when no skin is worn */
export function useSkinDress(skin: CanvasSkin | null, ref: string | null): Dress | null {
	const look = useMemo(() => (skin ? JSON.stringify([skin.bg, kitOf(skin)]) : ''), [skin])
	const key = useMemo(() => (look ? hashOf(look) : ''), [look])
	const [painted, setPainted] = useState<Painted | null>(null)
	const font = useSkinFont(skin ? kitOf(skin).font : undefined)

	useEffect(() => {
		if (!skin || !key) return
		let stale = false
		// after the screen that asked has drawn, as painting takes a moment
		const timer = setTimeout(() => {
			paint(skin, key)
				.catch((error): Painted => {
					logFailure('storage', error)
					return { key, colors: plainColors(skin), surfaces: null }
				})
				.then((result) => {
					if (!stale) setPainted(result)
				})
		}, 30)
		return () => {
			stale = true
			clearTimeout(timer)
		}
		// only the background and kit show outside the player
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key])

	return useMemo(() => {
		if (!skin) return null
		const ready = painted?.key === key ? painted : null
		return {
			theme: themeFromSkin(skin, ref ?? 'worn', ready?.colors ?? plainColors(skin)),
			surfaces: ready?.surfaces ?? null,
			font,
		}
	}, [skin, ref, key, painted, font])
}

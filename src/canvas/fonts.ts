/**
 * The font families layers may name. Each is loaded the first time a skin needs
 * it, once, and shared by every canvas. A slow or broken font never holds a
 * skin back: the canvas draws with a phone font and repaints when it arrives.
 */
/* eslint-disable @typescript-eslint/no-var-requires */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Image } from 'react-native'
import { Skia, type SkTypefaceFontProvider } from '@shopify/react-native-skia'
import type { FONTS } from './types'

type FontName = (typeof FONTS)[number]

interface FontInfo {
	/** from the middle of a line down to its baseline, as a share of the font size */
	middle: number
	/** weight and bundled file; required one by one so unused weights stay out of the app */
	files: [number, () => number][]
}

/** Roboto is the phone's own font, so it has no files */
export const FONT_INFO: Record<FontName, FontInfo> = {
	Roboto: { middle: 0.25, files: [] },
	Rajdhani: {
		middle: 0.2288,
		files: [
			[600, () => require('@expo-google-fonts/rajdhani/600SemiBold/Rajdhani_600SemiBold.ttf')],
			[700, () => require('@expo-google-fonts/rajdhani/700Bold/Rajdhani_700Bold.ttf')],
		],
	},
	Orbitron: {
		middle: 0.3062,
		files: [
			[600, () => require('@expo-google-fonts/orbitron/600SemiBold/Orbitron_600SemiBold.ttf')],
			[700, () => require('@expo-google-fonts/orbitron/700Bold/Orbitron_700Bold.ttf')],
		],
	},
	Audiowide: {
		middle: 0.2763,
		files: [
			[400, () => require('@expo-google-fonts/audiowide/400Regular/Audiowide_400Regular.ttf')],
		],
	},
	VT323: {
		middle: 0.3,
		files: [[400, () => require('@expo-google-fonts/vt323/400Regular/VT323_400Regular.ttf')]],
	},
	DotGothic16: {
		middle: 0.38,
		files: [
			[400, () => require('@expo-google-fonts/dotgothic16/400Regular/DotGothic16_400Regular.ttf')],
		],
	},
	'Reggae One': {
		middle: 0.38,
		files: [
			[400, () => require('@expo-google-fonts/reggae-one/400Regular/ReggaeOne_400Regular.ttf')],
		],
	},
	'M PLUS Rounded 1c': {
		middle: 0.36,
		files: [
			[
				500,
				() =>
					require('@expo-google-fonts/m-plus-rounded-1c/500Medium/MPLUSRounded1c_500Medium.ttf'),
			],
			[
				700,
				() => require('@expo-google-fonts/m-plus-rounded-1c/700Bold/MPLUSRounded1c_700Bold.ttf'),
			],
		],
	},
	'Cormorant Garamond': {
		middle: 0.263,
		files: [
			[
				600,
				() =>
					require('@expo-google-fonts/cormorant-garamond/600SemiBold/CormorantGaramond_600SemiBold.ttf'),
			],
			[
				700,
				() =>
					require('@expo-google-fonts/cormorant-garamond/700Bold/CormorantGaramond_700Bold.ttf'),
			],
		],
	},
	Cinzel: {
		middle: 0.224,
		// 800 is what the design shows where a layer asks for 700
		files: [
			[600, () => require('@expo-google-fonts/cinzel/600SemiBold/Cinzel_600SemiBold.ttf')],
			[800, () => require('@expo-google-fonts/cinzel/800ExtraBold/Cinzel_800ExtraBold.ttf')],
		],
	},
	UnifrakturCook: {
		middle: 0.2873,
		files: [
			[700, () => require('@expo-google-fonts/unifrakturcook/700Bold/UnifrakturCook_700Bold.ttf')],
		],
	},
	'Pirata One': {
		middle: 0.2829,
		files: [
			[400, () => require('@expo-google-fonts/pirata-one/400Regular/PirataOne_400Regular.ttf')],
		],
	},
	'Noto Sans Runic': {
		middle: 0.2849,
		files: [
			[
				400,
				() => require('@expo-google-fonts/noto-sans-runic/400Regular/NotoSansRunic_400Regular.ttf'),
			],
		],
	},
}

const infoOf = (family: string): FontInfo => FONT_INFO[family as FontName] ?? FONT_INFO.Roboto

/** how far below the middle of a line this font's baseline sits */
export const middleOf = (family: string) => infoOf(family).middle

/** true when bold is asked of a font that only comes in a light weight, so it must be thickened */
export const needsFakeBold = (family: string, weight: number) => {
	const { files } = infoOf(family)
	return weight >= 600 && files.length > 0 && files.every(([w]) => w <= 500)
}

/* ---------- loading ---------- */

/** how long a skin is held so its words can be painted once, in the right font */
const SHORT_WAIT_MS = 150
/** after this the phone's font stands in until the real one arrives */
const LONG_WAIT_MS = 2500
const GIVE_UP_MS = 20000

let shared: SkTypefaceFontProvider | null = null
const ready = new Set<string>()
const loading = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()

export function fontProvider(): SkTypefaceFontProvider {
	if (!shared) shared = Skia.TypefaceFontProvider.Make()
	return shared
}

/** the phone's own fonts are always there */
export const isFontReady = (family: string) =>
	infoOf(family).files.length === 0 || ready.has(family)

const inTime = <T>(work: Promise<T>, ms: number) =>
	new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error('Took too long')), ms)
		work.then(
			(value) => {
				clearTimeout(timer)
				resolve(value)
			},
			(error) => {
				clearTimeout(timer)
				reject(error)
			},
		)
	})

async function loadFile(family: string, file: () => number) {
	const { uri } = Image.resolveAssetSource(file())
	// a file the phone cannot open leaves this waiting for ever, hence the limit
	const data = await inTime(Skia.Data.fromURI(uri), GIVE_UP_MS)
	const face = Skia.Typeface.MakeFreeTypeFaceFromData(data)
	if (!face) throw new Error(`Could not read the font ${family}`)
	fontProvider().registerFont(face, family)
}

/** starts loading a family once; a failure is forgotten so a later screen tries again */
export function loadFont(family: string): Promise<void> {
	if (isFontReady(family)) return Promise.resolve()
	const running = loading.get(family)
	if (running) return running
	const work = Promise.all(
		infoOf(family).files.map(([, file]) =>
			loadFile(family, file).then(
				() => true,
				() => false,
			),
		),
	).then((loaded) => {
		loading.delete(family)
		// one weight is enough to draw with
		if (loaded.some(Boolean)) ready.add(family)
		listeners.forEach((listener) => listener())
	})
	loading.set(family, work)
	return work
}

export interface SkinFonts {
	provider: SkTypefaceFontProvider
	/** changes whenever another of the wanted families arrives or the wait ends */
	key: string
	/** words in a font still on its way should be left out rather than drawn in another */
	waiting: boolean
}

/** the fonts for these families; null only for the first moment of loading */
export function useSkinFonts(families: string[]): SkinFonts | null {
	const wanted = families.slice().sort().join('|')
	const [, setArrivals] = useState(0)
	const [waited, setWaited] = useState<'no' | 'short' | 'long'>('no')
	const shown = useRef(false)

	useEffect(() => {
		const listener = () => setArrivals((n) => n + 1)
		listeners.add(listener)
		const names = wanted ? wanted.split('|') : []
		for (const name of names) loadFont(name)
		// something may have arrived between painting and listening
		listener()
		const short = setTimeout(() => setWaited((w) => (w === 'long' ? w : 'short')), SHORT_WAIT_MS)
		const long = setTimeout(() => setWaited('long'), LONG_WAIT_MS)
		return () => {
			listeners.delete(listener)
			clearTimeout(short)
			clearTimeout(long)
		}
	}, [wanted])

	const names = wanted ? wanted.split('|') : []
	const arrived = names.filter(isFontReady)
	const all = arrived.length === names.length
	if (all || waited !== 'no') shown.current = true
	const held = !shown.current
	const waiting = !all && waited !== 'long'
	const key = `${arrived.join('|')}${waiting ? '+' : ''}`
	return useMemo(
		() => (held ? null : { provider: fontProvider(), key, waiting }),
		[held, key, waiting],
	)
}

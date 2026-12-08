/**
 * Shows a canvas skin. Still layers are painted into pictures when the skin, size
 * or words change; every frame after that only moves them and draws live parts.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, PixelRatio } from 'react-native'
import * as FileSystem from 'expo-file-system/legacy'
import {
	Canvas,
	FilterMode,
	MipmapMode,
	Picture,
	Skia,
	createPicture,
	type SkImage,
} from '@shopify/react-native-skia'
import {
	runOnJS,
	runOnUI,
	useAnimatedReaction,
	useDerivedValue,
	useFrameCallback,
	useSharedValue,
	type FrameInfo,
	type SharedValue,
} from 'react-native-reanimated'
import { useSpectrumData } from '../hooks/useSpectrumData'
import { usePlayerStore } from '../stores/playerStore'
import {
	designTransform,
	type FrameStats,
	type LayerAdjust,
	type SkinCanvasProps,
} from './contract'
import { isFontReady, useSkinFonts } from './fonts'
import { drawFrame, isMoving, type PreparedLayer } from './frame'
import {
	createPaintCache,
	emptyPaintCache,
	pictureScale,
	prepareSkin,
	type CoverArt,
} from './paint'
import {
	BAND_COUNT,
	DEMO_SPECTRUM,
	DEMO_TRACKS,
	DEMO_VOLUME,
	SILENCE,
	boundWords,
	demoPlace,
	demoSpectrum,
	demoWords,
	stepSignals,
	upcomingTitles,
	type BoundWords,
	type DemoSpectrum,
	type FrameSignals,
	type Transport,
} from './signals'
import { CANVAS, backgroundLayer, resolveLayer, type CanvasLayer, type CanvasSkin } from './types'

export type { FrameStats, SkinCanvasProps } from './contract'

const SLOW_FRAME_MS = 25
/** views narrower than this are previews: painted softer and moved half as often */
const SMALL_WIDTH = 220
/** pixels all of a skin's pictures may add up to before they are painted softer */
const PIXEL_BUDGET = 20_000_000
const SMALL_PIXEL_BUDGET = 4_000_000
/** shows where a skin has nothing at all */
const BEHIND = '#05070c'
const KEPT_COVERS = 5
const COVER_PIXELS = 640

/** where a canvas gets its music from */
interface Feed {
	words: BoundWords
	playing: boolean
	transport: SharedValue<Transport>
	/** the real spectrum, or null to make one up */
	spectrum: SharedValue<number[]> | null
	cover: CoverArt
}

/* ---------- the skin as layers ---------- */

const resolved = new WeakMap<Partial<CanvasLayer>, CanvasLayer>()

/** the same layer object in gives the same resolved layer out, so unchanged layers are recognised */
function resolveAll(layers: CanvasSkin['layers']): CanvasLayer[] {
	const seen = new Set<string>(['bg'])
	return layers.map((partial, i) => {
		let id = partial.id || `#${i}`
		if (seen.has(id)) id = `${id}#${i}`
		seen.add(id)
		let layer = resolved.get(partial)
		if (!layer || layer.id !== id) {
			layer = { ...resolveLayer(partial), id }
			resolved.set(partial, layer)
		}
		return layer
	})
}

/* ---------- album art ---------- */

const covers = new Map<string, Promise<SkImage | null>>()

async function readCover(uri: string): Promise<SkImage | null> {
	const address = uri.startsWith('/') ? `file://${uri}` : uri
	// Skia fetches web addresses itself; files on the phone are read for it
	const data = /^(content|file):/.test(address)
		? Skia.Data.fromBase64(await FileSystem.readAsStringAsync(address, { encoding: 'base64' }))
		: await Skia.Data.fromURI(address)
	const full = Skia.Image.MakeImageFromEncoded(data)
	if (!full) return null
	const shrink = COVER_PIXELS / Math.max(full.width(), full.height())
	if (shrink >= 1) return full
	const width = Math.max(1, Math.round(full.width() * shrink))
	const height = Math.max(1, Math.round(full.height() * shrink))
	const surface = Skia.Surface.MakeOffscreen(width, height)
	if (!surface) return full
	const paint = Skia.Paint()
	surface
		.getCanvas()
		.drawImageRectOptions(
			full,
			Skia.XYWHRect(0, 0, full.width(), full.height()),
			Skia.XYWHRect(0, 0, width, height),
			FilterMode.Linear,
			MipmapMode.Linear,
			paint,
		)
	surface.flush()
	const onGraphics = surface.makeImageSnapshot()
	const small = onGraphics.makeNonTextureImage()
	onGraphics.dispose()
	surface.dispose()
	full.dispose()
	return small
}

/** shared between canvases; old ones are left to be collected, as another may still hold them */
function loadCover(uri: string): Promise<SkImage | null> {
	let found = covers.get(uri)
	if (!found) {
		found = readCover(uri).catch(() => {
			covers.delete(uri)
			return null
		})
		covers.set(uri, found)
		if (covers.size > KEPT_COVERS) covers.delete(covers.keys().next().value as string)
	}
	return found
}

function useCoverImage(uri: string): SkImage | null {
	const [found, setFound] = useState<{ uri: string; image: SkImage | null } | null>(null)
	useEffect(() => {
		if (!uri) return
		let wanted = true
		loadCover(uri).then((image) => {
			if (wanted) setFound({ uri, image })
		})
		return () => {
			wanted = false
		}
	}, [uri])
	return found && found.uri === uri ? found.image : null
}

const seedOf = (text: string) => {
	let sum = 0
	for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 9973
	return sum
}

/* ---------- the real player ---------- */

const transportNow = (): Transport => {
	const s = usePlayerStore.getState()
	return {
		playing: s.isPlaying,
		position: s.position,
		duration: s.duration,
		volume: s.volume,
		at: Date.now(),
	}
}

/** listens to the spectrum only while mounted, so a resting canvas costs nothing */
function SpectrumFeed({ into }: { into: SharedValue<number[]> }) {
	const { magnitudes } = useSpectrumData(BAND_COUNT)
	useAnimatedReaction(
		() => magnitudes.value,
		(bands) => {
			into.value = bands
		},
		[into],
	)
	return null
}

function LiveCanvas(props: SkinCanvasProps) {
	const { skin, active = true } = props
	const track = usePlayerStore((s) => s.currentTrack)
	const playing = usePlayerStore((s) => s.isPlaying)
	const queue = usePlayerStore((s) => s.queue)
	const repeats = usePlayerStore((s) => s.repeatMode === 'all')
	// whole seconds, so the words change no more often than they can differ
	const second = usePlayerStore((s) => Math.floor(s.position))
	const remaining = usePlayerStore((s) => Math.floor(Math.max(0, s.duration - s.position)))

	const title = track?.title ?? 'Nothing playing'
	const artist = track?.artist ?? 'Play a song first'
	const at = track ? queue.findIndex((t) => t.id === track.id) : -1
	const upcoming = upcomingTitles(queue, at, repeats).join('\u0001')
	const words = useMemo(
		() => boundWords(title, artist, second, second + remaining, upcoming.split('\u0001')),
		[title, artist, second, remaining, upcoming],
	)

	const transport = useSharedValue<Transport>(transportNow())
	useEffect(() => {
		transport.value = transportNow()
		return usePlayerStore.subscribe((s, before) => {
			if (
				s.position !== before.position ||
				s.isPlaying !== before.isPlaying ||
				s.duration !== before.duration ||
				s.volume !== before.volume
			)
				transport.value = transportNow()
		})
	}, [transport])

	const spectrum = useSharedValue<number[]>([])

	const wantsArt = useMemo(() => [skin.bg, ...skin.layers].some((l) => l.mat === 'cover'), [skin])
	const uri = wantsArt ? (track?.artwork ?? '') : ''
	const image = useCoverImage(uri)
	const seed = seedOf(track?.id ?? '')
	const label = track?.artist ?? ''
	const cover = useMemo<CoverArt>(
		() => ({ key: image ? `art:${uri}` : `made:${seed}:${label}`, image, seed, label }),
		[image, uri, seed, label],
	)

	return (
		<>
			{active && <SpectrumFeed into={spectrum} />}
			<Stage
				{...props}
				words={words}
				playing={playing}
				transport={transport}
				spectrum={spectrum}
				cover={cover}
			/>
		</>
	)
}

/* ---------- the made-up song ---------- */

const demoTransport = (now: number): Transport => {
	const { position, duration } = demoPlace(now)
	return { playing: true, position, duration, volume: DEMO_VOLUME, at: now }
}

function DemoCanvas(props: SkinCanvasProps) {
	const { active = true } = props
	const [place, setPlace] = useState(() => demoPlace(Date.now()))
	const transport = useSharedValue<Transport>(demoTransport(Date.now()))

	useEffect(() => {
		if (!active) return
		const tick = () => {
			const now = Date.now()
			transport.value = demoTransport(now)
			const next = demoPlace(now)
			setPlace((last) =>
				last.index === next.index && Math.floor(last.position) === Math.floor(next.position)
					? last
					: next,
			)
		}
		tick()
		const timer = setInterval(tick, 250)
		return () => clearInterval(timer)
	}, [active, transport])

	const second = Math.floor(place.position)
	const words = useMemo(() => demoWords(place.index, second), [place.index, second])
	const cover = useMemo<CoverArt>(
		() => ({
			key: `demo:${place.index}`,
			image: null,
			seed: place.index,
			label: DEMO_TRACKS[place.index].artist,
		}),
		[place.index],
	)

	return (
		<Stage {...props} words={words} playing transport={transport} spectrum={null} cover={cover} />
	)
}

/* ---------- drawing ---------- */

function useReduceMotion(): SharedValue<boolean> {
	const calm = useSharedValue(false)
	useEffect(() => {
		const set = (on: boolean) => {
			calm.value = on
		}
		AccessibilityInfo.isReduceMotionEnabled()
			.then(set)
			.catch(() => {})
		const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', set)
		return () => subscription.remove()
	}, [calm])
	return calm
}

/** tells one drag from another by where it has got to */
function dragMark(a: LayerAdjust): string {
	'worklet'
	return `${a.ids.join(',')}|${a.dx}|${a.dy}|${a.scale}|${a.rotate}`
}

interface Scene {
	layers: PreparedLayer[]
	moving: boolean
}

const EMPTY: Scene = { layers: [], moving: false }
const NO_FRAMES = { frames: 0, ms: 0, total: 0, slow: 0, worst: 0, waited: 0 }

function Stage({
	skin,
	width,
	height,
	active = true,
	editing = false,
	adjust,
	onStats,
	onPrepared,
	words,
	playing,
	transport,
	spectrum,
	cover,
}: SkinCanvasProps & Feed) {
	const { scale: fit, offsetX, offsetY } = designTransform(width, height)
	/** the part of the design surface the view shows */
	const area = useMemo(() => {
		const left = fit > 0 ? -offsetX / fit : 0
		const top = fit > 0 ? -offsetY / fit : 0
		return { left, top, right: CANVAS.width - left, bottom: CANVAS.height - top }
	}, [fit, offsetX, offsetY])

	// the background stretches to cover the whole view, however it is shaped
	const bgWidth = Math.max(CANVAS.width, area.right - area.left) + 2
	const bgHeight = Math.max(CANVAS.height, area.bottom - area.top) + 2
	const background = useMemo(
		() => ({ ...backgroundLayer(skin.bg), w: bgWidth, h: bgHeight }),
		[skin.bg, bgWidth, bgHeight],
	)
	const layers = useMemo(() => [background, ...resolveAll(skin.layers)], [background, skin.layers])

	const families = useMemo(
		() => Array.from(new Set(layers.filter((l) => l.type === 'text').map((l) => l.font))),
		[layers],
	)
	const fonts = useSkinFonts(families)

	const small = width < SMALL_WIDTH
	// sharper than three pixels per unit costs memory without being visible
	const wanted = Math.min(PixelRatio.get() * fit * (small ? 0.85 : 1), editing ? 2.25 : 3)
	const scale = useMemo(
		() => pictureScale(layers, wanted, small ? SMALL_PIXEL_BUDGET : PIXEL_BUDGET),
		[layers, wanted, small],
	)

	const calm = useReduceMotion()
	const scene = useSharedValue<Scene>(EMPTY)
	const signals = useSharedValue<FrameSignals>(SILENCE)
	const groove = useSharedValue<DemoSpectrum>(DEMO_SPECTRUM)
	/** the drag that a new skin has already taken in, which must not be applied twice */
	const spent = useSharedValue('')
	const count = useSharedValue(NO_FRAMES)
	const drawCost = useSharedValue(0)

	/* ----- painting ----- */

	const cache = useRef(createPaintCache())
	/** pictures waiting until the drawing thread has let go of them */
	const retiring = useRef(new Map<number, SkImage[]>())
	const ticket = useRef(0)
	const release = useCallback((id: number) => {
		for (const image of retiring.current.get(id) ?? []) image.dispose()
		retiring.current.delete(id)
	}, [])

	const show = useCallback(
		(next: PreparedLayer[], retired: SkImage[], edited: string[]) => {
			const id = ++ticket.current
			retiring.current.set(id, retired)
			runOnUI((list: PreparedLayer[], changed: string[], done: number) => {
				'worklet'
				const drag = adjust ? adjust.value : null
				// a dragged layer that has just been changed in the skin has the drag in it already
				if (drag && drag.ids.some((key) => changed.indexOf(key) >= 0)) spent.value = dragMark(drag)
				// a canvas that has never moved still shows its live parts mid-song
				if (signals.value.t === 0) {
					let first = SILENCE
					let made = DEMO_SPECTRUM
					for (let i = 0; i < (spectrum ? 1 : 90); i++) {
						if (!spectrum) made = demoSpectrum(made, 1 / 60, true)
						first = stepSignals(
							first,
							spectrum ? spectrum.value : made.bands,
							1 / 60,
							transport.value,
							Date.now(),
							calm.value,
						)
					}
					groove.value = made
					signals.value = first
				}
				scene.value = { layers: list, moving: isMoving(list) }
				runOnJS(release)(done)
			})(next, edited, id)
		},
		[adjust, calm, groove, release, scene, signals, spectrum, spent, transport],
	)

	const prepared = useRef(onPrepared)
	useEffect(() => {
		prepared.current = onPrepared
	}, [onPrepared])

	/** the layers as last shown, to tell an edit from a clock tick */
	const onShow = useRef(new Map<string, CanvasLayer>())

	/** the words on show, which a resting canvas keeps */
	const held = useRef<{ words: BoundWords; playing: boolean } | null>(null)
	const merge = !editing && !adjust

	useEffect(() => {
		if (!fonts || !(scale > 0)) return
		if (active || !held.current) held.current = { words, playing }
		const now = held.current
		const started = performance.now()
		try {
			const result = prepareSkin(
				{
					sk: Skia,
					fonts: fonts.provider,
					scale,
					playing: now.playing,
					words: (l) => (l.bind ? now.words[l.bind] : l.text),
					cover,
					hasFont: isFontReady,
					waitingForFonts: fonts.waiting,
					area,
				},
				layers,
				cache.current,
				merge,
			)
			if (!result.changed) {
				// nothing on screen used these
				for (const image of result.retired) image.dispose()
				return
			}
			const edited = layers.filter(
				(l) => onShow.current.has(l.id) && onShow.current.get(l.id) !== l,
			)
			onShow.current = new Map(layers.map((l) => [l.id, l]))
			show(
				result.layers,
				result.retired,
				edited.map((l) => l.id),
			)
			prepared.current?.(Math.round(performance.now() - started))
		} catch (error) {
			// keep what is on screen rather than take the app down
			console.warn('Could not paint the skin', error)
		}
	}, [active, area, cover, fonts, layers, merge, playing, scale, show, words])

	// frees every picture when the canvas goes away
	useEffect(() => {
		const kept = cache.current
		const waiting = retiring.current
		const numbers = ticket
		return () => {
			const id = ++numbers.current
			waiting.set(id, emptyPaintCache(kept))
			runOnUI((done: number) => {
				'worklet'
				scene.value = EMPTY
				runOnJS(release)(done)
			})(id)
		}
	}, [release, scene])

	/* ----- moving ----- */

	// a new skin starts a fresh measurement
	useEffect(() => {
		count.value = NO_FRAMES
		drawCost.value = 0
	}, [skin, count, drawCost])

	const report = useRef(onStats)
	useEffect(() => {
		report.current = onStats
	}, [onStats])
	const sendStats = useCallback((stats: FrameStats) => report.current?.(stats), [])
	const wantsStats = !!onStats
	/** previews move at about 30 frames a second, everything else at no more than 60 */
	const interval = small ? 30 : 14

	const tick = useCallback(
		(frame: FrameInfo) => {
			'worklet'
			const step = frame.timeSincePreviousFrame ?? 16.7
			const c = count.value
			const waited = c.waited + step
			const due = waited >= interval
			const next = {
				frames: c.frames + 1,
				ms: c.ms + step,
				total: c.total + 1,
				slow: c.slow + (step > SLOW_FRAME_MS ? 1 : 0),
				// the first frames after opening are start-up, not playback
				worst: c.total < 30 ? 0 : Math.max(c.worst, step),
				waited: due ? 0 : waited,
			}
			if (next.ms >= 1000) {
				if (wantsStats)
					runOnJS(sendStats)({
						fps: Math.round((next.frames * 1000) / next.ms),
						worst: Math.round(next.worst),
						slowShare: next.slow / next.total,
						draw: Math.round(drawCost.value * 10) / 10,
					})
				next.frames = 0
				next.ms = 0
			}
			count.value = next
			// a skin with nothing live in it is only drawn when it changes
			if (!due || !scene.value.moving) return
			const dt = Math.min(waited, 100) / 1000
			let bands: number[]
			if (spectrum) bands = spectrum.value
			else {
				groove.value = demoSpectrum(groove.value, dt, transport.value.playing)
				bands = groove.value.bands
			}
			signals.value = stepSignals(signals.value, bands, dt, transport.value, Date.now(), calm.value)
		},
		[
			calm,
			count,
			drawCost,
			groove,
			interval,
			scene,
			sendStats,
			signals,
			spectrum,
			transport,
			wantsStats,
		],
	)
	const loop = useFrameCallback(tick, active)
	useEffect(() => {
		loop.setActive(active)
	}, [active, loop])

	const picture = useDerivedValue(() => {
		const list = scene.value.layers
		const now = signals.value
		let drag = adjust ? adjust.value : null
		if (drag && (!drag.ids.length || dragMark(drag) === spent.value)) drag = null
		const started = performance.now()
		const recorded = createPicture((canvas) => {
			canvas.drawColor(Skia.Color(BEHIND))
			canvas.save()
			canvas.translate(offsetX, offsetY)
			canvas.scale(fit, fit)
			drawFrame(Skia, canvas, list, now, drag)
			canvas.restore()
		})
		const cost = performance.now() - started
		if (cost > drawCost.value && now.t > 0.5) drawCost.value = cost
		return recorded
	}, [adjust, fit, offsetX, offsetY])

	return (
		<Canvas style={{ width, height }}>
			<Picture picture={picture} />
		</Canvas>
	)
}

export function SkinCanvas(props: SkinCanvasProps) {
	return props.source === 'demo' ? <DemoCanvas {...props} /> : <LiveCanvas {...props} />
}

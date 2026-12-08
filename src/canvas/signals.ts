/**
 * What the music is doing, as a skin sees it: the numbers a frame is drawn from
 * and the words bound layers show. Also the made-up song 'demo' canvases play.
 * Pure, so it can be checked outside the app.
 */
import type { BindName } from './types'

export const BAND_COUNT = 64

/** what the music is doing right now */
export interface FrameSignals {
	/** seconds the canvas has been moving */
	t: number
	/** loudness from low to high, 0 to 1 */
	bands: number[]
	bass: number
	mid: number
	treble: number
	/** jumps to 1 on each beat and falls away */
	beat: number
	/** set while the bass is still loud from the last beat */
	held: boolean
	/** where the two needle gauges have swung to, smoothed */
	voiceNeedle: number
	bassNeedle: number
	progress: number
	volume: number
	playing: boolean
	/** the listener asked for less motion */
	still: boolean
}

/** where the song is; `at` is when that was true, in milliseconds */
export interface Transport {
	playing: boolean
	/** seconds */
	position: number
	duration: number
	/** 0 to 1 */
	volume: number
	at: number
}

export const SILENCE: FrameSignals = {
	t: 0,
	bands: [],
	bass: 0,
	mid: 0,
	treble: 0,
	beat: 0,
	held: false,
	voiceNeedle: 0,
	bassNeedle: 0,
	progress: 0,
	volume: 0,
	playing: false,
	still: true,
}

/** the average loudness between two shares (0 to 1) of the spectrum */
export function meanBand(bands: number[], from: number, to: number): number {
	'worklet'
	const a = Math.floor(from * bands.length + 1e-6)
	const b = Math.max(a + 1, Math.floor(to * bands.length + 1e-6))
	let sum = 0
	for (let i = a; i < b; i++) sum += bands[i] ?? 0
	return sum / (b - a)
}

/** the signals one frame later */
export function stepSignals(
	previous: FrameSignals,
	bands: number[],
	dt: number,
	transport: Transport,
	now: number,
	still: boolean,
): FrameSignals {
	'worklet'
	const bass = meanBand(bands, 0, 4 / 64)
	let held = previous.held
	let beat = previous.beat
	if (!held && bass > 0.5) {
		held = true
		beat = 1
	}
	if (bass < 0.38) held = false
	beat = Math.max(0, beat - dt * 4)
	// needles close the same share of the gap in the same time at any frame rate
	const swing = 1 - Math.pow(0.78, dt * 60)
	const voice = Math.max(0, Math.min(1, meanBand(bands, 0.5, 0.625) * 1.25))
	const low = Math.max(0, Math.min(1, bass * 1.25))
	const elapsed = transport.playing ? Math.max(0, (now - transport.at) / 1000) : 0
	const seconds = transport.position + elapsed
	return {
		t: previous.t + dt,
		bands,
		bass,
		mid: meanBand(bands, 14 / 64, 30 / 64),
		treble: meanBand(bands, 42 / 64, 60 / 64),
		beat,
		held,
		voiceNeedle: previous.voiceNeedle + (voice - previous.voiceNeedle) * swing,
		bassNeedle: previous.bassNeedle + (low - previous.bassNeedle) * swing,
		progress: transport.duration > 0 ? Math.max(0, Math.min(1, seconds / transport.duration)) : 0,
		volume: transport.volume,
		playing: transport.playing,
		still,
	}
}

/* ---------- the made-up song ---------- */

export interface DemoSpectrum {
	/** seconds of groove played */
	t: number
	bands: number[]
}

export const DEMO_SPECTRUM: DemoSpectrum = { t: 0, bands: [] }

/** a lively 118 bpm groove, one frame on from the last */
export function demoSpectrum(previous: DemoSpectrum, dt: number, playing: boolean): DemoSpectrum {
	'worklet'
	const t = previous.t + dt
	const beat = 60 / 118
	const kick = Math.exp(-(t % beat) * 9)
	const hat = Math.exp(-((t + beat / 2) % (beat / 2)) * 16)
	const frames = dt * 60
	const rise = Math.pow(0.3, frames)
	const fall = Math.pow(0.88, frames)
	const bands: number[] = []
	for (let i = 0; i < 64; i++) {
		const f = i / 63
		const n = 0.5 + 0.5 * Math.sin(t * 3.1 + i * 0.7) * Math.sin(t * 1.7 + i * 1.31)
		let v =
			((1 - f) * 0.5 + 0.16) * (0.35 + 0.65 * n) +
			kick * Math.pow(1 - f, 2.2) * 0.62 +
			(f > 0.55 ? hat * 0.28 * (f - 0.4) : 0) +
			Math.sin(t * 0.9 + i * 0.2) * 0.05
		if (!playing) v = 0
		v = Math.max(0, Math.min(1, v))
		const last = previous.bands[i] ?? 0
		const keep = v > last ? rise : fall
		bands.push(v * (1 - keep) + last * keep)
	}
	return { t, bands }
}

export interface DemoTrack {
	title: string
	artist: string
	/** seconds */
	duration: number
}

/** example songs; none of them exist */
export const DEMO_TRACKS: DemoTrack[] = [
	{ title: 'Aerial Bloom', artist: 'Glasshouse', duration: 214 },
	{ title: 'Cobalt Tides', artist: 'Nara Vale', duration: 187 },
	{ title: 'Ember Script', artist: 'The Lantern Club', duration: 242 },
	{ title: 'Static Orchard', artist: 'Kei & the Moths', duration: 201 },
	{ title: 'Paper Satellites', artist: 'Lumen Drive', duration: 228 },
]

export const DEMO_VOLUME = 0.72
const DEMO_START_AT = 61
const DEMO_OPENED = Date.now()

/** where the demo is; every demo canvas agrees, because it only depends on the clock */
export function demoPlace(now: number, opened: number = DEMO_OPENED) {
	const whole = DEMO_TRACKS.reduce((sum, t) => sum + t.duration, 0)
	let left = (DEMO_START_AT + Math.max(0, now - opened) / 1000) % whole
	let index = 0
	while (left >= DEMO_TRACKS[index].duration) {
		left -= DEMO_TRACKS[index].duration
		index++
	}
	return { index, position: left, duration: DEMO_TRACKS[index].duration }
}

/* ---------- the words ---------- */

export type BoundWords = Record<Exclude<BindName, ''>, string>

export const clock = (seconds: number) => {
	const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * The words for a song and those after it. `upcoming` holds the titles of the
 * next four songs, '' where the queue has run out.
 */
export function boundWords(
	title: string,
	artist: string,
	position: number,
	duration: number,
	upcoming: string[],
): BoundWords {
	return {
		title,
		artist,
		time: clock(position),
		left: `-${clock(duration - position)}`,
		next: upcoming[0] ?? '',
		next2: upcoming[1] ?? '',
		next3: upcoming[2] ?? '',
		next4: upcoming[3] ?? '',
	}
}

/** titles of the four songs after `index`, going round when the queue repeats */
export function upcomingTitles(
	queue: { title: string }[],
	index: number,
	wraps: boolean,
): string[] {
	return [1, 2, 3, 4].map((step) => {
		if (index < 0 || queue.length === 0) return ''
		const at = index + step
		if (at < queue.length) return queue[at].title
		return wraps ? queue[at % queue.length].title : ''
	})
}

export function demoWords(index: number, position: number): BoundWords {
	const track = DEMO_TRACKS[index]
	return boundWords(
		track.title,
		track.artist,
		position,
		track.duration,
		upcomingTitles(DEMO_TRACKS, index, true),
	)
}

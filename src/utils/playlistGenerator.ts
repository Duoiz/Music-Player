import type {
	Track,
	PlaylistSongMetadata,
	PlaylistMood,
	EnergyCurve,
	PlaylistGenerationConfig,
	GeneratedPlaylistResult,
} from '../types'
import { dedupeTracks } from './dedupe'

/**
 * The smart mix maker. It runs entirely on the phone: it estimates each song's
 * energy and mood from its genre and wording, keeps the songs that fit the
 * requested mood, and orders them to follow the chosen energy shape.
 */

type Mood = Exclude<PlaylistMood, 'all'>

interface Signal {
	pattern: RegExp
	/** absolute energy for genres, change in energy for wording */
	energy: number
	moods: Mood[]
}

// The first matching genre wins, so specific styles come before broad ones.
const GENRES: Signal[] = [
	{ pattern: /ambient|sleep|meditation|new ?age/, energy: 2, moods: ['chill', 'night'] },
	{ pattern: /lo-?fi|chill ?hop|downtempo|chillout/, energy: 3, moods: ['chill', 'study', 'night'] },
	{ pattern: /classical|orchestra|piano|baroque/, energy: 3, moods: ['study', 'chill'] },
	{ pattern: /soundtrack|score|instrumental/, energy: 4, moods: ['study'] },
	{ pattern: /jazz|bossa|blues/, energy: 4, moods: ['chill', 'study', 'night'] },
	{ pattern: /acoustic|folk|singer.?songwriter|ballad/, energy: 4, moods: ['chill'] },
	{ pattern: /r ?& ?b|\brnb\b|soul/, energy: 5, moods: ['chill', 'night'] },
	{ pattern: /phonk|drill|hardstyle|hardcore/, energy: 9, moods: ['workout', 'hype'] },
	{ pattern: /metal|punk/, energy: 9, moods: ['workout', 'hype'] },
	{ pattern: /edm|electro|house|techno|trance|dance|dubstep|drum ?(and|&|n) ?bass|\bdnb\b/, energy: 8, moods: ['party', 'hype', 'workout'] },
	{ pattern: /reggaeton|latin|disco|funk|afro ?beats?/, energy: 7, moods: ['party'] },
	{ pattern: /hip.?hop|\brap\b|trap/, energy: 7, moods: ['workout', 'hype'] },
	{ pattern: /rock|grunge/, energy: 7, moods: ['workout'] },
	{ pattern: /indie|alternative/, energy: 6, moods: [] },
	{ pattern: /\bpop\b|k-?pop|j-?pop|opm/, energy: 6, moods: ['party'] },
]

// Only words that say something about the sound; everyday title words
// ("work", "star", "hard") mislabelled songs and are deliberately absent.
const WORDING: Signal[] = [
	{ pattern: /\b(lo-?fi|ambient|meditation|lullaby|relax(ing)?|calm|sleep)\b/, energy: -2.5, moods: ['chill', 'night'] },
	{ pattern: /\b(acoustic|piano (version|cover)|unplugged|stripped|ballad)\b/, energy: -2, moods: ['chill'] },
	{ pattern: /\bslowed\b/, energy: -2, moods: ['chill', 'night'] },
	{ pattern: /\b(study|focus|instrumental|beats to)\b/, energy: -1, moods: ['study'] },
	{ pattern: /\b(night|midnight|moonlight|late ?night|3 ?am|2 ?am)\b/, energy: -1, moods: ['night'] },
	{ pattern: /\b(workout|gym|phonk|hardstyle|drill|rage|beast mode)\b/, energy: 3, moods: ['workout', 'hype'] },
	{ pattern: /\b(nightcore|sped ?up)\b/, energy: 2, moods: ['hype'] },
	{ pattern: /\b(remix|club (mix|edit)|party|dance|edm|dj)\b/, energy: 1.5, moods: ['party'] },
	{ pattern: /\b(hype|anthem|bounce)\b/, energy: 1.5, moods: ['hype'] },
]

const NEUTRAL_ENERGY = 5

/**
 * Estimates mood and energy from what is known about a song. Songs with no
 * clues get no mood at all rather than a made-up one.
 */
export function inferHeuristicMetadata(track: Track): PlaylistSongMetadata {
	const genreText = (track.genre ?? '').toLowerCase()
	const words = `${track.title} ${track.artist} ${track.album ?? ''}`.toLowerCase()
	const moods = new Set<string>()

	const genre = genreText ? GENRES.find((g) => g.pattern.test(genreText)) : undefined
	let energy = genre?.energy ?? NEUTRAL_ENERGY
	genre?.moods.forEach((m) => moods.add(m))

	for (const signal of WORDING) {
		if (!signal.pattern.test(words)) continue
		energy += signal.energy
		signal.moods.forEach((m) => moods.add(m))
	}

	// very long tracks lean gentle, very short ones lean urgent
	if (track.duration > 420) energy -= 0.5
	else if (track.duration > 0 && track.duration < 140) energy += 0.5

	energy = Math.max(1, Math.min(10, Math.round(energy)))
	// "remix" of a ballad shouldn't land in both calm and loud mixes
	if (energy >= 6) ['chill', 'night'].forEach((m) => moods.delete(m))
	if (energy <= 4) ['workout', 'hype', 'party'].forEach((m) => moods.delete(m))

	return {
		id: track.id,
		tags: Array.from(moods),
		energy,
		durationSec: track.duration || 180,
		addedAt: new Date().toISOString(),
		playCount: 0,
		userCustomized: false,
	}
}

/**
 * The details used for mixing: the listener's own tags when they set them,
 * otherwise a fresh estimate, always with the saved play history.
 */
export function effectiveMetadata(track: Track, saved?: PlaylistSongMetadata): PlaylistSongMetadata {
	if (saved?.userCustomized) return saved
	const estimate = inferHeuristicMetadata(track)
	return saved
		? { ...estimate, playCount: saved.playCount, lastPlayedAt: saved.lastPlayedAt, addedAt: saved.addedAt }
		: estimate
}

const ENERGY_WINDOWS: Record<PlaylistMood, [number, number]> = {
	chill: [1, 4],
	night: [1, 5],
	study: [2, 6],
	party: [6, 9],
	workout: [7, 10],
	hype: [7, 10],
	all: [2, 9],
}

/** A fit of this or better counts as clearly matching the mood. */
const CLEAR_FIT = 0.6

/** 0 (wrong for this mood) to 1 (tagged for it). */
export function moodFit(meta: PlaylistSongMetadata, mood: PlaylistMood): number {
	if (mood === 'all') return 1
	const [low, high] = ENERGY_WINDOWS[mood]
	const distance = meta.energy < low ? low - meta.energy : meta.energy > high ? meta.energy - high : 0
	if (meta.tags.includes(mood)) return distance > 2 ? CLEAR_FIT : 1
	// unlabelled songs of the right energy are fair, but never "clear" matches
	if (meta.tags.length === 0) return distance === 0 ? 0.45 : Math.max(0, 0.45 - distance * 0.2)
	return distance === 0 ? CLEAR_FIT : Math.max(0, 0.4 - distance * 0.2)
}

/**
 * Between 0.35 and 1: songs heard recently or very often are less likely to be
 * chosen again, without ever being ruled out.
 */
export function calculateAntiStalenessWeight(meta: PlaylistSongMetadata, now: number): number {
	if (!meta.lastPlayedAt) return 1
	const days = Math.max(0, (now - new Date(meta.lastPlayedAt).getTime()) / 86_400_000)
	const recency = Math.min(1, days / 14)
	const familiarity = 1 / (1 + (meta.playCount || 0) * 0.15)
	return 0.35 + 0.65 * recency * familiarity
}

/** Shape of each curve from 0 (bottom of the mood's energy range) to 1 (top). */
function curveShape(curve: EnergyCurve, progress: number, slot: number): number {
	switch (curve) {
		case 'ramp-up':
			// climb to a peak, then a short breather
			return progress < 0.85 ? 0.1 + (progress / 0.85) * 0.9 : 1 - ((progress - 0.85) / 0.15) * 0.4
		case 'chill-down':
			return 0.8 - progress * 0.8
		case 'rollercoaster':
			return 0.5 + Math.sin(progress * Math.PI * 3.5) * 0.5
		case 'steady':
			return 0.5 + Math.sin(slot * 1.3) * 0.06
		case 'smart-shuffle':
		default:
			return ((slot * 7) % 5) / 4
	}
}

/** Target energy (1-10) for each position, kept inside what the mood sounds like. */
export function generateEnergyCurveTargets(curve: EnergyCurve, count: number, mood: PlaylistMood = 'all'): number[] {
	if (count <= 0) return []
	const [low, high] = ENERGY_WINDOWS[mood]
	return Array.from({ length: count }, (_, i) => {
		const progress = count === 1 ? 0.5 : i / (count - 1)
		return Math.round((low + curveShape(curve, progress, i) * (high - low)) * 10) / 10
	})
}

export interface Candidate {
	track: Track
	meta: PlaylistSongMetadata
	fit: number
}

/**
 * Songs that clearly suit the mood, topped up with the closest of the rest only
 * when there aren't enough. Songs that don't suit it at all stay out.
 */
export function filterSongPool(
	pool: Track[],
	metadataMap: Record<string, PlaylistSongMetadata>,
	config: PlaylistGenerationConfig
): { candidates: Candidate[]; clearMatches: number } {
	const scored = dedupeTracks(pool).unique.map((track) => {
		const meta = effectiveMetadata(track, metadataMap[track.id])
		return { track, meta, fit: moodFit(meta, config.mood) }
	})
	const clear = scored.filter((c) => c.fit >= CLEAR_FIT)
	if (clear.length >= config.targetCount) return { candidates: clear, clearMatches: clear.length }

	const close = scored
		.filter((c) => c.fit > 0 && c.fit < CLEAR_FIT)
		.sort((a, b) => b.fit - a.fit)
		.slice(0, config.targetCount - clear.length)
	return { candidates: [...clear, ...close], clearMatches: clear.length }
}

/** How many of the best options each position chooses between. */
const CHOICES = 5

/**
 * Orders candidates along the energy curve, favouring close energy, good mood
 * fit and songs not heard lately, and spacing out each artist.
 */
export function sequenceByEnergyCurve(
	candidates: Candidate[],
	curve: EnergyCurve,
	count: number,
	mood: PlaylistMood = 'all',
	now: number = Date.now(),
	random: () => number = Math.random
): { tracks: Track[]; slotEnergies: number[] } {
	const available = [...candidates]
	const tracks: Track[] = []
	const slotEnergies: number[] = []
	const targets = generateEnergyCurveTargets(curve, Math.min(count, available.length), mood)
	const recentArtists: string[] = []

	for (const target of targets) {
		const ranked = available
			.map((item) => {
				const gap = item.meta.energy - target
				const closeness = Math.exp(-(gap * gap) / 3)
				const artist = item.track.artist.toLowerCase()
				const repeat = recentArtists[0] === artist ? 0.1 : recentArtists[1] === artist ? 0.4 : 1
				const weight =
					(closeness + 0.001) * item.fit * item.fit * calculateAntiStalenessWeight(item.meta, now) * repeat
				return { item, weight }
			})
			.sort((a, b) => b.weight - a.weight)
			.slice(0, CHOICES)
		if (ranked.length === 0) break

		let roll = random() * ranked.reduce((sum, r) => sum + r.weight, 0)
		const chosen = (ranked.find((r) => (roll -= r.weight) <= 0) ?? ranked[0]).item

		tracks.push(chosen.track)
		slotEnergies.push(chosen.meta.energy)
		recentArtists.unshift(chosen.track.artist.toLowerCase())
		recentArtists.length = Math.min(recentArtists.length, 2)
		available.splice(available.indexOf(chosen), 1)
	}

	return { tracks, slotEnergies }
}

export const MOOD_NAMES: Record<PlaylistMood, string> = {
	chill: 'Chill Out',
	workout: 'Workout',
	study: 'Deep Focus',
	hype: 'High Energy',
	party: 'Party',
	night: 'Late Night',
	all: 'Everything',
}

export const CURVE_NAMES: Record<EnergyCurve, string> = {
	'ramp-up': 'Build up',
	steady: 'Steady',
	'chill-down': 'Wind down',
	rollercoaster: 'Waves',
	'smart-shuffle': 'Varied',
}

export function generatePlaylistName(config: PlaylistGenerationConfig): string {
	return `${MOOD_NAMES[config.mood] ?? 'Smart Mix'} · ${CURVE_NAMES[config.energyCurve] ?? 'Mix'}`
}

function explain(config: PlaylistGenerationConfig, made: number, clear: number): string | undefined {
	const mood = MOOD_NAMES[config.mood]
	if (made === 0) return `No songs sound like ${mood} yet. Tag a few songs or pick another mood.`
	const filled = made - Math.min(clear, made)
	if (filled > 0) {
		return `${Math.min(clear, made)} clear ${mood} matches; added ${filled} close ones.`
	}
	if (made < config.targetCount) return `Only ${made} songs were available.`
	return undefined
}

/** Builds a playlist from a pool of songs. */
export function generateAutoPlaylist(
	pool: Track[],
	metadataMap: Record<string, PlaylistSongMetadata>,
	config: PlaylistGenerationConfig,
	now: number = Date.now(),
	random: () => number = Math.random
): GeneratedPlaylistResult {
	const { candidates, clearMatches } = filterSongPool(pool, metadataMap, config)
	const { tracks, slotEnergies } = sequenceByEnergyCurve(
		candidates,
		config.energyCurve,
		config.targetCount,
		config.mood,
		now,
		random
	)

	return {
		name: generatePlaylistName(config),
		tracks,
		slotEnergies,
		totalDurationSec: tracks.reduce((total, t) => total + (t.duration || 180), 0),
		config,
		note: explain(config, tracks.length, clearMatches),
	}
}

/**
 * The one gate every canvas skin passes through when it is read from storage or
 * from someone else: unknown values fall back, sizes are capped, ids are unique.
 */
import {
	ACTIONS,
	BINDS,
	BLENDS,
	FONTS,
	LAYER_DEFAULTS,
	LAYER_TYPES,
	LIMITS,
	MATERIALS,
	METERS,
	REACTS,
	REPEATS,
	SHAPES,
	SOURCES,
	SYMMETRIES,
	TIPS,
	WARPS,
	type CanvasLayer,
	type CanvasSkin,
	type SkinKit,
	type Stroke,
} from './types'

const values = (list: readonly (readonly [string, string])[]) => list.map(([v]) => v)

const CHOICES: Partial<Record<keyof CanvasLayer, readonly string[]>> = {
	type: values(LAYER_TYPES),
	shape: values(SHAPES),
	warp: values(WARPS),
	mat: values(MATERIALS),
	meter: values(METERS),
	blend: values(BLENDS),
	action: values(ACTIONS),
	react: values(REACTS),
	source: values(SOURCES),
	bind: values(BINDS),
	repeat: values(REPEATS),
	sym: values(SYMMETRIES),
	tip: values(TIPS),
	font: FONTS,
}

export const RANGES: Partial<Record<keyof CanvasLayer, readonly [number, number]>> = {
	x: [-300, 660],
	y: [-300, 1060],
	w: [2, 900],
	h: [2, 900],
	r: [-360, 360],
	o: [0, 1],
	sides: [3, 64],
	inner: [0, 1],
	corner: [0, 450],
	seed: [0, 9999],
	warpAmt: [0, 1],
	warpN: [1, 60],
	angle: [0, 360],
	tex: [0.3, 4],
	strokeW: [0, 30],
	bevel: [0, 1],
	gloss: [0, 1],
	inset: [0, 1],
	glow: [0, 1],
	shadow: [0, 1],
	copies: [1, 72],
	spread: [0, 400],
	stepX: [-200, 200],
	stepY: [-200, 200],
	size: [6, 140],
	weight: [100, 900],
	spacing: [-6, 30],
	arc: [-360, 360],
	count: [3, 80],
	brush: [1, 60],
	amt: [-1, 1],
}

const COLOURS = ['c1', 'c2', 'strokeC', 'glowC', 'm1', 'm2']
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

export const newLayerId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

function cleanValue(key: keyof CanvasLayer, value: unknown): unknown {
	const fallback = LAYER_DEFAULTS[key]
	const choices = CHOICES[key]
	if (choices) return typeof value === 'string' && choices.includes(value) ? value : fallback
	const range = RANGES[key]
	if (range)
		return typeof value === 'number' && Number.isFinite(value)
			? Math.max(range[0], Math.min(range[1], value))
			: fallback
	if (COLOURS.includes(key)) return typeof value === 'string' && HEX.test(value) ? value : fallback
	if (typeof fallback === 'boolean') return value === true
	if (typeof fallback === 'string')
		return typeof value === 'string' ? value.slice(0, key === 'text' ? 160 : 48) : fallback
	return fallback
}

function cleanStrokes(value: unknown, budget: { left: number }): Stroke[] {
	if (!Array.isArray(value)) return []
	const out: Stroke[] = []
	for (const stroke of value.slice(0, 200)) {
		if (!Array.isArray(stroke) || budget.left <= 0) continue
		const points = stroke
			.slice(0, Math.min(600, budget.left))
			.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
			.map((p): [number, number] => [
				Math.max(-1200, Math.min(1200, p[0])),
				Math.max(-1200, Math.min(1200, p[1])),
			])
		if (points.length) {
			budget.left -= points.length
			out.push(points)
		}
	}
	return out
}

/** keeps only the properties given, each made safe */
function cleanPartial(value: unknown, budget: { left: number }): Partial<CanvasLayer> {
	const out: Record<string, unknown> = {}
	if (isRecord(value))
		for (const key of Object.keys(LAYER_DEFAULTS) as (keyof CanvasLayer)[]) {
			if (!(key in value)) continue
			out[key] = key === 'strokes' ? cleanStrokes(value[key], budget) : cleanValue(key, value[key])
		}
	return out as Partial<CanvasLayer>
}

const colour = (v: unknown, fallback: string) => (typeof v === 'string' && HEX.test(v) ? v : fallback)

function cleanKit(value: unknown, budget: { left: number }): SkinKit | undefined {
	if (!isRecord(value)) return undefined
	return {
		font: (FONTS as readonly string[]).includes(value.font as string) ? (value.font as string) : 'Roboto',
		ink: colour(value.ink, '#ffffff'),
		ink2: colour(value.ink2, '#9aa6bf'),
		accent: colour(value.accent, '#38E1FF'),
		card: cleanPartial(value.card, budget),
		bar: cleanPartial(value.bar, budget),
	}
}

/** throws when the value is not a skin at all */
export function sanitizeSkin(value: unknown): CanvasSkin {
	if (!isRecord(value) || !Array.isArray(value.layers)) throw new Error('That is not a skin: it has no layers.')
	const budget = { left: LIMITS.points }
	const seen = new Set<string>()
	const layers = value.layers
		.slice(0, LIMITS.layers)
		.filter(isRecord)
		.map((raw) => {
			const layer = cleanPartial(raw, budget)
			let id = typeof raw.id === 'string' && /^[a-z0-9_-]{1,32}$/i.test(raw.id) ? raw.id : newLayerId()
			while (seen.has(id) || id === 'bg') id = newLayerId()
			seen.add(id)
			return { ...layer, id }
		})
	const name = typeof value.name === 'string' && value.name.trim() ? value.name.slice(0, LIMITS.nameLength) : 'My skin'
	const kit = cleanKit(value.kit, budget)
	return { name, bg: cleanPartial(value.bg, budget), layers, ...(kit ? { kit } : {}) }
}

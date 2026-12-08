/**
 * What the walkthrough teaches: the steps, their words, and the exact skin at
 * every step. Everything is worked out from the ready 'hifi' skin, so a resumed
 * lesson looks the same as an unbroken one and the last stage equals the ready
 * skin.
 */
import { readySkin } from '../../../canvas/library'
import { sanitizeSkin } from '../../../canvas/sanitize'
import { resolveLayer, type CanvasLayer, type CanvasSkin } from '../../../canvas/types'
import type { BubbleId, OfferedTile } from '../../../stores/guideStore'

export const FINAL_NAME = 'Walnut hi-fi'
const DRAFT_NAME = 'My first skin'

export const GROUP = {
	cabinet: 'Cabinet',
	gauges: 'Gauges',
	readout: 'Green readout',
	seek: 'Seek bar',
	twin: 'Twin knobs',
	volume: 'Volume knob',
	toggles: 'Toggles',
	keys: 'Piano keys',
	plate: 'Title plate',
	back: 'Back button',
} as const

/** names given to parts while they still wait for a change, so a tile can aim at just those */
const PLAIN_CASE = 'Case'
const STILL_MARK = 'Knob pointer'
const MUTE_PLAY = 'Play key'

/** how far below their place the gauges first land, in design units */
const GAUGE_DROP = 290
/** how small the volume knob starts */
const KNOB_SHRINK = 0.65

export type StepId =
	| 'start'
	| 'cabinet'
	| 'walnut'
	| 'gauges'
	| 'drag'
	| 'screen'
	| 'knobs'
	| 'pinch'
	| 'motion'
	| 'keys'
	| 'job'
	| 'test'
	| 'save'

/** the part of a step being asked for right now */
export type Phase =
	| 'wait'
	| 'intro'
	| 'close'
	| 'pick'
	| 'open'
	| 'tile'
	| 'drag'
	| 'pinch'
	| 'enter'
	| 'play'
	| 'exit'

export interface Step {
	id: StepId
	kind: 'start' | 'tile' | 'drag' | 'pinch' | 'test' | 'save'
	title: string
	praise: string
	/** the bubble to open and the tile to tap inside it */
	bubble?: BubbleId
	tile?: { value: string; label: string }
	/** the group holding the part to touch on the canvas */
	pick?: string
	say: Partial<Record<Phase, string>>
}

export const STEPS: Step[] = [
	{
		id: 'start',
		kind: 'start',
		title: 'Build your first skin',
		praise: 'Here we go!',
		say: {
			intro:
				'You will make Walnut hi-fi, one part at a time. I point at every move. You can leave at any time and carry on later.',
		},
	},
	{
		id: 'cabinet',
		kind: 'tile',
		bubble: 'add',
		tile: { value: 'guide-cabinet', label: 'Cabinet' },
		title: 'Start with the box',
		praise: 'Your box is in!',
		say: { open: 'Tap the Add bubble.', tile: 'Tap “Cabinet” to put it on the screen.' },
	},
	{
		id: 'walnut',
		kind: 'tile',
		bubble: 'paint',
		tile: { value: 'guide-walnut', label: 'Walnut wood' },
		pick: GROUP.cabinet,
		title: 'Make it walnut',
		praise: 'Warm, rich walnut!',
		say: {
			pick: 'It looks grey and dull. Tap the box to pick it up.',
			open: 'Now tap the Paint bubble.',
			tile: 'Tap “Walnut wood”.',
		},
	},
	{
		id: 'gauges',
		kind: 'tile',
		bubble: 'add',
		tile: { value: 'guide-gauges', label: 'Needle gauges' },
		title: 'Add the needles',
		praise: 'Needles on board!',
		say: { open: 'Tap the Add bubble.', tile: 'Tap “Needle gauges”.' },
	},
	{
		id: 'drag',
		kind: 'drag',
		pick: GROUP.gauges,
		title: 'Move them into place',
		praise: 'Snapped into place!',
		say: {
			drag: 'They landed too low. Hold the gauges, slide them up to the dotted frame, and let go.',
		},
	},
	{
		id: 'screen',
		kind: 'tile',
		bubble: 'add',
		tile: { value: 'guide-screen', label: 'Screen and seek bar' },
		title: 'Add a screen',
		praise: 'It can show your song!',
		say: { open: 'Tap the Add bubble.', tile: 'Tap “Screen and seek bar”.' },
	},
	{
		id: 'knobs',
		kind: 'tile',
		bubble: 'add',
		tile: { value: 'guide-knobs', label: 'Knobs' },
		title: 'Fit the knobs',
		praise: 'Knobs fitted!',
		say: { open: 'Tap the Add bubble.', tile: 'Tap “Knobs”.' },
	},
	{
		id: 'pinch',
		kind: 'pinch',
		pick: GROUP.volume,
		title: 'Grow the volume knob',
		praise: 'Now that is a knob!',
		say: {
			pick: 'The middle knob is too small. Tap it to pick it up.',
			pinch: 'Put one finger on each side of the knob, spread them apart, then let go.',
		},
	},
	{
		id: 'motion',
		kind: 'tile',
		bubble: 'motion',
		tile: { value: 'guide-turn', label: 'Turn to the music' },
		pick: GROUP.twin,
		title: 'Bring the knobs alive',
		praise: 'They dance!',
		say: {
			pick: 'Tap the small knob on the left.',
			open: 'Now tap the Motion bubble.',
			tile: 'Tap “Turn to the music”.',
		},
	},
	{
		id: 'keys',
		kind: 'tile',
		bubble: 'add',
		tile: { value: 'guide-keys', label: 'Keys and switches' },
		title: 'Add the keys',
		praise: 'That is a real stereo!',
		say: { open: 'Tap the Add bubble.', tile: 'Tap “Keys and switches”.' },
	},
	{
		id: 'job',
		kind: 'tile',
		bubble: 'motion',
		tile: { value: 'guide-play', label: 'Play and pause' },
		pick: GROUP.keys,
		title: 'Give a key its job',
		praise: 'That key plays music now!',
		say: {
			pick: 'The middle key does nothing yet. Tap it.',
			open: 'Tap the Motion bubble. A part gets its job there too.',
			tile: 'Tap “Play and pause”.',
		},
	},
	{
		id: 'test',
		kind: 'test',
		pick: GROUP.keys,
		title: 'Try it for real',
		praise: 'Your buttons work!',
		say: {
			enter: 'Tap the Test bubble.',
			play: 'Press the middle key to play or pause.',
			exit: 'It works! Tap the Test bubble again to go back.',
		},
	},
	{
		id: 'save',
		kind: 'save',
		bubble: 'save',
		tile: { value: 'guide-name', label: `Save as “${FINAL_NAME}”` },
		title: 'Name it and keep it',
		praise: 'Saved!',
		say: { open: 'Last move. Tap the Save bubble.', tile: `Tap “Save as ${FINAL_NAME}”.` },
	},
]

export const LAST_STEP = STEPS.length - 1

const stepOf = (id: StepId) => STEPS.findIndex((s) => s.id === id)

/** the finished skin the lesson ends on; null when the ready skin is missing */
export function targetSkin(): CanvasSkin | null {
	const ready = readySkin('hifi')
	if (!ready) return null
	const raw = {
		...ready.skin,
		name: FINAL_NAME,
		// fixed ids, so every rebuild holds the same parts
		layers: ready.skin.layers.map((l, i) => ({ ...l, id: l.id ?? `hifi-${i + 1}` })),
	}
	return sanitizeSkin(JSON.parse(JSON.stringify(raw)))
}

type Patch = Partial<CanvasLayer>

const isWood = (l: Patch) => l.group === GROUP.cabinet && l.mat === 'wood'
const isTurner = (l: Patch) => l.group === GROUP.twin && !!l.react
const isPlayKey = (l: Patch) => l.group === GROUP.keys && l.action === 'play'

/** the biggest plain shape among these, which is the one a finger aims for */
export function biggestShape(layers: Patch[]): CanvasLayer | null {
	let best: CanvasLayer | null = null
	for (const partial of layers) {
		const l = resolveLayer(partial)
		if (l.type !== 'shape') continue
		if (!best || l.w * l.h > best.w * best.h) best = l
	}
	return best
}

function shrink(l: Patch, centre: { x: number; y: number }): Patch {
	const full = resolveLayer(l)
	return {
		...l,
		x: centre.x + (full.x - centre.x) * KNOB_SHRINK,
		y: centre.y + (full.y - centre.y) * KNOB_SHRINK,
		// a drawing's lines scale with its box, so its brush stays as it is
		w: full.w * KNOB_SHRINK,
		h: full.h * KNOB_SHRINK,
		size: Math.max(6, full.size * KNOB_SHRINK),
		corner: full.corner * KNOB_SHRINK,
	}
}

/** the skin as it should be when step `index` begins; one past the last step is the finished skin */
export function stageAt(target: CanvasSkin, index: number): CanvasSkin {
	if (index > LAST_STEP) return target
	const done = (id: StepId) => index > stepOf(id)

	const groups = new Set<string>()
	const include = (id: StepId, ...names: string[]) => {
		if (done(id)) names.forEach((n) => groups.add(n))
	}
	include('cabinet', GROUP.cabinet)
	include('gauges', GROUP.gauges)
	include('screen', GROUP.readout, GROUP.seek)
	include('knobs', GROUP.twin, GROUP.volume)
	include('keys', GROUP.keys, GROUP.toggles, GROUP.plate, GROUP.back)

	const knob = biggestShape(target.layers.filter((l) => l.group === GROUP.volume))

	const layers = target.layers
		.filter((l) => groups.has(l.group ?? ''))
		.map((layer) => {
			let l = layer
			if (!done('walnut') && isWood(l))
				l = { ...l, name: PLAIN_CASE, mat: 'color', c1: '#80858f', bevel: 0.25 }
			if (!done('drag') && l.group === GROUP.gauges) l = { ...l, y: resolveLayer(l).y + GAUGE_DROP }
			if (!done('pinch') && knob && l.group === GROUP.volume) l = shrink(l, knob)
			if (!done('motion') && isTurner(l)) l = { ...l, name: STILL_MARK, react: '' }
			if (!done('job') && isPlayKey(layer)) l = { ...l, name: MUTE_PLAY, action: '' }
			return l
		})

	return { ...target, name: DRAFT_NAME, layers }
}

/** the one tile the Studio should offer during step `index` */
export function offerFor(
	target: CanvasSkin,
	index: number,
): { bubble: BubbleId; tiles: OfferedTile[] } | null {
	const step = STEPS[index]
	if (!step?.bubble || !step.tile) return null
	const tile: OfferedTile = { ...step.tile }

	if (step.id === 'walnut') {
		const wood = target.layers.find(isWood)
		if (wood) {
			const { mat, c1, c2, angle, bevel, shadow } = resolveLayer(wood)
			tile.patch = { to: [PLAIN_CASE], change: { mat, c1, c2, angle, bevel, shadow } }
		}
	} else if (step.id === 'motion') {
		tile.patch = { to: [STILL_MARK], change: { react: 'turn', source: 'bass', amt: 0.35 } }
	} else if (step.id === 'job') {
		tile.patch = { to: [MUTE_PLAY], change: { action: 'play' } }
	} else if (step.kind === 'tile') {
		// the parts that are new once this step is done
		const have = new Set(stageAt(target, index).layers.map((l) => l.id))
		tile.add = stageAt(target, index + 1).layers.filter((l) => !have.has(l.id))
	}

	return { bubble: step.bubble, tiles: [tile] }
}

/** the layers a step is about, taken from the stage on screen */
export function focusOf(step: Step, stage: CanvasSkin): Patch[] {
	const group = stage.layers.filter((l) => l.group === step.pick)
	if (step.id === 'drag') return group
	if (step.id === 'walnut') {
		// the middle of the box: plenty of room, and nothing else is there yet
		const box = biggestShape(group)
		return box ? [{ ...box, w: box.w * 0.65, h: box.h * 0.28, repeat: '' }] : group
	}
	if (step.id === 'job' || step.id === 'test') {
		const key = biggestShape(group.filter((l) => l.name === MUTE_PLAY || l.action === 'play'))
		return key ? [{ ...key, repeat: '' }] : group
	}
	const main = biggestShape(group)
	return main ? [{ ...main, repeat: '' }] : group
}

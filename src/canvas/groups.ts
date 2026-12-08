/**
 * Ready groups: covers, buttons, volume and seek controls built from ordinary
 * layers, coloured to suit the skin they are added to. Once added they are
 * plain layers, so every piece of them can be changed.
 */
import { darken, lighten } from './color'
import { newLayerId } from './sanitize'
import {
	BINDS,
	FONTS,
	SHAPES,
	type BindName,
	type CanvasLayer,
	type CanvasSkin,
	type ShapeName,
	type Stroke,
} from './types'

export const SHELVES = ['Covers', 'Play buttons', 'Volume', 'Seek bars', 'Panels'] as const
export type Shelf = (typeof SHELVES)[number]

export interface GroupDef {
	id: string
	name: string
	shelf: Shelf
}

type Part = Partial<CanvasLayer>

/* ---------- colours and lettering taken from the skin ---------- */

interface Look {
	accent: string
	/** a paler accent, for second tones */
	light: string
	ink: string
	ink2: string
	card: string
	font: string
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const colour = (value: unknown, fallback: string) => (typeof value === 'string' && HEX.test(value) ? value : fallback)

/** a skin without a kit gets the blank page's colours */
function lookOf(skin: CanvasSkin): Look {
	const kit = skin.kit
	const accent = colour(kit?.accent, '#38e1ff')
	return {
		accent,
		light: lighten(accent, 0.38),
		ink: colour(kit?.ink, '#ffffff'),
		ink2: colour(kit?.ink2, '#9aa6bf'),
		card: colour(kit?.card?.c1, '#1d2639'),
		font: kit && (FONTS as readonly string[]).includes(kit.font) ? kit.font : 'Roboto',
	}
}

/** some faces run small or large; this evens them out */
const FONT_SCALE: Record<string, number> = { VT323: 1.25, 'Pirata One': 1.14 }
const sized = (look: Look, px: number) => Math.round(px * (FONT_SCALE[look.font] ?? 1))

/* ---------- the parts groups are made of ---------- */

const labelOf = (list: readonly (readonly [string, string])[], value: string) =>
	list.find(([v]) => v === value)?.[1] ?? value

const shape = (kind: ShapeName, x: number, y: number, w: number, h: number, more: Part = {}): Part => ({
	type: 'shape',
	name: labelOf(SHAPES, kind),
	shape: kind,
	x,
	y,
	w,
	h,
	...more,
})

const sign = (kind: ShapeName, x: number, y: number, size: number, c1: string, more: Part = {}): Part =>
	shape(kind, x, y, size, size, { mat: 'color', c1, ...more })

const text = (words: string, x: number, y: number, more: Part = {}): Part => ({
	type: 'text',
	name: more.bind ? labelOf(BINDS, more.bind) : words.slice(0, 18),
	text: words,
	x,
	y,
	w: 300,
	h: 40,
	mat: 'color',
	c1: '#ffffff',
	...more,
})

/** words in the skin's own lettering */
const words = (look: Look, said: string, x: number, y: number, more: Part = {}): Part =>
	text(said, x, y, { font: look.font, c1: look.ink, shadow: 0.35, ...more })

/** the song's title, artist or time in the skin's own lettering */
const live = (look: Look, bind: BindName, x: number, y: number, more: Part = {}): Part =>
	words(look, '', x, y, { bind, ...more })

/** the pointer on a knob of radius r */
const knobMark = (x: number, y: number, r: number, c1: string, more: Part = {}): Part => {
	const strokes: Stroke[] = [
		[
			[0, -r * 0.28],
			[0, -r * 0.82],
		],
	]
	return {
		type: 'draw',
		name: 'Knob mark',
		x,
		y,
		w: 360,
		h: 760,
		mat: 'color',
		c1,
		strokes,
		sym: '',
		brush: r * 0.17,
		tip: 'round',
		...more,
	}
}

/* ---------- covers, about 200 across ---------- */

const COVER = 200

const art = (kind: ShapeName, x: number, y: number, w: number, h: number, more: Part = {}): Part =>
	shape(kind, x, y, w, h, { name: 'Cover', mat: 'cover', c2: '#101626', ...more })

function carousel(look: Look, x: number, y: number): Part[] {
	const s = COVER
	return [
		...[-1, 1].map((side) =>
			shape('round', x + side * s * 0.27, y, s * 0.46, s * 0.62, {
				name: 'Side card',
				corner: 20,
				mat: 'glass',
				c1: look.accent,
				c2: '#1c2c58',
				o: 0.55,
				strokeW: 1,
				strokeC: '#ffffff',
			})
		),
		shape('round', x, y, s * 0.62, s * 0.78, {
			name: 'Front card',
			corner: 24,
			mat: 'glass',
			c1: '#d4f1ff',
			c2: look.accent,
			gloss: 0.25,
			bevel: 0.5,
			shadow: 0.8,
			strokeW: 1,
			strokeC: '#ffffff',
		}),
		art('round', x - s * 0.13, y - s * 0.19, s * 0.29, s * 0.29, { corner: 16, strokeW: 1.5, strokeC: '#ffffff' }),
		live(look, 'title', x, y + s * 0.08, {
			size: sized(look, Math.max(11, s * 0.065)),
			w: s * 0.52,
			c1: '#ffffff',
			shadow: 0.5,
		}),
		live(look, 'artist', x, y + s * 0.18, { size: sized(look, Math.max(9, s * 0.045)), w: s * 0.5, c1: '#e6f4ff' }),
	]
}

/** a record `size` across with the cover turning on its label */
const record = (look: Look, x: number, y: number, size: number): Part[] => [
	shape('ellipse', x, y, size, size, {
		name: 'Record',
		mat: 'vinyl',
		c1: '#141414',
		bevel: 0.4,
		shadow: 0.8,
		tex: 1,
	}),
	art('ellipse', x, y, size * 0.38, size * 0.38, {
		name: 'Record label',
		strokeW: 3,
		strokeC: look.accent,
		react: 'spin',
		source: 'time',
		amt: 0.25,
	}),
	shape('ellipse', x, y, 8, 8, { name: 'Spindle', c1: '#0b0b0b' }),
]

const vinyl = (look: Look, x: number, y: number): Part[] => [
	...record(look, x + COVER * 0.17, y, COVER * 0.94),
	art('round', x - COVER * 0.17, y, COVER * 0.92, COVER * 0.92, {
		name: 'Sleeve',
		corner: 14,
		strokeW: 5,
		strokeC: '#303036',
		shadow: 0.8,
	}),
]

const arch = (look: Look, x: number, y: number): Part[] => {
	const s = COVER
	return [
		shape('arch', x, y, s * 0.9, s * 1.08, {
			name: 'Arch stone',
			mat: 'none',
			strokeW: 11,
			strokeC: '#150b1b',
			shadow: 0.7,
		}),
		art('arch', x, y, s * 0.9, s * 1.08, { strokeW: 2, strokeC: look.light }),
		shape('ellipse', x, y - s * 0.54, 12, 12, {
			name: 'Keystone',
			mat: 'radial',
			c1: look.accent,
			c2: '#200812',
			strokeW: 1,
			strokeC: look.light,
		}),
		// a row of two, not a mirror: a mirror reflects across the whole screen and would not follow the group
		shape('ellipse', x, y + s * 0.54, 9, 9, {
			name: 'Foot jewels',
			repeat: 'line',
			copies: 2,
			stepX: s * 0.9,
			c1: look.light,
		}),
	]
}

const holo = (look: Look, x: number, y: number): Part[] => {
	const s = COVER
	return [
		art('round', x, y, s * 0.8, s, {
			corner: 18,
			strokeW: 5,
			strokeC: '#ffffff',
			shadow: 0.7,
			glow: 0.35,
			glowC: look.accent,
		}),
		shape('round', x, y, s * 0.8, s, {
			name: 'Holo shine',
			corner: 18,
			mat: 'holo',
			o: 0.32,
			blend: 'screen',
			react: 'glow',
			source: 'beat',
			amt: 0.3,
			glowC: '#ffffff',
		}),
		shape('star', x - s * 0.17, y - s * 0.42, 14, 14, {
			name: 'Rarity stars',
			sides: 5,
			inner: 0.45,
			repeat: 'line',
			copies: 5,
			stepX: 15,
			c1: '#ffffff',
		}),
		shape('round', x, y + s * 0.39, s * 0.68, 24, {
			name: 'Name banner',
			corner: 12,
			c1: look.accent,
			strokeW: 2,
			strokeC: '#ffffff',
		}),
		live(look, 'artist', x, y + s * 0.39, { size: sized(look, 12), w: s * 0.62, c1: '#ffffff', shadow: 0 }),
	]
}

const wreath = (look: Look, x: number, y: number): Part[] => {
	const s = COVER
	return [
		art('ellipse', x, y, s * 0.76, s * 0.76, { strokeW: 3, strokeC: '#fbf4e2', shadow: 0.6 }),
		shape('ring', x, y, s * 0.88, s * 0.88, { name: 'Vine', inner: 0.97, c1: '#6b4a2c' }),
		shape('drop', x, y, s * 0.065, s * 0.13, {
			name: 'Leaves',
			repeat: 'circle',
			copies: 30,
			spread: s * 0.44,
			c1: '#5e7f37',
			strokeW: 0.5,
			strokeC: '#34471f',
		}),
		shape('drop', x, y, s * 0.05, s * 0.09, {
			name: 'Young leaves',
			r: 44,
			repeat: 'circle',
			copies: 18,
			spread: s * 0.45,
			c1: '#8aab58',
		}),
		shape('ellipse', x, y, s * 0.04, s * 0.04, {
			name: 'Blossoms',
			repeat: 'circle',
			copies: 7,
			spread: s * 0.44,
			c1: look.light,
			strokeW: 1.5,
			strokeC: '#ffffff',
		}),
	]
}

const spiked = (look: Look, x: number, y: number): Part[] => {
	const s = COVER
	const steel: Part = { mat: 'chrome', c1: '#d7d3cf', c2: '#3a332f' }
	const bolts = (at: number) =>
		shape('ellipse', x, at, 12, 12, { name: 'Corner bolts', repeat: 'line', copies: 2, stepX: s * 0.76, ...steel })
	return [
		shape('triangle', x, y, s * 0.07, s * 0.13, {
			name: 'Studs',
			repeat: 'circle',
			copies: 16,
			spread: s * 0.45,
			...steel,
		}),
		art('rect', x, y, s * 0.76, s * 0.76, { strokeW: 7, strokeC: '#17110f', shadow: 0.8 }),
		shape('rect', x, y, s * 0.76, s * 0.76, {
			name: 'Hot edge',
			mat: 'none',
			strokeW: 1.5,
			strokeC: look.accent,
			react: 'glow',
			source: 'beat',
			amt: 0.7,
			glowC: look.accent,
		}),
		bolts(y - s * 0.38),
		bolts(y + s * 0.38),
	]
}

/* ---------- play buttons, about 78 across ---------- */

const PLAY = 78

const playSign = (x: number, y: number, c1: string, size = PLAY * 0.46) =>
	sign('ic_pp', x, y, size, c1, { action: 'play' })

const orb = (look: Look, x: number, y: number): Part[] => [
	shape('ellipse', x, y, PLAY, PLAY, {
		name: 'Gel orb',
		corner: PLAY * 0.34,
		mat: 'radial',
		c1: lighten(look.accent, 0.25),
		c2: darken(look.accent, 0.2),
		gloss: 0.75,
		strokeW: 1.5,
		strokeC: '#ffffff',
		shadow: 0.55,
		action: 'play',
	}),
	playSign(x, y, '#ffffff', PLAY * 0.44),
]

const softKey = (look: Look, x: number, y: number): Part[] => [
	shape('ellipse', x, y, PLAY, PLAY, { name: 'Soft key', c1: look.card, bevel: 0.8, shadow: 0.45, action: 'play' }),
	playSign(x, y, look.accent),
]

const pill = (look: Look, x: number, y: number): Part[] => [
	shape('round', x, y, PLAY * 1.6, PLAY * 0.76, {
		name: 'Pill',
		corner: PLAY,
		mat: 'gradient',
		angle: 20,
		c1: look.accent,
		c2: look.light,
		shadow: 0.5,
		action: 'play',
	}),
	playSign(x, y, '#ffffff', PLAY * 0.4),
]

const led = (look: Look, x: number, y: number): Part[] => [
	shape('round', x, y, PLAY * 1.25, PLAY * 0.78, {
		name: 'LED panel',
		corner: 8,
		c1: '#0a0d0a',
		strokeW: 2,
		strokeC: look.accent,
		glow: 0.35,
		glowC: look.accent,
		inset: 0.5,
		action: 'play',
	}),
	playSign(x, y, look.accent, PLAY * 0.4),
]

const sigil = (look: Look, x: number, y: number): Part[] => [
	shape('ellipse', x, y, PLAY * 1.02, PLAY * 1.02, {
		name: 'Sigil heart',
		mat: 'radial',
		c1: darken(look.accent, 0.1),
		c2: '#12060f',
		glow: 0.55,
		glowC: look.accent,
		action: 'play',
	}),
	shape('ring', x, y, PLAY * 0.96, PLAY * 0.96, { name: 'Sigil ring', inner: 0.94, c1: look.light }),
	shape('poly', x, y, 6, 10, {
		name: 'Rune points',
		sides: 4,
		repeat: 'circle',
		copies: 8,
		spread: PLAY * 0.4,
		c1: look.light,
		react: 'glow',
		source: 'beat',
		amt: 0.5,
		glowC: look.light,
	}),
	playSign(x, y, '#f6e9f4', PLAY * 0.38),
]

const heartKey = (look: Look, x: number, y: number): Part[] => [
	shape('heart', x, y, PLAY * 1.16, PLAY * 1.06, {
		name: 'Heart key',
		c1: look.accent,
		strokeW: 3.5,
		strokeC: '#ffffff',
		gloss: 0.35,
		shadow: 0.5,
		react: 'pulse',
		source: 'beat',
		amt: 0.35,
		action: 'play',
	}),
	playSign(x, y - PLAY * 0.05, '#ffffff', PLAY * 0.36),
]

const stud = (look: Look, x: number, y: number): Part[] => [
	shape('poly', x, y, PLAY * 1.04, PLAY * 1.04, {
		name: 'Iron plate',
		sides: 8,
		mat: 'chrome',
		c1: '#9a9391',
		c2: '#2b2523',
		bevel: 0.7,
		shadow: 0.7,
		action: 'play',
	}),
	shape('poly', x, y, PLAY * 0.76, PLAY * 0.76, {
		name: 'Hot core',
		sides: 8,
		c1: look.accent,
		bevel: 0.7,
		strokeW: 1.5,
		strokeC: '#ffd7a0',
		action: 'play',
	}),
	shape('ellipse', x, y, 5, 5, { name: 'Rivets', repeat: 'circle', copies: 8, spread: PLAY * 0.45, c1: '#e9e4dd' }),
	playSign(x, y, '#17100e', PLAY * 0.38),
]

/* ---------- volume controls, in a space about 260 wide ---------- */

const loud: Part = { action: 'volume' }
const follows: Part = { source: 'volume', ...loud }

function slider(look: Look, x: number, y: number): Part[] {
	const width = 260
	const track = width - 56
	const middle = x + 14
	const groove: Part = { corner: 8, ...loud }
	return [
		shape('round', x, y, width, 40, {
			name: 'Volume glass',
			corner: 14,
			c1: '#ffffff',
			o: 0.5,
			strokeW: 1,
			strokeC: '#ffffff',
			...loud,
		}),
		words(look, 'VOL', x - width / 2 + 22, y, { size: sized(look, 10), c1: '#0c3552', shadow: 0, w: 34 }),
		shape('round', middle, y, track, 8, { name: 'Volume groove', c1: look.ink2, o: 0.3, ...groove }),
		shape('round', middle, y, track, 8, {
			name: 'Volume fill',
			mat: 'gradient',
			angle: 0,
			c1: look.accent,
			c2: look.light,
			react: 'fill',
			...groove,
			...follows,
		}),
		shape('ellipse', middle, y, 18, 18, {
			name: 'Volume thumb',
			c1: '#ffffff',
			shadow: 0.4,
			strokeW: 2,
			strokeC: look.accent,
			react: 'slide',
			amt: track / 600,
			...follows,
		}),
	]
}

function rotary(look: Look, at: number, y: number): Part[] {
	const k = 68
	// the dial sits to the right so that it and its label are centred together
	const x = at + 37
	const turns: Part = { react: 'turn', amt: 0.5, ...follows }
	return [
		shape('ellipse', x, y, k * 1.2, k * 1.2, {
			name: 'Dial ticks ring',
			mat: 'none',
			strokeW: 1,
			strokeC: look.ink2,
		}),
		shape('ellipse', x, y, k, k, {
			name: 'Knob body',
			mat: 'brushed',
			c1: '#6a6a70',
			c2: '#242428',
			angle: 135,
			bevel: 0.8,
			shadow: 0.6,
			...loud,
		}),
		knobMark(x, y, k / 2, look.accent, turns),
		words(look, 'VOLUME', x - k / 2 - 46, y, { size: sized(look, 11), spacing: 2, c1: look.ink2, w: 70 }),
	]
}

function cogs(look: Look, at: number, y: number): Part[] {
	const k = 79.2
	// room on the left for the label
	const x = at + 16
	const brass: Part = { mat: 'brass', react: 'turn', ...follows }
	return [
		shape('gear', x - k * 0.1, y, k, k, {
			name: 'Drive cog',
			sides: 14,
			inner: 0.6,
			c1: lighten(look.accent, 0.25),
			c2: darken(look.accent, 0.45),
			bevel: 0.8,
			shadow: 0.6,
			amt: 0.55,
			...brass,
		}),
		shape('gear', x + k * 0.54, y - k * 0.26, k * 0.48, k * 0.48, {
			name: 'Pinion',
			sides: 8,
			inner: 0.8,
			c1: '#cd7f32',
			c2: '#5c3818',
			bevel: 0.7,
			amt: -0.9,
			...brass,
		}),
		words(look, 'VOL', x - k * 0.9, y, { size: sized(look, 12), c1: look.accent, w: 44 }),
	]
}

/* ---------- seek bars, 300 wide ---------- */

const seeks: Part = { action: 'seek' }
const TRACK = 286
/** whatever rides along the bar to show where the song is */
const rider: Part = { react: 'slide', source: 'progress', amt: (TRACK - 8) / 600, ...seeks }

const seekBar =
	(marker: (look: Look, x: number, y: number) => Part) =>
	(look: Look, x: number, at: number): Part[] => {
		// the bar sits a touch high so that it and the times under it are centred
		const y = at - 1.76
		const rail = (name: string, more: Part) =>
			shape('round', x, y, TRACK - 8, 7, { name, corner: 8, ...seeks, ...more })
		const size = Math.max(look.font === 'Cormorant Garamond' ? 16 : 12, sized(look, 11))
		const clock = (bind: BindName, side: number) =>
			live(look, bind, x + side * 126, y + 17, { size, c1: look.ink2, w: 60 })
		return [
			shape('rect', x, y, 298, 24, { name: 'Seek touch area', mat: 'none', ...seeks }),
			rail('Seek groove', { c1: look.ink2, o: 0.3 }),
			rail('Seek fill', {
				mat: 'gradient',
				angle: 0,
				c1: look.accent,
				c2: look.light,
				react: 'fill',
				source: 'progress',
			}),
			marker(look, x, y),
			clock('time', -1),
			clock('left', 1),
		]
	}

const dotMarker = (look: Look, x: number, y: number) =>
	shape('ellipse', x, y, 16, 16, {
		name: 'Seek thumb',
		c1: '#ffffff',
		shadow: 0.4,
		strokeW: 2,
		strokeC: look.accent,
		...rider,
	})

const moonMarker = (_look: Look, x: number, y: number) =>
	shape('crescent', x, y, 24, 24, {
		name: 'Moon marker',
		inner: 0.62,
		c1: '#f6efdc',
		strokeW: 1.5,
		strokeC: '#5a3d6e',
		...rider,
	})

const heartMarker = (look: Look, x: number, y: number) =>
	shape('heart', x, y, 26, 24, {
		name: 'Heart marker',
		c1: look.accent,
		strokeW: 2,
		strokeC: '#ffffff',
		shadow: 0.4,
		...rider,
	})

const starMarker = (_look: Look, x: number, y: number) =>
	shape('star', x, y, 28, 28, {
		name: 'Star marker',
		sides: 5,
		inner: 0.48,
		c1: '#ffd84a',
		strokeW: 2,
		strokeC: '#ffffff',
		...rider,
	})

/* ---------- panels and notes ---------- */

function lcd(_look: Look, x: number, y: number): Part[] {
	// an LCD stays green whatever the skin
	const green = '#2be04a'
	const digits: Part = { font: 'VT323', weight: 400, c1: green }
	const right = x + 52.48
	return [
		shape('round', x, y, 328, 88, {
			name: 'LCD glass',
			corner: 6,
			mat: 'crt',
			c1: '#050806',
			c2: darken(green, 0.7),
			inset: 0.9,
			strokeW: 2,
			strokeC: '#26361f',
		}),
		text('', x - 98, y - 6, { bind: 'time', size: 46, w: 110, glow: 0.35, glowC: green, ...digits }),
		text('', right, y - 14, { bind: 'title', size: 24, w: 183.68, ...digits }),
		text('128 kbps  44 kHz  stereo', right, y + 14, {
			name: 'LCD details',
			size: 16,
			w: 183.68,
			o: 0.75,
			...digits,
		}),
	]
}

const upNext = (look: Look, x: number, y: number): Part[] => [
	shape('round', x, y, 200, 160, {
		name: 'Queue panel',
		corner: 14,
		mat: 'color',
		c1: '#0a0f1d',
		o: 0.6,
		strokeW: 1,
		strokeC: look.accent,
	}),
	words(look, 'Up next', x, y - 64, {
		name: 'Queue title',
		size: sized(look, 11),
		spacing: 2,
		upper: true,
		c1: look.accent,
		w: 184,
	}),
	...(['next', 'next2', 'next3', 'next4'] as const).map((bind, i) =>
		live(look, bind, x, y - 42 + i * 30, { size: sized(look, 13), w: 180, c1: '#ffffff' })
	),
]

/** rounded lettering for the notes */
const note: Part = { font: 'M PLUS Rounded 1c', c1: '#3d2160' }

const bubble = (look: Look, x: number, y: number): Part[] => [
	shape('round', x, y, 120, 67.2, {
		name: 'Bubble',
		corner: 31.2,
		c1: '#ffffff',
		strokeW: 3,
		strokeC: look.accent,
		shadow: 0.35,
	}),
	shape('triangle', x - 28.8, y + 40.8, 16.8, 15.6, { name: 'Bubble tail', r: 180, c1: look.accent }),
	text('Best song!!', x, y, { name: 'Bubble words', size: 18, weight: 800, w: 103.2, wrap: true, ...note }),
]

const tape = (look: Look, x: number, y: number): Part[] => [
	shape('rect', x, y, 140, 33.6, {
		name: 'Tape',
		mat: 'stripes',
		angle: 45,
		tex: 0.6,
		c1: look.accent,
		c2: lighten(look.accent, 0.15),
		o: 0.93,
		warp: 'jagged',
		warpAmt: 0.12,
		warpN: 20,
	}),
	text('my playlist', x, y, { name: 'Tape words', size: 18, w: 123.2, shadow: 0.5, ...note, c1: '#ffffff' }),
]

const kaomoji = (_look: Look, x: number, y: number): Part[] => [
	shape('round', x, y, 120, 48, {
		name: 'Face card',
		corner: 10,
		c1: '#ffffff',
		strokeW: 2,
		strokeC: '#8B7CFF',
	}),
	text('(≧▽≦)', x, y, { name: 'Face', size: 20, w: 108, ...note }),
]

/* ---------- the shelves ---------- */

interface Recipe extends GroupDef {
	/** the name its layers share on the canvas */
	group: string
	make: (look: Look, x: number, y: number) => Part[]
}

const recipe = (shelf: Shelf, id: string, name: string, group: string, make: Recipe['make']): Recipe => ({
	id,
	name,
	shelf,
	group,
	make,
})

const cover = (id: string, name: string, make: Recipe['make']) => recipe('Covers', `cover:${id}`, name, name, make)
const button = (id: string, name: string, make: Recipe['make']) =>
	recipe('Play buttons', `play:${id}`, name, 'Play button', make)
const volume = (id: string, name: string, group: string, make: Recipe['make']) =>
	recipe('Volume', `volume:${id}`, name, group, make)
const seek = (id: string, name: string, marker: Parameters<typeof seekBar>[0]) =>
	recipe('Seek bars', `seek:${id}`, name, 'Seek bar', seekBar(marker))
const panel = (id: string, name: string, make: Recipe['make']) => recipe('Panels', `panel:${id}`, name, name, make)

const RECIPES: Recipe[] = [
	cover('carousel', 'Glass carousel', carousel),
	cover('card', 'Cover card', (_look, x, y) => [
		art('round', x, y, COVER, COVER, { corner: 20, strokeW: 1, strokeC: '#ffffff', shadow: 0.7 }),
	]),
	cover('vinyl', 'Vinyl and sleeve', vinyl),
	cover('disc', 'Spinning disc', (look, x, y) => record(look, x, y, COVER)),
	cover('circle', 'Round cover', (_look, x, y) => [
		art('ellipse', x, y, COVER, COVER, { strokeW: 4, strokeC: '#ffffff', shadow: 0.7 }),
	]),
	cover('arch', 'Gothic arch', arch),
	cover('holo', 'Holo card', holo),
	cover('heart', 'Heart frame', (look, x, y) => [
		shape('heart', x, y, COVER * 1.06, COVER * 1.02, {
			name: 'Heart outline',
			mat: 'none',
			strokeW: 2,
			strokeC: look.accent,
		}),
		art('heart', x, y, COVER * 0.94, COVER * 0.9, { strokeW: 4, strokeC: '#ffffff', shadow: 0.6 }),
	]),
	cover('wreath', 'Wreath', wreath),
	cover('spiked', 'Spiked frame', spiked),

	button('orb', 'Gel orb', orb),
	button('neu', 'Soft raised', softKey),
	button('pill', 'Pill', pill),
	button('led', 'LED panel', led),
	button('sigil', 'Sigil', sigil),
	button('heart', 'Heart', heartKey),
	button('stud', 'Iron stud', stud),

	volume('slider', 'Slider', 'Volume slider', slider),
	volume('knob', 'Rotary knob', 'Rotary knob', rotary),
	volume('cog', 'Brass cogs', 'Brass cogs', cogs),

	seek('dot', 'Dot seek', dotMarker),
	seek('moon', 'Crescent seek', moonMarker),
	seek('heart', 'Heart seek', heartMarker),
	seek('star', 'Star seek', starMarker),

	panel('lcd', 'LCD screen', lcd),
	panel('queue', 'Up next', upNext),
	panel('bubble', 'Speech bubble', bubble),
	panel('tape', 'Washi tape', tape),
	panel('kaomoji', 'Kaomoji', kaomoji),
]

export const GROUPS: GroupDef[] = RECIPES.map(({ id, name, shelf }) => ({ id, name, shelf }))

/** a second copy gets its own name, or the two would be picked up as one */
function freeName(skin: CanvasSkin, name: string): string {
	const taken = new Set(skin.layers.map((l) => l.group))
	let free = name
	for (let n = 2; taken.has(free); n++) free = `${name} ${n}`
	return free
}

/** the layers of a group centred on `at`, all sharing one group name; none for an unknown id */
export function buildGroup(id: string, skin: CanvasSkin, at?: { x: number; y: number }): Partial<CanvasLayer>[] {
	const found = RECIPES.find((r) => r.id === id)
	if (!found) return []
	const { x, y } = at ?? { x: 180, y: 330 }
	const group = freeName(skin, found.group)
	return found.make(lookOf(skin), x, y).map((part) => ({ ...part, id: newLayerId(), group }))
}

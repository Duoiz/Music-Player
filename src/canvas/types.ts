/**
 * Canvas skins: a skin is a stack of layers made from a few primitives. The
 * lists below are the single source of truth for what a layer can be: the
 * renderer draws them, the Studio offers them and the sanitiser allows them.
 * Each entry is [value, label shown to people].
 */

export const LAYER_TYPES = [
	['shape', 'Shape'],
	['text', 'Words'],
	['meter', 'Live part'],
	['draw', 'Drawing'],
] as const

export const SHAPES = [
	['round', 'Rounded'],
	['rect', 'Box'],
	['ellipse', 'Circle'],
	['ring', 'Ring'],
	['frame', 'Frame'],
	['poly', 'Polygon'],
	['star', 'Star'],
	['blob', 'Blob'],
	['gear', 'Gear'],
	['cross', 'Cross'],
	['arch', 'Arch'],
	['shield', 'Shield'],
	['heart', 'Heart'],
	['drop', 'Drop'],
	['crescent', 'Crescent'],
	['bolt', 'Bolt'],
	['triangle', 'Triangle'],
	['ic_pp', 'Play / pause sign'],
	['ic_play', 'Play sign'],
	['ic_next', 'Next sign'],
	['ic_prev', 'Back sign'],
	['ic_shuffle', 'Shuffle sign'],
	['ic_repeat', 'Repeat sign'],
] as const

export const WARPS = [
	['', 'None'],
	['spikes', 'Thorns'],
	['hooks', 'Hooks'],
	['wave', 'Wavy'],
	['scallop', 'Scallop'],
	['jagged', 'Torn'],
	['notch', 'Notched'],
	['melt', 'Drip'],
] as const

export const MATERIALS = [
	['none', 'Empty'],
	['color', 'Flat'],
	['gradient', 'Blend'],
	['radial', 'Orb'],
	['glass', 'Liquid glass'],
	['acrylic', 'Clear plastic'],
	['chrome', 'Chrome'],
	['brushed', 'Brushed metal'],
	['brass', 'Brass'],
	['wood', 'Wood'],
	['stone', 'Stone'],
	['leather', 'Leather'],
	['carbon', 'Carbon'],
	['paper', 'Paper'],
	['crt', 'Tube screen'],
	['grid', 'Grid'],
	['stars', 'Star map'],
	['halftone', 'Halftone'],
	['hazard', 'Hazard'],
	['stripes', 'Stripes'],
	['sunset', 'Retro sun'],
	['holo', 'Holo foil'],
	['water', 'Wet'],
	['vinyl', 'Record grooves'],
	['plaid', 'Plaid'],
	['scanlines', 'Scan lines'],
	['cover', 'Album art'],
] as const

export const METERS = [
	['bars', 'Bars'],
	['mirror', 'Voice'],
	['line', 'Scope'],
	['dots', 'Dot matrix'],
	['pixels', 'Blocks'],
	['radar', 'Radar'],
	['vu', 'Needle gauge'],
	['reel', 'Tape reel'],
	['ring', 'Progress ring'],
	['bar', 'Progress line'],
	['sparks', 'Ember trail'],
	['neural', 'Nerve net'],
	['spiral', 'Spiral'],
	['orbit', 'Orbits'],
] as const

export const BLENDS = [
	['normal', 'Normal'],
	['multiply', 'Darken'],
	['screen', 'Lighten'],
	['overlay', 'Overlay'],
	['lighter', 'Add light'],
] as const

export const ACTIONS = [
	['', 'Nothing'],
	['play', 'Play and pause'],
	['next', 'Next song'],
	['prev', 'Previous song'],
	['seek', 'Seek'],
	['volume', 'Volume'],
	['shuffle', 'Shuffle'],
	['repeat', 'Repeat'],
	['themes', 'Close player'],
] as const

export const REACTS = [
	['', 'Still'],
	['spin', 'Spin'],
	['turn', 'Turn like a knob'],
	['slide', 'Slide along'],
	['fill', 'Fill up'],
	['pulse', 'Pulse'],
	['flicker', 'Flicker'],
	['bob', 'Float'],
	['sway', 'Sway'],
	['shake', 'Shake'],
	['glow', 'Light up'],
	['blink', 'Blink'],
] as const

export const SOURCES = [
	['bass', 'Bass'],
	['mid', 'Voice'],
	['treble', 'Highs'],
	['beat', 'Each beat'],
	['time', 'Clock'],
	['progress', 'Song position'],
	['volume', 'Volume'],
] as const

export const BINDS = [
	['', 'Typed words'],
	['title', 'Song title'],
	['artist', 'Artist'],
	['time', 'Time played'],
	['left', 'Time left'],
	['next', 'Next song'],
	['next2', 'Song after that'],
	['next3', 'Third in line'],
	['next4', 'Fourth in line'],
] as const

export const REPEATS = [
	['', 'One'],
	['mirror', 'Mirror'],
	['quad', 'Four corners'],
	['radial', 'Around centre'],
	['circle', 'Ring of copies'],
	['line', 'Row of copies'],
] as const

export const SYMMETRIES = [
	['', 'Free'],
	['mirror', 'Mirror'],
	['quad', 'Four way'],
	['r6', 'Six way'],
	['r12', 'Mandala'],
] as const

export const TIPS = [
	['point', 'Pointed'],
	['needle', 'Needle'],
	['blade', 'Blade'],
	['round', 'Round'],
] as const

/** font families a layer may name; src/canvas/fonts.ts loads them */
export const FONTS = [
	'Roboto',
	'Rajdhani',
	'Orbitron',
	'Audiowide',
	'VT323',
	'DotGothic16',
	'Reggae One',
	'M PLUS Rounded 1c',
	'Cormorant Garamond',
	'Cinzel',
	'UnifrakturCook',
	'Pirata One',
	'Noto Sans Runic',
] as const

type ValueOf<T extends readonly (readonly [string, string])[]> = T[number][0]

export type LayerType = ValueOf<typeof LAYER_TYPES>
export type ShapeName = ValueOf<typeof SHAPES>
export type WarpName = ValueOf<typeof WARPS>
export type MaterialName = ValueOf<typeof MATERIALS>
export type MeterName = ValueOf<typeof METERS>
export type BlendName = ValueOf<typeof BLENDS>
export type ActionName = ValueOf<typeof ACTIONS>
export type ReactName = ValueOf<typeof REACTS>
export type SourceName = ValueOf<typeof SOURCES>
export type BindName = ValueOf<typeof BINDS>
export type RepeatName = ValueOf<typeof REPEATS>
export type SymmetryName = ValueOf<typeof SYMMETRIES>
export type TipName = ValueOf<typeof TIPS>

/** [x, y] pairs measured from the layer's own centre */
export type Stroke = [number, number][]

export interface CanvasLayer {
	id: string
	type: LayerType
	name: string
	/** layers that share a group name are picked up and moved together */
	group: string
	x: number
	y: number
	w: number
	h: number
	/** degrees */
	r: number
	flip: boolean
	o: number
	blend: BlendName
	hide: boolean
	/** locked layers can't be picked on the canvas */
	lock: boolean

	shape: ShapeName
	sides: number
	inner: number
	corner: number
	seed: number
	warp: WarpName
	warpAmt: number
	warpN: number

	mat: MaterialName
	c1: string
	c2: string
	angle: number
	tex: number

	strokeW: number
	strokeC: string
	/** the outline is shaded like metal */
	metalEdge: boolean
	/** a second line just inside the outline */
	double: boolean
	bevel: number
	gloss: number
	inset: number
	glow: number
	glowC: string
	shadow: number

	repeat: RepeatName
	copies: number
	/** radius of a ring of copies */
	spread: number
	stepX: number
	stepY: number
	/** copies in a ring turn to face outwards */
	turnCopies: boolean

	text: string
	bind: BindName
	font: string
	size: number
	weight: number
	spacing: number
	upper: boolean
	lower: boolean
	/** degrees of arc the words bend around, 0 for straight */
	arc: number
	vertical: boolean
	wrap: boolean

	meter: MeterName
	count: number
	m1: string
	m2: string

	strokes: Stroke[]
	brush: number
	tip: TipName
	sym: SymmetryName

	action: ActionName
	react: ReactName
	source: SourceName
	amt: number
}

/** a surface the rest of the app can wear; stored now, used by a later step */
export interface SkinKit {
	font: string
	ink: string
	ink2: string
	accent: string
	card: Partial<CanvasLayer>
	bar: Partial<CanvasLayer>
}

export interface CanvasSkin {
	name: string
	bg: Partial<CanvasLayer>
	/** bottom to top */
	layers: Partial<CanvasLayer>[]
	kit?: SkinKit
}

/** every skin is designed on this surface, then scaled to the screen */
export const CANVAS = { width: 360, height: 760 } as const

export const LIMITS = { layers: 160, points: 8000, nameLength: 32 } as const

export const LAYER_DEFAULTS: CanvasLayer = {
	id: '',
	type: 'shape',
	name: 'Shape',
	group: '',
	x: 180,
	y: 380,
	w: 120,
	h: 120,
	r: 0,
	flip: false,
	o: 1,
	blend: 'normal',
	hide: false,
	lock: false,
	shape: 'round',
	sides: 6,
	inner: 0.5,
	corner: 18,
	seed: 3,
	warp: '',
	warpAmt: 0.4,
	warpN: 16,
	mat: 'color',
	c1: '#38E1FF',
	c2: '#12305a',
	angle: 90,
	tex: 1,
	strokeW: 0,
	strokeC: '#ffffff',
	metalEdge: false,
	double: false,
	bevel: 0,
	gloss: 0,
	inset: 0,
	glow: 0,
	glowC: '#38E1FF',
	shadow: 0,
	repeat: '',
	copies: 8,
	spread: 100,
	stepX: 40,
	stepY: 0,
	turnCopies: true,
	text: 'Words',
	bind: '',
	font: 'Roboto',
	size: 28,
	weight: 700,
	spacing: 0,
	upper: false,
	lower: false,
	arc: 0,
	vertical: false,
	wrap: false,
	meter: 'bars',
	count: 28,
	m1: '#38E1FF',
	m2: '#ff4fa3',
	strokes: [],
	brush: 12,
	tip: 'point',
	sym: 'mirror',
	action: '',
	react: '',
	source: 'bass',
	amt: 0.5,
}

export const resolveLayer = (partial: Partial<CanvasLayer>): CanvasLayer => ({ ...LAYER_DEFAULTS, ...partial })

/** the background is an ordinary layer that fills the surface */
export const backgroundLayer = (bg: Partial<CanvasLayer>): CanvasLayer =>
	resolveLayer({
		...bg,
		id: 'bg',
		type: 'shape',
		shape: 'rect',
		w: CANVAS.width + 2,
		h: CANVAS.height + 2,
		x: CANVAS.width / 2,
		y: CANVAS.height / 2,
	})

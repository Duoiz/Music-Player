/**
 * Canvas skins: a skin is a stack of layers made from a few primitives.
 * This is the first slice of that format, covering what the renderer test draws.
 */

export type LayerType = 'shape' | 'text' | 'meter' | 'draw'
export type ShapeName =
	| 'round'
	| 'rect'
	| 'ellipse'
	| 'frame'
	| 'poly'
	| 'star'
	| 'triangle'
	| 'ic_pp'
	| 'ic_prev'
	| 'ic_next'
export type MaterialName =
	| 'none'
	| 'color'
	| 'gradient'
	| 'chrome'
	| 'brushed'
	| 'stone'
	| 'paper'
	| 'crt'
	| 'grid'
	| 'hazard'
	| 'stripes'
	| 'sunset'
export type MeterName = 'bars' | 'radar' | 'ring' | 'vu'
export type ActionName = '' | 'play' | 'next' | 'prev' | 'seek' | 'volume' | 'themes'
export type ReactName = '' | 'turn' | 'fill' | 'pulse' | 'blink'
export type SourceName = 'bass' | 'beat' | 'time' | 'progress' | 'volume'
export type BindName = '' | 'title' | 'artist' | 'time' | 'left'

/** [x, y] pairs measured from the layer's own centre */
export type Stroke = [number, number][]

export interface CanvasLayer {
	id: string
	type: LayerType
	name: string
	group: string
	x: number
	y: number
	w: number
	h: number
	r: number
	flip: boolean
	o: number
	hide: boolean
	lock: boolean

	shape: ShapeName
	sides: number
	inner: number
	corner: number
	seed: number
	warp: '' | 'notch'
	warpAmt: number
	warpN: number

	mat: MaterialName
	c1: string
	c2: string
	angle: number
	tex: number

	strokeW: number
	strokeC: string
	bevel: number
	gloss: number
	inset: number
	glow: number
	glowC: string
	shadow: number

	repeat: '' | 'mirror' | 'quad' | 'line'
	copies: number
	stepX: number
	stepY: number

	text: string
	bind: BindName
	font: string
	size: number
	weight: number
	spacing: number
	vertical: boolean

	meter: MeterName
	count: number
	m1: string
	m2: string

	strokes: Stroke[]
	brush: number
	tip: 'point' | 'needle' | 'blade' | 'round'
	sym: '' | 'mirror' | 'quad'

	action: ActionName
	react: ReactName
	source: SourceName
	amt: number
}

export interface CanvasSkin {
	name: string
	bg: Partial<CanvasLayer>
	layers: Partial<CanvasLayer>[]
}

/** every skin is designed on this surface, then scaled to the screen */
export const CANVAS = { width: 360, height: 760 } as const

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
	bevel: 0,
	gloss: 0,
	inset: 0,
	glow: 0,
	glowC: '#38E1FF',
	shadow: 0,
	repeat: '',
	copies: 8,
	stepX: 40,
	stepY: 0,
	text: 'Words',
	bind: '',
	font: 'Roboto',
	size: 28,
	weight: 700,
	spacing: 0,
	vertical: false,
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

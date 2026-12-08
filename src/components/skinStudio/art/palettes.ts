/** Colour sets that recolour a part, a whole group or the background in one touch. */
import type { CanvasLayer } from '../../../canvas/types'

export interface Palette {
	id: string
	name: string
	base: string
	shade: string
	night: string
	accent: string
	pop: string
	ink: string
}

const palette = (id: string, name: string, colors: string): Palette => {
	const [base, shade, night, accent, pop, ink] = colors.split(' ')
	return { id, name, base, shade, night, accent, pop, ink }
}

export const PALETTES: Palette[] = [
	//                       base    shade   night   accent  pop     ink
	palette('neon', 'Neon', '#38E1FF #12305a #070b16 #38E1FF #ff4fa3 #f4fbff'),
	palette('sunset', 'Sunset', '#ff7a59 #6b1f4a #1a0b1e #ffb347 #ff4f81 #fff3e6'),
	palette('mint', 'Mint', '#5ee6a8 #0f4a43 #06161a #a8ffd8 #38E1FF #eafff6'),
	palette('brass', 'Brass', '#d9a441 #5a3a10 #140d05 #ffd27a #c43c24 #fff1d0'),
	palette('chrome', 'Chrome', '#e6e9ef #5d6470 #111318 #ffffff #38E1FF #ffffff'),
	palette('candy', 'Candy', '#ff6fd0 #4b2a86 #150a28 #8ef6ff #ffe45e #ffffff'),
	palette('ember', 'Ember', '#e23a4e #3a0710 #0d0305 #ff5d6c #f5d061 #ffe9ec'),
	palette('moss', 'Moss', '#9dbb5a #33461f #0e130a #d6f27a #ffb020 #f4f8e4'),
	palette('grape', 'Grape', '#a98bff #2c1f66 #0c0820 #c9b6ff #5ee6a8 #f3efff'),
	palette('ink', 'Ink', '#3a3d44 #141519 #050506 #ffffff #9AA6BF #ffffff'),
]

/** how a palette dresses one layer; `big` marks the pieces that carry the shape */
export function paletteFor(p: Palette, layer: Partial<CanvasLayer>, big: boolean): Partial<CanvasLayer> {
	if (layer.type === 'meter') return { m1: p.accent, m2: p.pop, glowC: p.accent }
	if (layer.type === 'text') return { c1: p.ink, c2: p.accent, glowC: p.accent }
	// small signs sit on top of big pieces, so they take the contrasting colour
	if (!big) return { c1: p.ink, c2: p.accent, strokeC: p.accent, glowC: p.accent }
	return { c1: p.base, c2: p.shade, strokeC: p.accent, glowC: p.accent }
}

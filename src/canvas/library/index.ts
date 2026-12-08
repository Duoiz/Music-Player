/**
 * The ready-made skins. Their layers are plain data (the .json files here and in
 * ../skins), so each one can be taken apart in the Studio.
 */
import type { CanvasSkin } from '../types'
import cockpit from '../skins/cockpit.json'
import poster from '../skins/poster.json'
import aero from './aero.json'
import app from './app.json'
import astro from './astro.json'
import clear from './clear.json'
import crt from './crt.json'
import hifi from './hifi.json'
import neuro from './neuro.json'
import rune from './rune.json'
import shrine from './shrine.json'
import sigil from './sigil.json'

export interface ReadySkin {
	id: string
	name: string
	/** a few words on its character */
	vibe: string
	skin: CanvasSkin
}

/** JSON imports lose the exact words a property allows; sanitizeSkin accepts every file unchanged */
const ready = (id: string, vibe: string, data: { name: string }): ReadySkin => ({
	id,
	name: data.name,
	vibe,
	skin: data as unknown as CanvasSkin,
})

/** in the order they are offered */
export const READY_SKINS: ReadySkin[] = [
	ready('hifi', 'Tactile hardware', hifi),
	ready('mecha', 'Mecha', cockpit),
	ready('showa', 'Japan retro', poster),
	ready('rune', 'Dark fantasy', rune),
	ready('neuro', 'Neon liquid', neuro),
	ready('aero', 'Frutiger gloss', aero),
	ready('clear', 'See-through tape', clear),
	ready('astro', 'Celestial', astro),
	ready('sigil', 'Goth · cybersigil', sigil),
	ready('shrine', 'Goth · crosses and dark letters', shrine),
	ready('crt', 'Cassette futurism', crt),
	ready('app', 'Built-in · Fruitiger Aero', app),
]

/** where "start from nothing" begins: a background and a play sign */
export const BLANK_SKIN: CanvasSkin = {
	name: 'Blank page',
	bg: { mat: 'radial', c1: '#212c4c', c2: '#080b15' },
	layers: [
		{
			id: 'blanktitle',
			type: 'text',
			name: 'Song title',
			bind: 'title',
			x: 180,
			y: 520,
			w: 300,
			h: 40,
			size: 24,
			mat: 'color',
			c1: '#ffffff',
		},
		{
			id: 'blankplay',
			type: 'shape',
			name: 'Play / pause sign',
			shape: 'ic_pp',
			x: 180,
			y: 610,
			w: 48,
			h: 48,
			mat: 'color',
			c1: '#ffffff',
			action: 'play',
		},
	],
}

export const readySkin = (id: string): ReadySkin | undefined => READY_SKINS.find((s) => s.id === id)

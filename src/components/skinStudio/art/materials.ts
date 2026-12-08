/** Materials sorted into families, with the colours the natural ones are known by. */
import type { CanvasLayer, MaterialName } from '../../../canvas/types'

export const MATERIAL_FAMILIES: { id: string; label: string; items: MaterialName[] }[] = [
	{ id: 'plain', label: 'Plain', items: ['color', 'gradient', 'radial', 'none'] },
	{ id: 'clear', label: 'Clear', items: ['glass', 'acrylic', 'holo', 'water'] },
	{ id: 'metal', label: 'Metal', items: ['chrome', 'brushed', 'brass', 'carbon'] },
	{ id: 'natural', label: 'Natural', items: ['wood', 'stone', 'leather', 'paper'] },
	{ id: 'screen', label: 'Screens', items: ['crt', 'grid', 'scanlines', 'stars'] },
	{ id: 'print', label: 'Print', items: ['halftone', 'stripes', 'plaid', 'hazard'] },
	{ id: 'scene', label: 'Scenery', items: ['sunset', 'vinyl', 'cover'] },
]

/** colours that make a material look like itself; others keep the part's own */
export const MATERIAL_LOOKS: Partial<Record<MaterialName, Pick<CanvasLayer, 'c1' | 'c2'>>> = {
	chrome: { c1: '#e9ecf2', c2: '#4d535e' },
	brushed: { c1: '#cdd1d7', c2: '#7d838c' },
	brass: { c1: '#e6c474', c2: '#5a3d0e' },
	carbon: { c1: '#3a3f4a', c2: '#101216' },
	wood: { c1: '#8a5030', c2: '#2a1207' },
	stone: { c1: '#8b858f', c2: '#2c2930' },
	leather: { c1: '#7a3f2a', c2: '#2b120a' },
	paper: { c1: '#f3e9d2', c2: '#cdb98e' },
	crt: { c1: '#0d2a14', c2: '#38b04a' },
	hazard: { c1: '#ffc62b', c2: '#15151a' },
}

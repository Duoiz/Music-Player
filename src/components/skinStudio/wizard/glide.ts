/** Slides the draft's parts from where a finger left them to where they belong. */
import { resolveLayer, type CanvasSkin } from '../../../canvas/types'
import { useCanvasSkinStore } from '../../../stores/canvasSkinStore'

const MOVING = [
	'x',
	'y',
	'w',
	'h',
	'r',
	'size',
	'brush',
	'corner',
	'spread',
	'stepX',
	'stepY',
] as const
const FRAMES = 10
const FRAME_MS = 32

/** goes a little past the mark and comes back */
const settleEase = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2

/** returns a way to stop early */
export function glide(to: CanvasSkin, still: boolean, done: () => void): () => void {
	const store = () => useCanvasSkinStore.getState()
	const from = store().draft
	const land = () => {
		store().apply(() => to, 'glide')
		done()
	}
	if (still || !from) {
		land()
		return () => {}
	}

	const start = new Map(from.layers.map((l) => [l.id, resolveLayer(l)]))
	let frame = 0
	let timer: ReturnType<typeof setTimeout>

	const tick = () => {
		frame += 1
		if (frame >= FRAMES) return land()
		const k = settleEase(frame / FRAMES)
		const layers = to.layers.map((layer) => {
			const a = start.get(layer.id)
			if (!a) return layer
			const b = resolveLayer(layer)
			const mixed = { ...layer }
			for (const key of MOVING) if (a[key] !== b[key]) mixed[key] = a[key] + (b[key] - a[key]) * k
			return mixed
		})
		store().apply(() => ({ ...to, layers }), 'glide')
		timer = setTimeout(tick, FRAME_MS)
	}

	timer = setTimeout(tick, FRAME_MS)
	return () => clearTimeout(timer)
}

/** Tells the walkthrough where the skin and each of its parts are on screen. */
import { useEffect, useRef } from 'react'
import { designTransform } from '../../../canvas/contract'
import { CANVAS, type CanvasLayer, type CanvasSkin } from '../../../canvas/types'
import { useGuideStore, type GuideRect } from '../../../stores/guideStore'
import type { Metrics } from '../metrics'
import { areaOf, type Area } from '../selection'
import { onScreen, type View } from './view'

type Layers = Partial<CanvasLayer>[]

/** parts by group name, then by layer name where no group has taken it */
function namedParts(skin: CanvasSkin): [string, Layers][] {
	const groups = new Map<string, Layers>()
	const names = new Map<string, Layers>()
	for (const layer of skin.layers) {
		if (layer.hide) continue
		if (layer.group) groups.set(layer.group, [...(groups.get(layer.group) ?? []), layer])
		const name = layer.name ?? 'Shape'
		names.set(name, [...(names.get(name) ?? []), layer])
	}
	for (const [name, layers] of names) if (!groups.has(name)) groups.set(name, layers)
	return [...groups]
}

export function useGuideBoxes(
	skin: CanvasSkin,
	m: Metrics,
	view: View,
	/** where the Studio's own top left sits in the window */
	origin: { x: number; y: number }
) {
	const running = useGuideStore((s) => s.running)
	const registered = useRef(new Set<string>())

	useEffect(() => {
		const { register } = useGuideStore.getState()
		const next = new Map<string, GuideRect>()
		if (running) {
			const t = designTransform(m.width, m.height)
			/** the part of a design area that is on screen, in window coordinates */
			const add = (id: string, area: Area) => {
				const box = onScreen(m, t, view, area)
				const left = Math.max(0, box.x)
				const top = Math.max(0, box.y)
				const width = Math.min(m.width, box.x + box.width) - left
				const height = Math.min(m.height, box.y + box.height) - top
				if (width > 0 && height > 0)
					next.set(id, { x: left + origin.x, y: top + origin.y, width, height })
			}
			add('canvas', { x: CANVAS.width / 2, y: CANVAS.height / 2, w: CANVAS.width, h: CANVAS.height })
			for (const [name, layers] of namedParts(skin)) {
				const area = areaOf(layers)
				if (area) add(`part:${name}`, area)
			}
		}
		for (const id of registered.current) if (!next.has(id)) register(id, null)
		for (const [id, rect] of next) register(id, rect)
		registered.current = new Set(next.keys())
	}, [running, skin, m, view, origin])

	useEffect(() => {
		const mine = registered
		return () => {
			for (const id of mine.current) useGuideStore.getState().register(id, null)
		}
	}, [])
}

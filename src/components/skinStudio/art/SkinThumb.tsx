/**
 * A still, simplified picture of a skin or a few of its parts: outlines in their
 * main colours. Cheap enough to show several at once.
 */
import React, { useMemo } from 'react'
import { Canvas, ClipOp, Picture, Skia, createPicture, type SkCanvas } from '@shopify/react-native-skia'
import { copiesOf, outlineOf } from '../../../canvas/geometry'
import { CANVAS, backgroundLayer, resolveLayer, type CanvasLayer } from '../../../canvas/types'
import type { Area } from '../selection'
import { blend, fill, line, pathOf } from './brush'
import { MATERIAL_LOOKS } from './materials'

const FULL: Area = { x: CANVAS.width / 2, y: CANVAS.height / 2, w: CANVAS.width, h: CANVAS.height }

/** the two colours that stand for a layer's material */
function tones(l: CanvasLayer): [string, string] {
	if (l.mat === 'color') return [l.c1, l.c1]
	if (l.mat === 'chrome') return ['#eef1f5', '#6b7280']
	const known = MATERIAL_LOOKS[l.mat]
	// ready skins tint their materials, so their own colours come first
	return [l.c1 || known?.c1 || '#888888', l.c2 || known?.c2 || '#333333']
}

/** a sketch of each live part, so a gauge doesn't look like a row of bars */
function drawMeter(canvas: SkCanvas, l: CanvasLayer) {
	const size = Math.min(l.w, l.h)
	const thin = line(l.m1, Math.max(1.5, size * 0.035), l.o)
	if (l.meter === 'vu') {
		const pivot = l.h * 0.36
		const radius = Math.min(l.w * 0.46, l.h * 0.72)
		const dial = Skia.Path.Make()
		dial.addArc(Skia.XYWHRect(-radius, pivot - radius, radius * 2, radius * 2), -140, 100)
		canvas.drawPath(dial, thin)
		canvas.drawLine(0, pivot, radius * 0.45, pivot - radius * 0.9, line(l.m2, Math.max(2, size * 0.05), l.o))
		canvas.drawCircle(0, pivot, size * 0.06, fill(l.m1, l.o))
	} else if (l.meter === 'ring' || l.meter === 'radar' || l.meter === 'orbit' || l.meter === 'spiral') {
		for (const k of l.meter === 'ring' ? [0.46] : [0.16, 0.31, 0.46]) canvas.drawCircle(0, 0, size * k, thin)
		canvas.drawCircle(0, -size * 0.46, size * 0.05, fill(l.m2, l.o))
	} else if (l.meter === 'reel') {
		canvas.drawCircle(0, 0, size * 0.42, fill(l.m2, l.o))
		canvas.drawCircle(0, 0, size * 0.28, line(l.m1, size * 0.06, l.o))
	} else if (l.meter === 'bar' || l.meter === 'sparks') {
		canvas.drawLine(-l.w / 2, 0, l.w / 2, 0, line(l.m2, 4, l.o * 0.5))
		canvas.drawLine(-l.w / 2, 0, 0, 0, line(l.m1, 5, l.o))
		canvas.drawCircle(0, 0, 6, fill(l.m1, l.o))
	} else {
		const paint = fill(l.m1, l.o)
		const n = 7
		for (let i = 0; i < n; i++) {
			const h = l.h * (0.3 + 0.6 * Math.abs(Math.sin(i * 1.7 + l.seed)))
			canvas.drawRect(Skia.XYWHRect(-l.w / 2 + (i * l.w) / n, l.h / 2 - h, (l.w / n) * 0.65, h), paint)
		}
	}
}

function drawLayer(canvas: SkCanvas, l: CanvasLayer) {
	const [a, b] = tones(l)
	for (const copy of copiesOf(l)) {
		canvas.save()
		canvas.translate(copy.x, copy.y)
		canvas.rotate(copy.r, 0, 0)
		canvas.scale(copy.fx, copy.fy)
		if (l.type === 'text') {
			const words = l.bind ? 11 : Math.max(2, l.text.length)
			const w = Math.min(l.w, words * l.size * 0.55)
			const h = l.size * 0.55
			canvas.drawRRect(
				Skia.RRectXY(Skia.XYWHRect(-w / 2, -h / 2, w, h), h / 3, h / 3),
				fill(l.c1, l.o * 0.85)
			)
		} else if (l.type === 'meter') {
			drawMeter(canvas, l)
		} else {
			const outline = outlineOf(l)
			const path = pathOf(outline.polys, outline.evenOdd)
			if (l.mat !== 'none') {
				const paint = blend([a, b], 0, -outline.hy, 0, outline.hy)
				paint.setAlphaf(l.mat === 'glass' || l.mat === 'acrylic' ? l.o * 0.55 : l.o)
				canvas.drawPath(path, paint)
			}
			if (l.strokeW > 0) canvas.drawPath(path, line(l.strokeC, l.strokeW, l.o))
		}
		canvas.restore()
	}
}

export const SkinThumb = React.memo(function SkinThumb({
	layers,
	bg,
	width,
	height,
	frame = FULL,
}: {
	layers: Partial<CanvasLayer>[]
	/** left out to show parts on their own */
	bg?: Partial<CanvasLayer>
	width: number
	height: number
	/** the part of the design surface to show */
	frame?: Area
}) {
	const picture = useMemo(
		() =>
			createPicture((canvas) => {
				const scale = Math.min(width / Math.max(1, frame.w), height / Math.max(1, frame.h))
				canvas.translate(width / 2 - frame.x * scale, height / 2 - frame.y * scale)
				canvas.scale(scale, scale)
				if (bg) {
					const surface = Skia.XYWHRect(0, 0, CANVAS.width, CANVAS.height)
					const corner = 10 / scale
					canvas.clipRRect(Skia.RRectXY(surface, corner, corner), ClipOp.Intersect, true)
					drawLayer(canvas, backgroundLayer(bg))
				}
				for (const partial of layers) {
					const l = resolveLayer(partial)
					if (!l.hide) drawLayer(canvas, l)
				}
			}),
		[layers, bg, width, height, frame.x, frame.y, frame.w, frame.h]
	)

	return (
		<Canvas style={{ width: Math.max(1, width), height: Math.max(1, height) }}>
			<Picture picture={picture} />
		</Canvas>
	)
})

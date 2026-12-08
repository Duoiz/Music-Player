/** Still pictures of shapes, edge warps and live parts. */
import React, { useMemo } from 'react'
import { Canvas, Picture, Skia, createPicture, type SkCanvas } from '@shopify/react-native-skia'
import { outlineOf } from '../../../canvas/geometry'
import { resolveLayer, type MeterName, type ShapeName, type WarpName } from '../../../canvas/types'
import { STUDIO } from '../../studio/controls'
import { fill, line, pathOf } from './brush'

function Still({ width, height, draw }: { width: number; height: number; draw: (g: SkCanvas) => void }) {
	const picture = createPicture(draw)
	return (
		<Canvas style={{ width: Math.max(1, width), height: Math.max(1, height) }}>
			<Picture picture={picture} />
		</Canvas>
	)
}

export const ShapeArt = React.memo(function ShapeArt({
	shape,
	warp = '',
	width,
	height,
	color = STUDIO.text,
}: {
	shape: ShapeName
	warp?: WarpName
	width: number
	height: number
	color?: string
}) {
	const side = Math.max(8, Math.min(width, height) - (warp ? 14 : 4))
	const outline = useMemo(
		() =>
			outlineOf(
				resolveLayer({
					shape,
					warp,
					warpAmt: 0.55,
					warpN: 10,
					w: side,
					h: side,
					corner: side * 0.28,
					inner: shape === 'ring' || shape === 'frame' ? 0.64 : 0.5,
					sides: shape === 'gear' ? 10 : 6,
				})
			),
		[shape, warp, side]
	)
	return (
		<Still
			width={width}
			height={height}
			draw={(g) => {
				g.translate(width / 2, height / 2)
				g.drawPath(pathOf(outline.polys, outline.evenOdd), fill(color))
			}}
		/>
	)
})

function paintMeter(g: SkCanvas, meter: MeterName, w: number, h: number) {
	const a = STUDIO.accent
	const b = '#ff4fa3'
	const r = Math.min(w, h) * 0.42
	const wave = (i: number) => 0.25 + 0.7 * Math.abs(Math.sin(i * 1.9 + 0.6))
	const oval = (radius: number) => Skia.XYWHRect(-radius, -radius, radius * 2, radius * 2)
	const arc = (radius: number, from: number, sweep: number, color: string, width: number) => {
		const path = Skia.Path.Make()
		path.addArc(oval(radius), from, sweep)
		g.drawPath(path, line(color, width))
	}
	g.translate(w / 2, h / 2)
	const bw = Math.min(w, h * 1.8)
	if (meter === 'bars' || meter === 'mirror' || meter === 'pixels') {
		const n = 8
		for (let i = 0; i < n; i++) {
			const tall = wave(i) * h * 0.84
			const x = -bw / 2 + (i * bw) / n
			if (meter === 'pixels')
				for (let y = 0; y < tall; y += 7)
					g.drawRect(Skia.XYWHRect(x, h * 0.42 - y - 5, (bw / n) * 0.7, 5), fill(y > h * 0.5 ? b : a))
			else {
				const y = meter === 'mirror' ? -tall / 2 : h * 0.42 - tall
				g.drawRect(Skia.XYWHRect(x, y, (bw / n) * 0.6, tall), fill(a))
			}
		}
	} else if (meter === 'line') {
		const path = Skia.Path.Make()
		for (let i = 0; i <= 40; i++) {
			const x = -bw / 2 + (i * bw) / 40
			const y = Math.sin(i * 0.65) * Math.sin(i * 0.12) * h * 0.4
			if (i) path.lineTo(x, y)
			else path.moveTo(x, y)
		}
		g.drawPath(path, line(a, 2.2))
	} else if (meter === 'dots' || meter === 'sparks') {
		for (let i = 0; i < 8; i++) {
			const x = -bw / 2 + ((i + 0.5) * bw) / 8
			if (meter === 'dots')
				for (let k = 0; k < 4; k++)
					g.drawCircle(x, h * 0.3 - k * h * 0.2, 2.4, fill(a, wave(i) * 4 > k ? 1 : 0.2))
			else g.drawCircle(x, Math.sin(i * 1.3) * h * 0.25, 1.5 + i * 0.45, fill(i > 5 ? b : a, 0.35 + i * 0.09))
		}
	} else if (meter === 'radar') {
		for (const k of [1, 0.65, 0.3]) g.drawCircle(0, 0, r * k, line(a, 1.2, 0.5))
		g.drawLine(0, 0, r * 0.8, -r * 0.6, line(a, 2))
		g.drawCircle(-r * 0.4, r * 0.3, 3, fill(b))
	} else if (meter === 'vu') {
		g.translate(0, r * 0.45)
		arc(r * 1.1, 215, 110, a, 3)
		arc(r * 1.1, 300, 25, b, 4)
		g.drawLine(0, 0, r * 0.4, -r * 0.95, line(STUDIO.text, 2.2))
		g.drawCircle(0, 0, 3.5, fill(STUDIO.text))
	} else if (meter === 'reel') {
		g.drawCircle(0, 0, r, line(a, 3))
		g.drawCircle(0, 0, r * 0.25, fill(a))
		for (let i = 0; i < 3; i++) {
			const t = (i * Math.PI * 2) / 3
			g.drawCircle(Math.cos(t) * r * 0.6, Math.sin(t) * r * 0.6, r * 0.18, fill(a, 0.6))
		}
	} else if (meter === 'ring') {
		g.drawCircle(0, 0, r, line(a, 3, 0.25))
		arc(r, -90, 245, a, 4)
	} else if (meter === 'bar') {
		g.drawLine(-bw * 0.45, 0, bw * 0.45, 0, line(a, 4, 0.3))
		g.drawLine(-bw * 0.45, 0, bw * 0.1, 0, line(a, 4))
		g.drawCircle(bw * 0.1, 0, 6, fill(STUDIO.text))
	} else if (meter === 'neural') {
		const nodes: [number, number][] = [[-0.8, -0.3], [-0.35, 0.55], [0, -0.65], [0.4, 0.25], [0.85, -0.35]]
		nodes.forEach(([x, y], i) => {
			for (const [x2, y2] of nodes.slice(i + 1, i + 3)) g.drawLine(x * r, y * r, x2 * r, y2 * r, line(a, 1, 0.5))
			g.drawCircle(x * r, y * r, 3.5, fill(i % 2 ? b : a))
		})
	} else if (meter === 'spiral') {
		for (let i = 0; i < 40; i++) {
			const t = i * 0.45
			const k = (i / 40) * r
			g.drawCircle(Math.cos(t) * k, Math.sin(t) * k, 1 + i * 0.07, fill(i % 3 ? a : b))
		}
	} else {
		g.drawCircle(0, 0, r * 0.22, fill(a))
		for (let i = 1; i <= 2; i++) {
			g.drawCircle(0, 0, r * 0.5 * i, line(a, 1, 0.4))
			g.drawCircle(Math.cos(i * 2.2) * r * 0.5 * i, Math.sin(i * 2.2) * r * 0.5 * i, 4, fill(b))
		}
	}
}

export const MeterArt = React.memo(function MeterArt({
	meter,
	width,
	height,
}: {
	meter: MeterName
	width: number
	height: number
}) {
	return <Still width={width} height={height} draw={(g) => paintMeter(g, meter, width, height)} />
})

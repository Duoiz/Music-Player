/** A still swatch that hints at each material, drawn from the part's two colours. */
import React, { useMemo } from 'react'
import { Canvas, ClipOp, Picture, Skia, createPicture, type SkCanvas } from '@shopify/react-native-skia'
import type { MaterialName } from '../../../canvas/types'
import { STUDIO } from '../../studio/controls'
import { blend, fill, line, orb } from './brush'
import { MATERIAL_LOOKS } from './materials'

function paintSwatch(g: SkCanvas, mat: MaterialName, a: string, b: string, w: number, h: number) {
	const box = Skia.XYWHRect(0, 0, w, h)
	const base = (colors: string[], slant = 0) => g.drawRect(box, blend(colors, 0, 0, w * slant, h))
	const dots = (color: string, count: number, radius: number, alpha: number) => {
		for (let i = 0; i < count; i++)
			g.drawCircle(((i * 47.3) % 101) * (w / 101), ((i * 71.9) % 89) * (h / 89), radius, fill(color, alpha))
	}
	const rows = (color: string, gap: number, width: number, alpha: number) => {
		for (let y = gap / 2; y < h; y += gap) g.drawLine(0, y, w, y, line(color, width, alpha))
	}
	const columns = (color: string, gap: number, width: number, alpha: number) => {
		for (let x = gap / 2; x < w; x += gap) g.drawLine(x, 0, x, h, line(color, width, alpha))
	}
	const slashes = (color: string, gap: number, width: number) => {
		for (let x = -h; x < w; x += gap) g.drawLine(x, h, x + h, 0, line(color, width))
	}
	const shine = (alpha: number) =>
		g.drawOval(Skia.XYWHRect(-w * 0.15, -h * 0.45, w * 1.05, h * 0.8), fill('#ffffff', alpha))

	if (mat === 'color') base([a, a])
	else if (mat === 'gradient') base([a, b])
	else if (mat === 'radial') g.drawRect(box, orb(a, b, w * 0.4, h * 0.35, Math.max(w, h) * 0.75))
	else if (mat === 'glass') {
		base(['#26324f', '#0d1224'], 1)
		dots(a, 5, h * 0.2, 0.8)
		g.drawRect(box, fill('#ffffff', 0.14))
		shine(0.22)
	} else if (mat === 'acrylic') {
		base(['#1d2639', '#101728'])
		g.drawRect(box, fill(a, 0.45))
		slashes('rgba(255,255,255,0.28)', w * 0.45, w * 0.1)
	} else if (mat === 'holo') {
		base(['#ff9ad5', '#ffe89a', '#9dffd0', '#9ad2ff', '#d3a4ff'], 1)
		shine(0.2)
	} else if (mat === 'water') {
		base([a, b])
		for (let i = 0; i < 4; i++)
			g.drawCircle(w * (0.2 + i * 0.22), h * (i % 2 ? 0.65 : 0.35), h * 0.18, line('#ffffff', 1.5, 0.55))
	} else if (mat === 'chrome') base(['#ffffff', b, a, '#2f343d', a], 0.3)
	else if (mat === 'brushed') {
		base([a, b])
		rows('#ffffff', 3, 0.7, 0.35)
	} else if (mat === 'brass') base(['#fff0bd', a, '#f7d983', b, a], 0.4)
	else if (mat === 'carbon') {
		base([b, b])
		const cell = Math.max(4, h / 8)
		for (let x = 0; x < w; x += cell)
			for (let y = (Math.round(x / cell) % 2) * cell; y < h; y += cell * 2)
				g.drawRect(Skia.XYWHRect(x, y, cell, cell), fill(a, 0.85))
	} else if (mat === 'wood') {
		base([a, a])
		for (let i = 0; i < 7; i++)
			g.drawOval(Skia.XYWHRect(-w * 0.5 + i * 3, h * 0.1 + i * h * 0.16, w * 1.9, h * (0.5 + i * 0.1)), line(b, 2, 0.7))
	} else if (mat === 'stone') {
		base([a, b], 1)
		dots('#000000', 40, 1.2, 0.35)
		dots('#ffffff', 22, 0.9, 0.35)
	} else if (mat === 'leather') {
		base([a, b])
		dots('#000000', 90, 1.4, 0.25)
	} else if (mat === 'paper') {
		base([a, b], 1)
		dots('#6b5a38', 60, 0.7, 0.35)
	} else if (mat === 'crt') {
		g.drawRect(box, orb(b, a, w / 2, h / 2, Math.max(w, h) * 0.6))
		rows('#000000', 4, 1.6, 0.45)
	} else if (mat === 'grid') {
		base([b, b])
		rows(a, h / 4, 1, 0.9)
		columns(a, h / 4, 1, 0.9)
	} else if (mat === 'scanlines') {
		base([a, b])
		rows('#000000', 5, 2.2, 0.55)
	} else if (mat === 'stars') {
		base(['#0b1030', '#03040d'])
		dots('#ffffff', 28, 0.9, 0.9)
		dots(a, 6, 2, 0.9)
	} else if (mat === 'halftone') {
		base([b, b])
		for (let x = 4; x < w; x += 8)
			for (let y = 4; y < h; y += 8) g.drawCircle(x, y, 0.8 + (3 * y) / h, fill(a))
	} else if (mat === 'stripes') {
		base([b, b])
		slashes(a, 14, 6)
	} else if (mat === 'plaid') {
		base([b, b])
		columns(a, w / 3, w / 9, 0.55)
		rows(a, h / 3, h / 9, 0.55)
		columns('#ffffff', w / 3, 1, 0.5)
		rows('#ffffff', h / 3, 1, 0.5)
	} else if (mat === 'hazard') {
		base([a, a])
		slashes(b, h * 0.55, h * 0.2)
	} else if (mat === 'sunset') {
		base(['#2a0f4d', '#c2347e', '#ff8a3d'])
		g.drawCircle(w / 2, h * 0.62, h * 0.34, blend(['#ffe27a', '#ff4f81'], 0, h * 0.28, 0, h * 0.95))
		for (let i = 0; i < 4; i++)
			g.drawRect(Skia.XYWHRect(0, h * (0.64 + i * 0.09), w, 1 + i), fill('#5a1650'))
	} else if (mat === 'vinyl') {
		base(['#0c0c10', '#1c1c22'], 1)
		for (let r = h * 0.14; r < h * 0.62; r += 4) g.drawCircle(w / 2, h / 2, r, line('#ffffff', 0.7, 0.2))
		g.drawCircle(w / 2, h / 2, h * 0.12, fill(a))
	} else if (mat === 'cover') {
		base([a, b], 1)
		g.drawCircle(w * 0.42, h * 0.66, h * 0.13, fill('#ffffff'))
		g.drawLine(w * 0.42 + h * 0.11, h * 0.66, w * 0.42 + h * 0.11, h * 0.24, line('#ffffff', 3))
		g.drawLine(w * 0.42 + h * 0.11, h * 0.24, w * 0.66, h * 0.34, line('#ffffff', 3))
	} else {
		// empty: a dashed corner-to-corner mark
		slashes(STUDIO.muted, w, 1.5)
		g.drawRect(box, line(STUDIO.muted, 3, 0.8))
	}
}

export const MaterialArt = React.memo(function MaterialArt({
	mat,
	c1,
	c2,
	width,
	height,
}: {
	mat: MaterialName
	c1: string
	c2: string
	width: number
	height: number
}) {
	const picture = useMemo(
		() =>
			createPicture((canvas) => {
				const corner = Math.min(14, height / 3)
				canvas.clipRRect(
					Skia.RRectXY(Skia.XYWHRect(0, 0, width, height), corner, corner),
					ClipOp.Intersect,
					true
				)
				const known = MATERIAL_LOOKS[mat]
				paintSwatch(canvas, mat, known?.c1 ?? c1, known?.c2 ?? c2, width, height)
			}),
		[mat, c1, c2, width, height]
	)
	return (
		<Canvas style={{ width: Math.max(1, width), height: Math.max(1, height) }}>
			<Picture picture={picture} />
		</Canvas>
	)
})

/** Small Skia helpers for the still previews on tiles. */
import { FillType, PaintStyle, Skia, StrokeCap, TileMode, type SkPaint } from '@shopify/react-native-skia'
import type { Polygon } from '../../../canvas/geometry'

export function fill(color: string, alpha?: number): SkPaint {
	const paint = Skia.Paint()
	paint.setAntiAlias(true)
	paint.setColor(Skia.Color(color))
	if (alpha !== undefined) paint.setAlphaf(alpha)
	return paint
}

export function line(color: string, width: number, alpha?: number): SkPaint {
	const paint = fill(color, alpha)
	paint.setStyle(PaintStyle.Stroke)
	paint.setStrokeWidth(width)
	paint.setStrokeCap(StrokeCap.Round)
	return paint
}

/** a blend from (x0, y0) to (x1, y1) */
export function blend(colors: string[], x0: number, y0: number, x1: number, y1: number): SkPaint {
	const paint = fill(colors[0])
	paint.setShader(
		Skia.Shader.MakeLinearGradient(
			{ x: x0, y: y0 },
			{ x: x1, y: y1 },
			colors.map((c) => Skia.Color(c)),
			null,
			TileMode.Clamp
		)
	)
	return paint
}

export function orb(inner: string, outer: string, x: number, y: number, radius: number): SkPaint {
	const paint = fill(inner)
	paint.setShader(
		Skia.Shader.MakeRadialGradient(
			{ x, y },
			Math.max(1, radius),
			[Skia.Color(inner), Skia.Color(outer)],
			null,
			TileMode.Clamp
		)
	)
	return paint
}

export function pathOf(polys: Polygon[], evenOdd = true) {
	const path = Skia.Path.Make()
	for (const poly of polys) {
		poly.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
		path.close()
	}
	if (evenOdd) path.setFillType(FillType.EvenOdd)
	return path
}

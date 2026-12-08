/**
 * What the pieces around the renderer agree on: how a skin canvas is asked to
 * draw, and how screen points relate to the 360×760 design surface.
 */
import type { SharedValue } from 'react-native-reanimated'
import { CANVAS, type CanvasSkin } from './types'

export interface FrameStats {
	/** frames shown during the last second */
	fps: number
	/** longest wait between two frames since the count began, in ms */
	worst: number
	/** share of frames that took longer than 25 ms */
	slowShare: number
	/** longest time spent recording one frame, in ms */
	draw: number
}

/**
 * A change shown on top of the skin while a finger is still down, applied on the
 * UI thread so nothing is repainted. Design units and degrees. `ids` lists the
 * layers that move together; scale and rotate act around (cx, cy).
 */
export interface LayerAdjust {
	ids: string[]
	dx: number
	dy: number
	scale: number
	rotate: number
	cx: number
	cy: number
}

export const NO_ADJUST: LayerAdjust = { ids: [], dx: 0, dy: 0, scale: 1, rotate: 0, cx: 0, cy: 0 }

export interface SkinCanvasProps {
	skin: CanvasSkin
	/** size of the view; the design surface is fitted inside and centred */
	width: number
	height: number
	/** 'live' follows the real player; 'demo' plays a made-up song so it always moves */
	source?: 'live' | 'demo'
	/** false stops the frame loop and keeps the last picture (offscreen pages) */
	active?: boolean
	/** while editing, layers are kept apart so one change repaints only that layer */
	editing?: boolean
	adjust?: SharedValue<LayerAdjust>
	/** called once a second */
	onStats?: (stats: FrameStats) => void
	/** how long painting the whole skin took, in ms */
	onPrepared?: (ms: number) => void
}

export interface DesignTransform {
	/** screen units per design unit */
	scale: number
	offsetX: number
	offsetY: number
}

export function designTransform(width: number, height: number): DesignTransform {
	const scale = Math.max(0, Math.min(width / CANVAS.width, height / CANVAS.height))
	return {
		scale,
		offsetX: (width - CANVAS.width * scale) / 2,
		offsetY: (height - CANVAS.height * scale) / 2,
	}
}

export const toDesign = (t: DesignTransform, x: number, y: number) => ({
	x: (x - t.offsetX) / t.scale,
	y: (y - t.offsetY) / t.scale,
})

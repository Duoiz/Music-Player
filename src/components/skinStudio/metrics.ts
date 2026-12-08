/** Where the panel and the bubbles sit on a screen of a given size. Pure. */
import { LEFT_BUBBLES, RIGHT_BUBBLES, type BubbleId } from '../../stores/guideStore'

export interface Insets {
	top: number
	bottom: number
	left: number
	right: number
}

export interface Metrics {
	width: number
	height: number
	insets: Insets
	/** how much of the bottom an open panel takes, safe area included */
	panelHeight: number
	panel: { left: number; top: number; width: number; height: number }
	bubble: number
	gap: number
	/** top of both bubble columns with and without a panel */
	openTop: number
	restTop: number
}

const MARGIN = 8
const SIDE = 10

export function studioMetrics(width: number, height: number, insets: Insets): Metrics {
	const panelHeight = Math.round(Math.min(height * 0.46, 440))
	const bottom = insets.bottom + 6
	const panel = {
		left: MARGIN,
		top: height - panelHeight,
		width: width - MARGIN * 2,
		height: panelHeight - bottom,
	}

	// the taller column has to fit above an open panel
	const count = Math.max(LEFT_BUBBLES.length, RIGHT_BUBBLES.length)
	const room = height - panelHeight - insets.top - 12
	const gap = room < 360 ? 6 : 10
	const bubble = Math.max(38, Math.min(52, Math.floor((room - gap * (count - 1)) / count)))
	const column = bubble * count + gap * (count - 1)

	return {
		width,
		height,
		insets,
		panelHeight,
		panel,
		bubble,
		gap,
		openTop: insets.top + 6 + Math.max(0, (room - column) / 2),
		restTop: Math.max(insets.top + 6, (height - column) / 2),
	}
}

export const sideOf = (id: BubbleId): 'left' | 'right' =>
	(LEFT_BUBBLES as readonly string[]).includes(id) ? 'left' : 'right'

export function bubbleSpot(m: Metrics, id: BubbleId, open: boolean) {
	const left = sideOf(id) === 'left'
	const index = (left ? LEFT_BUBBLES : RIGHT_BUBBLES).indexOf(id as never)
	return {
		left: left ? m.insets.left + SIDE : m.width - m.insets.right - SIDE - m.bubble,
		top: (open ? m.openTop : m.restTop) + index * (m.bubble + m.gap),
	}
}

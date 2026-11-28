/**
 * Maths for the Now Playing drum. Positions are measured in cards: whole
 * numbers are resting places, and the drum wraps, so any whole number maps to
 * a song. Marked as worklets so gestures can use them on the UI thread.
 */

/** Cards kept alive on each side of the front one. */
export const SIDE_CARDS = 3

/** Most cards one flick can travel. */
export const MAX_FLICK = 6

/** How far ahead of the finger a release is projected, in seconds. */
const FLICK_SECONDS = 0.18

export function wrapIndex(slot: number, length: number): number {
	'worklet'
	if (length <= 0) return 0
	return ((slot % length) + length) % length
}

/** The resting place closest to `position` that shows the song at `index`. */
export function nearestSlot(position: number, index: number, length: number): number {
	'worklet'
	if (length <= 0) return 0
	return index + length * Math.round((position - index) / length)
}

/**
 * Where a released drag should come to rest. `velocity` is in cards per second;
 * a quick flick carries further, but never more than MAX_FLICK from the start.
 */
export function snapTarget(position: number, velocity: number, start: number): number {
	'worklet'
	let target = Math.round(position + velocity * FLICK_SECONDS)
	// a deliberate flick always moves at least one card
	if (target === start && Math.abs(velocity) > 1.2) target = start + (velocity > 0 ? 1 : -1)
	return Math.min(start + MAX_FLICK, Math.max(start - MAX_FLICK, target))
}

/** The resting places worth rendering around the front one. */
export function visibleSlots(center: number, length: number): number[] {
	if (length <= 0) return []
	if (length === 1) return [0]
	// with only a few songs, don't show the same one on both sides more than needed
	const side = Math.min(SIDE_CARDS, Math.max(1, length - 1))
	const slots: number[] = []
	for (let s = center - side; s <= center + side; s++) slots.push(s)
	return slots
}

export interface CardPose {
	translateX: number
	scale: number
	rotateY: number
	/** 1 at the front, falling towards 0 as the card goes round the back */
	facing: number
}

const PERSPECTIVE_DEPTH = 850

/** Where a card sits when it is `offset` cards from the front. */
export function cardPose(offset: number, spread: number, cardWidth: number): CardPose {
	'worklet'
	const angle = Math.max(-165, Math.min(165, offset * spread))
	const rad = (angle * Math.PI) / 180
	const radius = cardWidth / 2 / Math.tan((spread * Math.PI) / 360) + 35
	const x = radius * Math.sin(rad)
	const z = radius * Math.cos(rad)
	const scale = PERSPECTIVE_DEPTH / (PERSPECTIVE_DEPTH + (radius - z))
	return {
		translateX: x * scale,
		scale,
		rotateY: angle,
		facing: (Math.cos(rad) + 1) / 2,
	}
}

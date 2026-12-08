/** How the Studio feels: its haptics, its springs and a gentle brake for live changes. */
import * as Haptics from 'expo-haptics'

const quiet = () => {}

export const buzz = {
	tick: () => {
		Haptics.selectionAsync().catch(quiet)
	},
	pop: () => {
		Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(quiet)
	},
	grab: () => {
		Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(quiet)
	},
	done: () => {
		Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet)
	},
	no: () => {
		Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(quiet)
	},
}

/** bouncy, for bubbles and tiles */
export const BOUNCE = { mass: 0.8, damping: 13, stiffness: 190 }
/** smooth with a little life, for the canvas */
export const GLIDE = { mass: 1, damping: 19, stiffness: 170 }

/**
 * Passes a stream of values on at most once every `ms`, always ending on the
 * latest one, so dragging doesn't repaint and re-save the skin on every touch.
 */
export function throttle<T>(run: (value: T) => void, ms = 50) {
	let last = 0
	let timer: ReturnType<typeof setTimeout> | undefined
	let waiting: { value: T } | null = null
	const flush = () => {
		clearTimeout(timer)
		timer = undefined
		if (!waiting) return
		const { value } = waiting
		waiting = null
		last = Date.now()
		run(value)
	}
	const push = (value: T) => {
		waiting = { value }
		const rest = ms - (Date.now() - last)
		if (rest <= 0) flush()
		else if (!timer) timer = setTimeout(flush, rest)
	}
	return { push, flush }
}

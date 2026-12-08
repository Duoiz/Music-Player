import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

/** whether the phone asks for less motion, and whether a screen reader is on */
export function useStillness() {
	const atStart = useReducedMotion()
	const [still, setStill] = useState(atStart)
	const [reading, setReading] = useState(false)

	useEffect(() => {
		let alive = true
		AccessibilityInfo.isReduceMotionEnabled()
			.then((on) => alive && setStill(on))
			.catch(() => {})
		AccessibilityInfo.isScreenReaderEnabled()
			.then((on) => alive && setReading(on))
			.catch(() => {})
		const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill)
		const reader = AccessibilityInfo.addEventListener('screenReaderChanged', setReading)
		return () => {
			alive = false
			motion.remove()
			reader.remove()
		}
	}, [])

	return { still, reading }
}

import React, { useCallback, useEffect, useRef } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { useGuideStore } from '../../stores/guideStore'

/**
 * Tells the walkthrough where something is on screen. Measures again shortly
 * after layout, because panels and bubbles slide into place.
 */
export function GuideTarget({
	id,
	style,
	children,
}: {
	id: string
	style?: StyleProp<ViewStyle>
	children: React.ReactNode
}) {
	const view = useRef<View>(null)
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
	const running = useGuideStore((s) => s.running)

	const measure = useCallback(() => {
		const report = () =>
			view.current?.measureInWindow((x, y, width, height) => {
				if (width > 0 && height > 0) useGuideStore.getState().register(id, { x, y, width, height })
			})
		report()
		clearTimeout(timer.current)
		timer.current = setTimeout(report, 450)
	}, [id])

	useEffect(() => {
		if (running) measure()
	}, [running, measure])

	useEffect(
		() => () => {
			clearTimeout(timer.current)
			useGuideStore.getState().register(id, null)
		},
		[id]
	)

	return (
		<View ref={view} style={style} onLayout={measure} collapsable={false}>
			{children}
		</View>
	)
}

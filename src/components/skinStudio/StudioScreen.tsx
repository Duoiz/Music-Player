/**
 * The Skin Studio: the skin full screen, round bubbles at the sides, and a bento
 * panel that rises when one is chosen. The walkthrough, when due, sits on top.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useFocusEffect, useIsFocused, useNavigation, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BLANK_SKIN } from '../../canvas/library'
import { useCanvasSkinStore } from '../../stores/canvasSkinStore'
import { useGuideStore } from '../../stores/guideStore'
import { STUDIO } from '../studio/controls'
import { Bubbles } from './bubbles/Bubbles'
import { studioMetrics } from './metrics'
import { Burst } from './overlays/Burst'
import { Picker } from './overlays/Picker'
import { TextSheet } from './overlays/TextSheet'
import { Toast } from './overlays/Toast'
import { Panel } from './panel/Panel'
import { Stage } from './stage/Stage'
import { useStudioUi } from './ui'
import { useOpening } from './useOpening'
import { Walkthrough } from './wizard/Walkthrough'

/** takes back one layer of what is open; false when only the Studio is left */
function stepBack(): boolean {
	const ui = useStudioUi.getState()
	if (ui.picker) ui.pickColour(null)
	else if (ui.typing) ui.typeText(null)
	else if (ui.panel && ui.trail.length) ui.back()
	else if (ui.panel) ui.openPanel(null)
	else if (ui.test) ui.setTest(false)
	else return false
	return true
}

export function StudioScreen() {
	const router = useRouter()
	const { width, height } = useWindowDimensions()
	const insets = useSafeAreaInsets()
	const m = useMemo(() => studioMetrics(width, height, insets), [width, height, insets])

	// a new visit starts with nothing open; this runs before the skin is opened
	useEffect(() => {
		useStudioUi.getState().reset()
		return () => {
			useStudioUi.getState().reset()
			useGuideStore.getState().stop()
		}
	}, [])

	const ready = useOpening()
	const draft = useCanvasSkinStore((s) => s.draft)
	const tutorialDone = useCanvasSkinStore((s) => s.tutorialDone)
	const skin = draft ?? BLANK_SKIN
	const focused = useIsFocused()

	const navigation = useNavigation()
	const leave = useCallback(() => {
		// a remix from the showcase can stack one Studio on another; leave them together
		const routes = navigation.getState()?.routes ?? []
		let studios = 1
		while (routes[routes.length - 1 - studios]?.name === 'skin-studio') studios++
		if (!router.canGoBack() || (studios > 1 && studios >= routes.length))
			router.replace('/(tabs)/themes')
		else if (studios > 1) router.dismiss(studios)
		else router.back()
	}, [navigation, router])

	useFocusEffect(
		useCallback(() => {
			const back = BackHandler.addEventListener('hardwareBackPress', () => {
				// during the walkthrough, back always leaves; progress is kept
				if (useGuideStore.getState().running || !stepBack()) leave()
				return true
			})
			return () => back.remove()
		}, [leave])
	)

	const finished = useCallback(
		(savedId: string) => router.replace(`/skin-showcase?finished=${encodeURIComponent(savedId)}`),
		[router]
	)

	const root = useRef<View>(null)
	const [origin, setOrigin] = useState({ x: 0, y: 0 })
	const locate = () =>
		root.current?.measureInWindow((x, y) =>
			setOrigin((was) => (was.x === x && was.y === y ? was : { x, y }))
		)

	return (
		<View ref={root} style={styles.screen} onLayout={locate} collapsable={false}>
			<StatusBar style="light" />
			{ready && <Stage skin={skin} m={m} origin={origin} active={focused} />}
			<Panel m={m} />
			<Bubbles m={m} onClose={leave} />
			<Toast m={m} />
			{/* only the Studio in front takes typing, if two are ever stacked */}
			{focused && <Picker m={m} skin={skin} />}
			{focused && <TextSheet m={m} />}
			<Burst m={m} />
			{/* last, so it lies over everything; it leaves the close bubble touchable */}
			{ready && !tutorialDone && <Walkthrough onFinished={finished} />}
		</View>
	)
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: STUDIO.bg },
})

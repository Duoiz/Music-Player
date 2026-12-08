/** The big finish: the skin that was just built, running. */
import React, { useEffect } from 'react'
import { AccessibilityInfo, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated'
import { SkinCanvas } from '../../../canvas/SkinCanvas'
import { CANVAS, type CanvasSkin } from '../../../canvas/types'
import { STUDIO } from '../../studio/controls'
import { Confetti } from '../showcase/Confetti'
import { FINAL_NAME } from './lesson'
import type { Rect } from './places'

/** room taken by the words and the button */
const WORDS_HEIGHT = 250

export function Finale({
	skin,
	screen,
	insets,
	kept,
	still,
	onNext,
}: {
	skin: CanvasSkin
	screen: Rect
	insets: { top: number; bottom: number }
	kept: boolean
	still: boolean
	onNext: () => void
}) {
	const note = kept
		? 'Every part of it is yours to change. It is saved with your skins.'
		: 'Your skin shelf is full, so the ready-made Walnut hi-fi is standing in for this one.'
	const height = Math.max(
		160,
		Math.min(screen.height - insets.top - insets.bottom - WORDS_HEIGHT, 520),
	)
	const width = Math.min(screen.width - 80, (height * CANVAS.width) / CANVAS.height)
	const tall = (width * CANVAS.height) / CANVAS.width

	useEffect(() => {
		AccessibilityInfo.announceForAccessibility(`You made ${FINAL_NAME}. ${note}`)
	}, [note])

	return (
		<Animated.View
			style={[styles.page, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
			entering={still ? undefined : FadeIn.duration(400)}
			accessibilityViewIsModal
		>
			<Animated.Text
				style={styles.over}
				entering={still ? undefined : FadeInDown.delay(150).springify()}
			>
				You made
			</Animated.Text>
			<Animated.Text
				style={styles.title}
				accessibilityRole="header"
				entering={still ? undefined : ZoomIn.delay(300).springify().damping(10)}
			>
				{FINAL_NAME}
			</Animated.Text>

			<Animated.View
				style={styles.frame}
				entering={still ? undefined : ZoomIn.delay(450).springify().damping(13)}
				accessible
				accessibilityLabel={`${FINAL_NAME}, playing a demo song`}
			>
				<View style={[styles.screen, { width, height: tall }]}>
					<SkinCanvas skin={skin} width={width} height={tall} source="demo" active />
				</View>
			</Animated.View>

			<Animated.Text style={styles.note} entering={still ? undefined : FadeIn.delay(750)}>
				{note}
			</Animated.Text>
			<Animated.View entering={still ? undefined : FadeInDown.delay(950).springify()}>
				<TouchableOpacity style={styles.button} onPress={onNext} accessibilityRole="button">
					<Text style={styles.buttonText}>See every skin</Text>
					<Ionicons name="arrow-forward" size={18} color={STUDIO.onAccent} />
				</TouchableOpacity>
			</Animated.View>

			{!still && (
				<>
					<Confetti
						x={screen.width / 2}
						y={screen.height * 0.22}
						count={46}
						reach={240}
						duration={1500}
						delay={300}
					/>
					<Confetti
						x={screen.width * 0.15}
						y={screen.height * 0.5}
						count={22}
						reach={150}
						duration={1300}
						delay={800}
					/>
					<Confetti
						x={screen.width * 0.85}
						y={screen.height * 0.45}
						count={22}
						reach={150}
						duration={1300}
						delay={1150}
					/>
				</>
			)}
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	page: {
		position: 'absolute',
		left: 0,
		top: 0,
		right: 0,
		bottom: 0,
		backgroundColor: STUDIO.bg,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 24,
		gap: 10,
	},
	over: {
		color: STUDIO.accent,
		fontSize: 13,
		fontWeight: '800',
		letterSpacing: 3,
		textTransform: 'uppercase',
	},
	title: { color: STUDIO.text, fontSize: 30, fontFamily: 'Orbitron_700Bold', textAlign: 'center' },
	frame: {
		padding: 6,
		borderRadius: 28,
		borderWidth: 1,
		borderColor: 'rgba(56, 225, 255, 0.45)',
		backgroundColor: STUDIO.panel,
		boxShadow: '0px 0px 44px rgba(56, 225, 255, 0.3)',
		marginVertical: 6,
	},
	screen: { borderRadius: 22, overflow: 'hidden' },
	note: { color: STUDIO.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 320 },
	button: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
		minHeight: 52,
		paddingHorizontal: 30,
		borderRadius: 18,
		backgroundColor: STUDIO.accent,
		marginTop: 6,
	},
	buttonText: { color: STUDIO.onAccent, fontSize: 16, fontWeight: '800' },
})

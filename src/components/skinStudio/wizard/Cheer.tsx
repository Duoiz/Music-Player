/** The small party after each step. */
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Animated, { FadeInDown, FadeOut, ZoomIn } from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import { Confetti } from '../showcase/Confetti'
import type { Rect } from './places'

export function Cheer({ praise, screen, still }: { praise: string; screen: Rect; still: boolean }) {
	const y = screen.height * 0.4

	return (
		<Animated.View
			pointerEvents="none"
			style={StyleSheet.absoluteFill}
			exiting={still ? undefined : FadeOut.duration(200)}
		>
			{!still && <Confetti x={screen.width / 2} y={y} count={30} reach={170} />}
			<View style={[styles.middle, { top: y - 42 }]}>
				<Animated.View
					style={styles.badge}
					entering={still ? undefined : ZoomIn.springify().damping(11)}
				>
					<Ionicons name="checkmark" size={48} color={STUDIO.onAccent} />
				</Animated.View>
				<Animated.View
					style={styles.pill}
					entering={still ? undefined : FadeInDown.delay(110).springify()}
				>
					<Text style={styles.praise}>{praise}</Text>
				</Animated.View>
			</View>
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	middle: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 14 },
	badge: {
		width: 84,
		height: 84,
		borderRadius: 42,
		backgroundColor: STUDIO.good,
		alignItems: 'center',
		justifyContent: 'center',
		boxShadow: '0px 0px 34px rgba(94, 230, 166, 0.65)',
	},
	pill: {
		backgroundColor: STUDIO.panel,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: STUDIO.border,
		paddingHorizontal: 20,
		paddingVertical: 11,
	},
	praise: { color: STUDIO.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
})

/** Typing happens at the top of the screen, clear of the keyboard. */
import React, { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import { BOUNCE, buzz } from '../feel'
import type { Metrics } from '../metrics'
import { useStudioUi, type TextRequest } from '../ui'

function Sheet({ m, request }: { m: Metrics; request: TextRequest }) {
	const [text, setText] = useState(request.value)
	const enter = useSharedValue(0)
	useEffect(() => {
		enter.value = withSpring(1, BOUNCE)
	}, [enter])
	const style = useAnimatedStyle(() => ({
		opacity: enter.value,
		transform: [{ translateY: (1 - enter.value) * -30 }],
	}))
	const done = () => {
		buzz.tick()
		useStudioUi.getState().typeText(null)
	}

	return (
		<View style={StyleSheet.absoluteFill}>
			<Pressable style={styles.scrim} onPress={done} accessibilityLabel="Done typing" />
			<Animated.View style={[styles.sheet, { top: m.insets.top + 56 }, style]}>
				<Text style={styles.title}>{request.title}</Text>
				<View style={styles.row}>
					<TextInput
						style={styles.input}
						value={text}
						onChangeText={(next) => {
							setText(next)
							request.onChange(next)
						}}
						maxLength={request.max}
						autoFocus
						selectTextOnFocus
						returnKeyType="done"
						onSubmitEditing={done}
						accessibilityLabel={request.title}
					/>
					<Pressable onPress={done} style={styles.done} accessibilityRole="button" accessibilityLabel="Done">
						<Text style={styles.doneText}>Done</Text>
					</Pressable>
				</View>
			</Animated.View>
		</View>
	)
}

export function TextSheet({ m }: { m: Metrics }) {
	const request = useStudioUi((s) => s.typing)
	return request ? <Sheet key={request.title} m={m} request={request} /> : null
}

const styles = StyleSheet.create({
	scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
	sheet: {
		position: 'absolute',
		left: 14,
		right: 14,
		padding: 14,
		gap: 8,
		borderRadius: 26,
		borderWidth: 1,
		borderColor: STUDIO.border,
		backgroundColor: STUDIO.panel,
	},
	title: { color: STUDIO.muted, fontSize: 12, fontWeight: '700' },
	row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	input: {
		flex: 1,
		color: STUDIO.text,
		backgroundColor: STUDIO.panelAlt,
		borderRadius: 16,
		paddingHorizontal: 14,
		paddingVertical: 10,
		fontSize: 16,
	},
	done: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, backgroundColor: STUDIO.accent },
	doneText: { color: STUDIO.onAccent, fontSize: 13, fontWeight: '800' },
})

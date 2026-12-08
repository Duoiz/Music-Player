/** The coach's card: what to do in plain words, how far along you are, and a way out of being stuck. */
import React, { useEffect, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Animated, {
	FadeIn,
	FadeInDown,
	FadeInRight,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
	withTiming,
} from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'

export function CoachCard({
	top,
	left,
	index,
	total,
	title,
	say,
	note,
	done,
	still,
	onHeight,
	onStart,
	onHelp,
	onLeave,
}: {
	top: number
	/** wider than usual when the close bubble sits beside the card */
	left: number
	index: number
	total: number
	title: string
	say: string
	/** a small line above the title */
	note?: string
	/** this step has just been completed */
	done: boolean
	still: boolean
	onHeight: (height: number) => void
	/** shown on the opening card only */
	onStart?: () => void
	/** offered once someone seems stuck */
	onHelp?: () => void
	/** only when the Studio shows no close bubble */
	onLeave?: () => void
}) {
	const y = useSharedValue(top)

	useEffect(() => {
		y.value = still ? top : withSpring(top, { damping: 18, stiffness: 160 })
	}, [top, still, y])

	const slide = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }))

	return (
		<Animated.View
			style={[styles.place, { left }, slide]}
			onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
			entering={still ? undefined : FadeIn.duration(250)}
		>
			<View style={styles.card}>
				<Progress step={done ? index + 1 : index} total={total} still={still} />
				{/* a new step slides its words in */}
				<Animated.View
					key={index}
					entering={still ? undefined : FadeInRight.springify().damping(17)}
				>
					<Text style={styles.count}>{note ?? `Step ${index + 1} of ${total}`}</Text>
					<Text style={styles.title} accessibilityRole="header">
						{title}
					</Text>
				</Animated.View>
				{say ? (
					<Animated.Text
						key={say}
						style={styles.say}
						entering={still ? undefined : FadeInDown.duration(220)}
					>
						{say}
					</Animated.Text>
				) : null}

				{(onStart || onHelp || onLeave) && (
					<View style={styles.buttons}>
						{onLeave && (
							<TouchableOpacity
								style={styles.leave}
								onPress={onLeave}
								accessibilityRole="button"
								accessibilityLabel="Leave the walkthrough for now. Your place is kept."
							>
								<Text style={styles.leaveText}>Leave for now</Text>
							</TouchableOpacity>
						)}
						<View style={styles.spacer} />
						{onHelp && (
							<Animated.View entering={still ? undefined : FadeInDown.springify()}>
								<TouchableOpacity style={styles.help} onPress={onHelp} accessibilityRole="button">
									<Ionicons name="sparkles" size={15} color={STUDIO.accent} />
									<Text style={styles.helpText}>Do it for me</Text>
								</TouchableOpacity>
							</Animated.View>
						)}
						{onStart && (
							<TouchableOpacity style={styles.start} onPress={onStart} accessibilityRole="button">
								<Text style={styles.startText}>Start building</Text>
								<Ionicons name="arrow-forward" size={17} color={STUDIO.onAccent} />
							</TouchableOpacity>
						)}
					</View>
				)}
			</View>
		</Animated.View>
	)
}

function Progress({ step, total, still }: { step: number; total: number; still: boolean }) {
	const [width, setWidth] = useState(0)
	const filled = useSharedValue(0)
	const to = (step / total) * width

	useEffect(() => {
		filled.value = still ? to : withTiming(to, { duration: 450 })
	}, [to, still, filled])

	const style = useAnimatedStyle(() => ({ width: filled.value }))

	return (
		<View
			style={styles.track}
			onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
			accessible
			accessibilityRole="progressbar"
			accessibilityLabel="Walkthrough progress"
			accessibilityValue={{ min: 0, max: total, now: step }}
		>
			<Animated.View style={[styles.fill, style]} />
		</View>
	)
}

const styles = StyleSheet.create({
	place: { position: 'absolute', right: 12, top: 0 },
	card: {
		backgroundColor: STUDIO.panel,
		borderRadius: 22,
		borderWidth: 1,
		borderColor: 'rgba(56, 225, 255, 0.4)',
		padding: 16,
		gap: 8,
		boxShadow: '0px 12px 34px rgba(0, 0, 0, 0.55)',
	},
	track: { height: 6, borderRadius: 3, backgroundColor: STUDIO.panelAlt, overflow: 'hidden' },
	fill: { height: '100%', borderRadius: 3, backgroundColor: STUDIO.accent },
	count: {
		color: STUDIO.accent,
		fontSize: 11,
		fontWeight: '800',
		letterSpacing: 1,
		textTransform: 'uppercase',
	},
	title: { color: STUDIO.text, fontSize: 19, fontWeight: '800', marginTop: 2 },
	say: { color: STUDIO.text, fontSize: 15, lineHeight: 21, opacity: 0.9 },
	buttons: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
	spacer: { flex: 1 },
	leave: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
	leaveText: { color: STUDIO.muted, fontSize: 13, fontWeight: '600' },
	help: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
		minHeight: 44,
		paddingHorizontal: 16,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: 'rgba(56, 225, 255, 0.45)',
		backgroundColor: 'rgba(56, 225, 255, 0.1)',
	},
	helpText: { color: STUDIO.accent, fontSize: 14, fontWeight: '700' },
	start: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		minHeight: 48,
		paddingHorizontal: 22,
		borderRadius: 16,
		backgroundColor: STUDIO.accent,
	},
	startText: { color: STUDIO.onAccent, fontSize: 15, fontWeight: '800' },
})

/** Wear it or remix it, with a clear and happy answer when a skin goes on. */
import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import Animated, {
	FadeInDown,
	FadeOutDown,
	useAnimatedStyle,
	useSharedValue,
	withSequence,
	withSpring,
	withTiming,
} from 'react-native-reanimated'
import { useCanvasSkinStore } from '../../../stores/canvasSkinStore'
import { STUDIO } from '../../studio/controls'
import { Confetti } from './Confetti'
import type { Entry } from './entries'

const NOTICE_MS = 2600

interface Notice {
	id: number
	text: string
	good: boolean
}

export function ShowcaseActions({
	entry,
	still,
	onTouched,
	onRemix,
}: {
	entry: Entry
	still: boolean
	/** any use of these buttons ends the tour */
	onTouched: () => void
	onRemix: () => void
}) {
	const worn = useCanvasSkinStore((s) => s.activeRef === entry.ref)
	const [notice, setNotice] = useState<Notice | null>(null)
	const [burst, setBurst] = useState(0)
	const [row, setRow] = useState({ width: 0, height: 0 })
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
	const bounce = useSharedValue(1)

	// news about one skin does not follow you to the next
	useEffect(() => {
		setNotice(null)
		setBurst(0)
	}, [entry.key])
	useEffect(() => () => clearTimeout(timer.current), [])

	const tell = (text: string, good: boolean) => {
		setNotice({ id: Date.now(), text, good })
		AccessibilityInfo.announceForAccessibility(text)
		clearTimeout(timer.current)
		timer.current = setTimeout(() => setNotice(null), NOTICE_MS)
	}

	const wear = () => {
		onTouched()
		if (worn) {
			tell(`${entry.name} is already on your player.`, true)
			return
		}
		if (!useCanvasSkinStore.getState().wear(entry.ref)) {
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
			tell('This skin has no play button yet. Remix it to add one.', false)
			return
		}
		Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
		if (!still) {
			setBurst((n) => n + 1)
			bounce.value = withSequence(
				withTiming(0.9, { duration: 90 }),
				withSpring(1, { damping: 6, stiffness: 220 }),
			)
		}
		tell(`${entry.name} is on your player now.`, true)
	}

	const pop = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }))

	return (
		<View>
			{notice && (
				<Animated.View
					key={notice.id}
					pointerEvents="none"
					style={styles.noticePlace}
					entering={still ? undefined : FadeInDown.springify().damping(15)}
					exiting={still ? undefined : FadeOutDown.duration(180)}
				>
					<View style={[styles.notice, !notice.good && styles.noticeBad]}>
						<Ionicons
							name={notice.good ? 'checkmark-circle' : 'alert-circle'}
							size={18}
							color={notice.good ? STUDIO.good : STUDIO.danger}
						/>
						<Text style={styles.noticeText}>{notice.text}</Text>
					</View>
				</Animated.View>
			)}

			<View style={styles.row} onLayout={(e) => setRow(e.nativeEvent.layout)}>
				<TouchableOpacity
					style={styles.remix}
					onPress={() => {
						onTouched()
						onRemix()
					}}
					accessibilityRole="button"
					accessibilityLabel={`Remix ${entry.name} in the Studio`}
				>
					<Ionicons name="color-wand" size={18} color={STUDIO.accent} />
					<Text style={styles.remixText}>Remix</Text>
				</TouchableOpacity>

				<Animated.View style={[styles.wearPlace, pop]}>
					<TouchableOpacity
						style={[styles.wear, worn && styles.worn]}
						onPress={wear}
						accessibilityRole="button"
						accessibilityState={{ selected: worn }}
						accessibilityLabel={worn ? `Wearing ${entry.name}` : `Wear ${entry.name}`}
					>
						<Ionicons name={worn ? 'checkmark' : 'play-circle'} size={20} color={STUDIO.onAccent} />
						<Text style={styles.wearText}>{worn ? 'Wearing it' : 'Wear it'}</Text>
					</TouchableOpacity>
				</Animated.View>
			</View>

			{burst > 0 && (
				<Confetti key={burst} x={row.width * 0.66} y={row.height / 2} count={32} reach={160} />
			)}
		</View>
	)
}

const styles = StyleSheet.create({
	row: { flexDirection: 'row', gap: 10, paddingHorizontal: 18 },
	remix: {
		flex: 2,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		minHeight: 52,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: 'rgba(56, 225, 255, 0.45)',
		backgroundColor: 'rgba(56, 225, 255, 0.08)',
	},
	remixText: { color: STUDIO.accent, fontSize: 15, fontWeight: '800' },
	wearPlace: { flex: 3 },
	wear: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		minHeight: 52,
		borderRadius: 18,
		backgroundColor: STUDIO.accent,
	},
	worn: { backgroundColor: STUDIO.good },
	wearText: { color: STUDIO.onAccent, fontSize: 16, fontWeight: '800' },
	noticePlace: {
		position: 'absolute',
		left: 18,
		right: 18,
		bottom: '100%',
		marginBottom: 10,
		alignItems: 'center',
	},
	notice: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
		paddingHorizontal: 16,
		paddingVertical: 11,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: 'rgba(94, 230, 166, 0.5)',
		backgroundColor: STUDIO.panel,
		boxShadow: '0px 8px 22px rgba(0, 0, 0, 0.5)',
	},
	noticeBad: { borderColor: 'rgba(255, 138, 138, 0.5)' },
	noticeText: { color: STUDIO.text, fontSize: 13, fontWeight: '600', flexShrink: 1 },
})

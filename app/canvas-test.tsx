/**
 * Renderer test: shows any ready skin over real playback or the made-up song,
 * says how smoothly this phone keeps up, and names the part under a tap. Opened
 * from the admin screen.
 */
import React, { useState } from 'react'
import {
	GestureResponderEvent,
	LayoutChangeEvent,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	TouchableOpacity,
	View,
	Pressable,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { runControl } from '../src/components/canvasPlayer/controls'
import { SkinCanvas } from '../src/canvas/SkinCanvas'
import { designTransform, toDesign, type FrameStats } from '../src/canvas/contract'
import { controlValue, hitTest } from '../src/canvas/hit'
import { READY_SKINS } from '../src/canvas/library'
import { usePlayerStore } from '../src/stores/playerStore'

export default function CanvasTestScreen() {
	const router = useRouter()
	const playing = usePlayerStore((s) => s.isPlaying)

	const [chosen, setChosen] = useState(0)
	const [stage, setStage] = useState({ width: 0, height: 0 })
	const [stats, setStats] = useState<FrameStats | null>(null)
	const [paintMs, setPaintMs] = useState<number | null>(null)
	const [demo, setDemo] = useState(false)
	const [editing, setEditing] = useState(false)
	const [touched, setTouched] = useState('')
	const { skin } = READY_SKINS[chosen]

	const restart = () => {
		setStats(null)
		setPaintMs(null)
		setTouched('')
	}

	const choose = (index: number) => {
		setChosen(index)
		restart()
	}

	const measure = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout
		setStage({ width, height })
	}

	const tap = (e: GestureResponderEvent) => {
		const point = toDesign(
			designTransform(stage.width, stage.height),
			e.nativeEvent.locationX,
			e.nativeEvent.locationY,
		)
		const hit = hitTest(skin, point.x, point.y, { actionsOnly: !editing, playing })
		if (!hit) return setTouched('nothing there')
		const value = controlValue(hit)
		const { action, name } = hit.layer
		const slides = action === 'seek' || action === 'volume'
		setTouched(
			`${name}${action ? `: ${action}` : ''}${slides ? ` ${Math.round(value * 100)}%` : ''}`,
		)
		if (!editing && !demo) runControl(action, value, () => router.back())
	}

	const summary = stats
		? `${stats.fps} fps · ${(stats.slowShare * 100).toFixed(1)}% slow · worst ${stats.worst} ms · draw ${stats.draw} ms${paintMs === null ? '' : ` · painted in ${paintMs} ms`}`
		: 'Measuring…'

	const share = () =>
		Share.share({
			message: `Renderer test, ${skin.name} (${demo ? 'demo' : playing ? 'playing' : 'paused'}${editing ? ', editing' : ''}): ${summary}`,
		})

	const control = (
		icon: keyof typeof Ionicons.glyphMap,
		label: string,
		onPress: () => void,
		on = false,
	) => (
		<TouchableOpacity
			onPress={onPress}
			style={[styles.round, on && styles.on]}
			accessibilityLabel={label}
			accessibilityState={{ selected: on }}
		>
			<Ionicons name={icon} size={20} color={on ? '#06121c' : '#e8ecf6'} />
		</TouchableOpacity>
	)

	return (
		<SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
			<View style={styles.header}>
				{control('chevron-back', 'Back', () => router.back())}
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={styles.tabs}
				>
					{READY_SKINS.map((s, i) => (
						<TouchableOpacity
							key={s.id}
							onPress={() => choose(i)}
							style={[styles.tab, i === chosen && styles.on]}
							accessibilityState={{ selected: i === chosen }}
						>
							<Text style={[styles.tabText, i === chosen && styles.tabTextOn]}>{s.name}</Text>
						</TouchableOpacity>
					))}
				</ScrollView>
				{control('share-outline', 'Share result', share)}
			</View>

			<View style={styles.stage} onLayout={measure}>
				{stage.height > 0 && (
					<Pressable onPress={tap}>
						{/* touches are measured from the view as a whole, not from the canvas inside it */}
						<View pointerEvents="none">
							<SkinCanvas
								key={skin.name}
								skin={skin}
								width={stage.width}
								height={stage.height}
								source={demo ? 'demo' : 'live'}
								editing={editing}
								onStats={setStats}
								onPrepared={setPaintMs}
							/>
						</View>
					</Pressable>
				)}
			</View>

			<Text style={styles.stats} accessibilityLiveRegion="polite">
				{summary}
				{touched ? `\nTouched ${touched}` : ''}
			</Text>
			<View style={styles.footer}>
				{control(
					'sparkles-outline',
					'Made-up song',
					() => {
						setDemo(!demo)
						restart()
					},
					demo,
				)}
				{control('play-skip-back', 'Previous song', () => usePlayerStore.getState().previous())}
				{control(playing ? 'pause' : 'play', playing ? 'Pause' : 'Play', () => {
					const player = usePlayerStore.getState()
					if (playing) player.pause()
					else player.resume()
				})}
				{control('play-skip-forward', 'Next song', () => usePlayerStore.getState().next())}
				{control(
					'construct-outline',
					'Paint as while editing',
					() => {
						setEditing(!editing)
						restart()
					},
					editing,
				)}
			</View>
		</SafeAreaView>
	)
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: '#05070c' },
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingHorizontal: 12,
		paddingVertical: 8,
	},
	round: {
		width: 42,
		height: 42,
		borderRadius: 21,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#1d2639',
	},
	on: { backgroundColor: '#38e1ff' },
	tabs: { gap: 6 },
	tab: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#131a2c' },
	tabText: { color: '#e8ecf6', fontSize: 12, fontWeight: '700', textAlign: 'center' },
	tabTextOn: { color: '#06121c' },
	stage: { flex: 1 },
	stats: {
		color: '#9fb0cc',
		fontSize: 12,
		textAlign: 'center',
		paddingHorizontal: 16,
		paddingTop: 8,
	},
	footer: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 10 },
})

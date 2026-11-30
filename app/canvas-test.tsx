/**
 * Renderer test: draws two heavy canvas skins over real playback and shows how
 * smoothly this phone keeps up. Opened from the admin screen.
 */
import React, { useCallback, useMemo, useState } from 'react'
import { LayoutChangeEvent, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { SkinCanvas, type FrameStats } from '../src/canvas/SkinCanvas'
import type { CanvasSkin } from '../src/canvas/types'
import cockpit from '../src/canvas/skins/cockpit.json'
import poster from '../src/canvas/skins/poster.json'
import { useSpectrumData } from '../src/hooks/useSpectrumData'
import { usePlayerStore } from '../src/stores/playerStore'

const SKINS = [cockpit, poster] as unknown as CanvasSkin[]

const clock = (seconds: number) => {
	const s = Math.max(0, Math.floor(seconds))
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function CanvasTestScreen() {
	const router = useRouter()
	const track = usePlayerStore((s) => s.currentTrack)
	const playing = usePlayerStore((s) => s.isPlaying)
	const position = usePlayerStore((s) => s.position)
	const duration = usePlayerStore((s) => s.duration)
	const volume = usePlayerStore((s) => s.volume)
	const { magnitudes } = useSpectrumData(32)

	const [chosen, setChosen] = useState(0)
	const [stage, setStage] = useState({ width: 0, height: 0 })
	const [stats, setStats] = useState<FrameStats | null>(null)
	const [paintMs, setPaintMs] = useState<number | null>(null)
	const skin = SKINS[chosen]

	const title = track?.title ?? 'Nothing playing'
	const artist = track?.artist ?? 'Play a song first'
	const time = clock(position)
	const left = `-${clock(duration - position)}`
	const words = useMemo(() => ({ title, artist, time, left }), [title, artist, time, left])

	const choose = (index: number) => {
		setChosen(index)
		setStats(null)
		setPaintMs(null)
	}

	const measure = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout
		setStage({ width, height })
	}

	const summary = stats
		? `${stats.fps} fps · ${(stats.slowShare * 100).toFixed(1)}% slow · worst ${stats.worst} ms · draw ${stats.draw} ms${paintMs === null ? '' : ` · painted in ${paintMs} ms`}`
		: 'Measuring…'

	const share = () =>
		Share.share({ message: `Renderer test, ${skin.name} (${playing ? 'playing' : 'paused'}): ${summary}` })

	const control = useCallback(
		(icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
			<TouchableOpacity onPress={onPress} style={styles.round} accessibilityLabel={label}>
				<Ionicons name={icon} size={20} color="#e8ecf6" />
			</TouchableOpacity>
		),
		[]
	)

	return (
		<SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
			<View style={styles.header}>
				{control('chevron-back', 'Back', () => router.back())}
				<View style={styles.tabs}>
					{SKINS.map((s, i) => (
						<TouchableOpacity
							key={s.name}
							onPress={() => choose(i)}
							style={[styles.tab, i === chosen && styles.tabOn]}
							accessibilityState={{ selected: i === chosen }}
						>
							<Text style={[styles.tabText, i === chosen && styles.tabTextOn]} numberOfLines={1}>
								{s.name}
							</Text>
						</TouchableOpacity>
					))}
				</View>
				{control('share-outline', 'Share result', share)}
			</View>

			<View style={styles.stage} onLayout={measure}>
				{stage.height > 0 && (
					<SkinCanvas
						key={skin.name}
						skin={skin}
						width={stage.width}
						height={stage.height}
						words={words}
						playing={playing}
						position={position}
						duration={duration}
						volume={volume}
						magnitudes={magnitudes}
						onStats={setStats}
						onPrepared={setPaintMs}
					/>
				)}
			</View>

			<Text style={styles.stats} accessibilityLiveRegion="polite">
				{summary}
			</Text>
			<View style={styles.footer}>
				{control('play-skip-back', 'Previous song', () => usePlayerStore.getState().previous())}
				{control(playing ? 'pause' : 'play', playing ? 'Pause' : 'Play', () => {
					const player = usePlayerStore.getState()
					if (playing) player.pause()
					else player.resume()
				})}
				{control('play-skip-forward', 'Next song', () => usePlayerStore.getState().next())}
			</View>
		</SafeAreaView>
	)
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: '#05070c' },
	header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
	round: {
		width: 42,
		height: 42,
		borderRadius: 21,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#1d2639',
	},
	tabs: { flex: 1, flexDirection: 'row', gap: 6 },
	tab: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 16, backgroundColor: '#131a2c' },
	tabOn: { backgroundColor: '#38e1ff' },
	tabText: { color: '#e8ecf6', fontSize: 12, fontWeight: '700', textAlign: 'center' },
	tabTextOn: { color: '#06121c' },
	stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	stats: { color: '#9fb0cc', fontSize: 12, textAlign: 'center', paddingHorizontal: 16, paddingTop: 8 },
	footer: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 10 },
})

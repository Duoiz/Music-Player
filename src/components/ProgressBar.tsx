import React, { useCallback } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Slider } from 'react-native-awesome-slider'
import { useSharedValue } from 'react-native-reanimated'
import { useSkin, useTheme } from './ThemeProvider'
import { usePlayerStore } from '../stores/playerStore'
import { useTrackProgress } from '../hooks/useTrackProgress'
import { formatTime } from '../utils/formatTime'

/**
 * Seekable progress bar synced with TrackPlayer.
 * Uses react-native-awesome-slider for smooth dragging + reanimated.
 */
export function ProgressBar() {
	const theme = useTheme()
	const skin = useSkin()
	const { position, duration } = useTrackProgress(250)
	const seekTo = usePlayerStore((s) => s.seekTo)

	const progress = useSharedValue(position)
	const min = useSharedValue(0)
	const max = useSharedValue(Math.max(duration, 1))

	// Update shared values when progress changes
	React.useEffect(() => {
		progress.value = position
		max.value = Math.max(duration, 1)
	}, [position, duration, progress, max])

	const handleSlidingComplete = useCallback(
		(value: number) => {
			seekTo(value)
		},
		[seekTo]
	)

	const timeStyle = [
		styles.time,
		skin.headingMuted,
		{ fontSize: 10, fontFamily: skin.tab.label.fontFamily, letterSpacing: 0, textTransform: 'none' as const },
	]

	return (
		<View style={styles.container}>
			<Slider
				progress={progress}
				minimumValue={min}
				maximumValue={max}
				onSlidingComplete={handleSlidingComplete}
				theme={{
					maximumTrackTintColor: skin.slider.track,
					minimumTrackTintColor: skin.slider.fill,
					bubbleBackgroundColor: theme.colors.accentPrimary,
					bubbleTextColor: theme.colors.textOnAccent,
					cacheTrackTintColor: skin.slider.track,
				}}
				sliderHeight={skin.slider.thickness}
				containerStyle={skin.slider.trackStyle}
				renderThumb={() => <View style={skin.slider.thumb} />}
				thumbWidth={skin.slider.thumbWidth}
				bubble={(value: number) => formatTime(value)}
				style={styles.sliderOuter}
			/>
			<View style={styles.timeRow}>
				<Text style={timeStyle}>{formatTime(position)}</Text>
				<Text style={timeStyle}>{formatTime(duration)}</Text>
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	container: {
		width: '100%',
	},
	sliderOuter: {
		width: '100%',
	},
	timeRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		marginTop: 8,
	},
	time: {
		fontWeight: '500',
	},
})

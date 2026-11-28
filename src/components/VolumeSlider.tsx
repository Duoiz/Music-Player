import React, { useCallback, useEffect } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import { Slider } from 'react-native-awesome-slider'
import { useSharedValue } from 'react-native-reanimated'
import { useSkin, useTheme } from './ThemeProvider'
import { usePlayerStore } from '../stores/playerStore'
import { withAlpha } from '../utils/color'

/**
 * Interactive volume slider wired to TrackPlayer.setVolume().
 * `minimal` is a hairline track with a small knob and nothing else around it.
 */
export function VolumeSlider({ minimal = false }: { minimal?: boolean }) {
	const theme = useTheme()
	const skin = useSkin()
	const volume = usePlayerStore((s) => s.volume)
	const setVolume = usePlayerStore((s) => s.setVolume)

	const progress = useSharedValue(volume)
	const min = useSharedValue(0)
	const max = useSharedValue(1)

	useEffect(() => {
		progress.value = volume
	}, [volume, progress])

	const handleSlidingComplete = useCallback(
		(value: number) => {
			setVolume(value)
		},
		[setVolume]
	)

	const volumeIcon = volume === 0 ? 'volume-mute' : volume < 0.3 ? 'volume-low' : volume < 0.7 ? 'volume-medium' : 'volume-high'
	const aqua = theme.look.material === 'gloss'
	const thickness = minimal ? 3 : Math.max(4, skin.slider.thickness - 2)
	const thumbScale = minimal ? 0.65 : 0.9
	const thumbWidth = skin.slider.thumbWidth * thumbScale
	const label = [styles.value, { color: theme.colors.headingColor, fontFamily: skin.tab.label.fontFamily }]

	return (
		<View
			style={[
				styles.container,
				aqua && !minimal && [styles.pane, { backgroundColor: withAlpha('#FFFFFF', 0.16) }],
			]}
		>
			{!minimal && (
				<Ionicons
					name={volumeIcon as keyof typeof Ionicons.glyphMap}
					size={20}
					color={theme.colors.headingColor}
				/>
			)}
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
				}}
				sliderHeight={thickness}
				containerStyle={[
					skin.slider.trackStyle,
					{ height: thickness, borderRadius: thickness / 2 },
					minimal && { borderWidth: 0, boxShadow: undefined },
				]}
				renderThumb={() => (
					<View
						style={[
							skin.slider.thumb,
							{
								width: thumbWidth,
								height: Number(skin.slider.thumb.height) * thumbScale,
								borderRadius: skin.slider.thumbWidth,
							},
						]}
					/>
				)}
				thumbWidth={thumbWidth}
				bubble={(value: number) => `${Math.round(value * 100)}%`}
				style={styles.sliderOuter}
			/>
			{!minimal && <Text style={label}>{Math.round(volume * 100)}%</Text>}
		</View>
	)
}

const styles = StyleSheet.create({
	container: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingVertical: 4,
	},
	pane: {
		borderRadius: 14,
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.45)',
		paddingHorizontal: 12,
		paddingVertical: 8,
	},
	value: {
		fontSize: 10,
		fontWeight: '600',
		minWidth: 32,
		textAlign: 'right',
	},
	sliderOuter: {
		flex: 1,
	},
})

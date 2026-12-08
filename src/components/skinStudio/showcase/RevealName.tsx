/** A skin's name, whose letters hop in one after another as `reveal` goes from 0 to 1. */
import React from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'

/** how many letters are on their way in at once */
const WAVE = 5

export function RevealName({
	name,
	reveal,
	still,
}: {
	name: string
	reveal: SharedValue<number>
	still: boolean
}) {
	const words = name.split(' ')
	const total = name.replace(/ /g, '').length
	let at = 0

	return (
		<View style={styles.line} importantForAccessibility="no-hide-descendants">
			{words.map((word, w) => (
				// words stay whole when the name wraps
				<View key={w} style={styles.word}>
					{Array.from(word).map((letter, i) => (
						<Letter key={i} letter={letter} at={at++} total={total} reveal={reveal} still={still} />
					))}
				</View>
			))}
		</View>
	)
}

function Letter({
	letter,
	at,
	total,
	reveal,
	still,
}: {
	letter: string
	at: number
	total: number
	reveal: SharedValue<number>
	still: boolean
}) {
	const style = useAnimatedStyle(() => {
		if (still) return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] }
		const k = Math.min(1, Math.max(0, (reveal.value * (total + WAVE) - at) / WAVE))
		// a small overshoot before it settles
		const hop = Math.sin(k * Math.PI) * 5
		return {
			opacity: k,
			transform: [{ translateY: (1 - k) * 22 - hop }, { scale: 0.5 + 0.5 * k }],
		}
	})

	return (
		<Animated.Text style={[styles.letter, style]} maxFontSizeMultiplier={1.3}>
			{letter}
		</Animated.Text>
	)
}

const styles = StyleSheet.create({
	line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 9 },
	word: { flexDirection: 'row' },
	letter: { color: STUDIO.text, fontSize: 24, lineHeight: 31, fontFamily: 'Orbitron_700Bold' },
})

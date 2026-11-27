import React, { useCallback, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../ThemeProvider'
import { TripleWheel, FittedWheel } from '../kit/TripleWheel'
import { WheelCard } from '../kit/WheelCard'
import { buildLetterIndex, letterOf } from '../../utils/wheel'
import type { Group } from '../../utils/groups'
import type { Track } from '../../types'

interface GroupBrowserProps {
	groups: Group<Track>[]
	icon: 'person' | 'disc'
	onOpen: (name: string) => void
}

/** Artists or albums on a three-item wheel, with a letter dial to jump. */
export function GroupBrowser({ groups, icon, onOpen }: GroupBrowserProps) {
	const theme = useTheme()
	const [index, setIndex] = useState(0)
	const dial = useMemo(() => buildLetterIndex(groups, (g) => g.name), [groups])
	const safeIndex = Math.min(index, Math.max(0, groups.length - 1))
	const letterAt = Math.max(0, dial.letters.indexOf(letterOf(groups[safeIndex]?.name ?? '')))

	const jump = useCallback(
		(letterIndex: number) => {
			const letter = dial.letters[letterIndex]
			if (letter !== undefined) setIndex(dial.firstIndex[letter])
		},
		[dial]
	)

	return (
		<View style={styles.fill}>
			{groups.length >= 12 && dial.letters.length > 2 && (
				<TripleWheel
					items={dial.letters}
					keyOf={(l) => l}
					direction="horizontal"
					itemSize={84}
					crossSize={52}
					index={letterAt}
					onIndexChange={jump}
					label="Jump to letter"
					renderItem={(letter, focused) => (
						<Text
							style={[
								styles.letter,
								{
									color: focused ? theme.colors.textOnAccent : theme.colors.textPrimary,
									backgroundColor: focused ? theme.colors.accentPrimary : theme.colors.controlBackground,
								},
							]}
						>
							{letter}
						</Text>
					)}
				/>
			)}
			<View style={styles.wheel}>
				<FittedWheel
					items={groups}
					keyOf={(g) => g.name}
					maxItemSize={108}
					index={safeIndex}
					onIndexChange={setIndex}
					showCounter
					label={icon === 'person' ? 'Artists' : 'Albums'}
					onActivate={(g) => onOpen(g.name)}
					renderItem={(g, focused) => (
						<WheelCard
							title={g.name}
							subtitle={`${g.tracks.length} song${g.tracks.length === 1 ? '' : 's'}`}
							artwork={icon === 'disc' ? g.tracks.find((t) => t.artwork)?.artwork : undefined}
							icon={icon}
							focused={focused}
						/>
					)}
				/>
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 10 },
	wheel: { flex: 1, justifyContent: 'center' },
	letter: {
		textAlign: 'center',
		fontSize: 18,
		fontWeight: '800',
		paddingVertical: 8,
		borderRadius: 16,
		overflow: 'hidden',
	},
})

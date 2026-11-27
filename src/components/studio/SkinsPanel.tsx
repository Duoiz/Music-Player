import React, { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { useTheme } from '../ThemeProvider'
import { Segmented } from '../kit/Segmented'
import { FittedWheel } from '../kit/TripleWheel'
import { ChoiceRow, Choice } from '../kit/ChoiceRow'
import { EmptyState } from '../kit/EmptyState'
import { Sheet } from '../kit/Sheet'
import { useSheetColors } from '../useSheetColors'
import { useThemeStore } from '../../stores/themeStore'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { freeThemes, premiumThemes } from '../../themes'
import { importThemeFromJSON } from '../../utils/themeBuilder'
import type { ThemeStyle } from '../../types'

type Shelf = 'builtin' | 'specialty' | 'mine'
type Action = 'apply' | 'remix' | 'edit' | 'new'

/** Skins in three shelves, three at a time, with three things to do. */
export function SkinsPanel() {
	const theme = useTheme()
	const colors = useSheetColors()
	const router = useRouter()
	const haptic = useHapticFeedback()
	const activeThemeId = useThemeStore((s) => s.activeThemeId)
	const setTheme = useThemeStore((s) => s.setTheme)
	const isThemeUnlocked = useThemeStore((s) => s.isThemeUnlocked)
	const unlockPremium = useThemeStore((s) => s.unlockPremium)
	const customThemes = useThemeStore((s) => s.customThemes)
	const addCustomTheme = useThemeStore((s) => s.addCustomTheme)
	const deleteCustomTheme = useThemeStore((s) => s.deleteCustomTheme)

	const [shelf, setShelf] = useState<Shelf>(() =>
		customThemes.some((t) => t.id === activeThemeId)
			? 'mine'
			: premiumThemes.some((t) => t.id === activeThemeId)
				? 'specialty'
				: 'builtin'
	)
	const skins = shelf === 'mine' ? customThemes : shelf === 'specialty' ? premiumThemes : freeThemes
	const [index, setIndex] = useState(() => Math.max(0, skins.findIndex((t) => t.id === activeThemeId)))
	const [adding, setAdding] = useState(false)
	const [code, setCode] = useState('')

	const selected: ThemeStyle | undefined = skins[Math.min(index, skins.length - 1)]
	const isMine = shelf === 'mine'
	const locked = !!selected && !isMine && !isThemeUnlocked(selected.id)

	const apply = (skin: ThemeStyle) => {
		haptic.medium()
		if (isThemeUnlocked(skin.id)) return setTheme(skin.id)
		Alert.alert('Premium skin', 'In this test version, unlocking is free.', [
			{ text: 'Not now', style: 'cancel' },
			{
				text: 'Unlock all',
				onPress: () => {
					unlockPremium()
					setTheme(skin.id)
				},
			},
		])
	}

	const remix = (skin: ThemeStyle) =>
		router.push({ pathname: '/skin-creator', params: { remixThemeId: skin.id } })

	const run = (action: Action) => {
		if (action === 'new') return setAdding(true)
		if (!selected) return
		if (action === 'apply') apply(selected)
		else if (action === 'remix') remix(selected)
		else router.push({ pathname: '/skin-creator', params: { editingThemeId: selected.id } })
	}

	const importSkin = async () => {
		const parsed = importThemeFromJSON(code)
		if (!parsed) {
			Alert.alert('Invalid skin code', "That text isn't a skin for this player.")
			return
		}
		await addCustomTheme(parsed)
		setCode('')
		setAdding(false)
		setShelf('mine')
		haptic.notification('success')
	}

	const actions: Choice<Action>[] = [
		{
			id: 'apply',
			label: locked ? 'Unlock' : selected?.id === activeThemeId ? 'In use' : 'Use',
			icon: locked ? 'lock-closed' : 'checkmark-circle-outline',
		},
		isMine
			? { id: 'edit', label: 'Edit', icon: 'pencil' }
			: { id: 'remix', label: 'Remix', icon: 'git-branch-outline' },
		{ id: 'new', label: 'New', icon: 'add' },
	]

	return (
		<View style={styles.fill}>
			<Segmented
				options={[
					{ id: 'builtin', label: 'Built-in' },
					{ id: 'specialty', label: 'Specialty' },
					{ id: 'mine', label: 'Mine' },
				]}
				value={shelf}
				onChange={(next) => {
					setShelf(next)
					setIndex(0)
				}}
			/>
			{skins.length === 0 ? (
				<EmptyState
					icon="color-palette-outline"
					title="No skins of your own yet"
					message="Create one, or paste a skin code someone shared."
					actionLabel="New skin"
					onAction={() => setAdding(true)}
				/>
			) : (
				<>
					<View style={styles.wheel}>
						<FittedWheel
							key={shelf}
							items={skins}
							keyOf={(t) => t.id}
							maxItemSize={116}
							index={Math.min(index, skins.length - 1)}
							onIndexChange={setIndex}
							onActivate={apply}
							onLongPress={
								isMine
									? (skin) =>
											Alert.alert('Delete skin?', `Remove "${skin.name}".`, [
												{ text: 'Cancel', style: 'cancel' },
												{ text: 'Delete', style: 'destructive', onPress: () => deleteCustomTheme(skin.id) },
											])
									: undefined
							}
							showCounter
							label="Skins"
							renderItem={(skin, focused) => (
								<LinearGradient
									colors={skin.colors.backgroundGradient as [string, string, ...string[]]}
									start={skin.colors.backgroundGradientStart}
									end={skin.colors.backgroundGradientEnd}
									style={[
										styles.skin,
										{ borderColor: focused ? theme.colors.accentPrimary : theme.colors.divider },
									]}
								>
									<View style={[styles.orb, { backgroundColor: skin.colors.accentPrimary }]} />
									<View style={styles.skinText}>
										<Text numberOfLines={1} style={[styles.skinName, { color: skin.colors.textPrimary }]}>
											{skin.name}
										</Text>
										<Text numberOfLines={1} style={[styles.skinNote, { color: skin.colors.textSecondary }]}>
											{skin.id === activeThemeId ? 'In use now' : isMine ? 'Hold to delete' : skin.author}
										</Text>
									</View>
								</LinearGradient>
							)}
						/>
					</View>
					<ChoiceRow choices={actions} onSelect={run} />
				</>
			)}
			<Sheet visible={adding} title="New skin" onClose={() => setAdding(false)}>
				<ChoiceRow
					stacked
					choices={[{ id: 'studio', label: 'Open Skin Studio', icon: 'sparkles', hint: 'Design one from scratch' }]}
					onSelect={() => {
						setAdding(false)
						router.push('/skin-creator')
					}}
				/>
				<TextInput
					style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
					value={code}
					onChangeText={setCode}
					placeholder="…or paste a skin code here"
					placeholderTextColor={colors.textMuted}
					multiline
				/>
				<Pressable
					accessibilityRole="button"
					disabled={!code.trim()}
					onPress={importSkin}
					style={[styles.import, { backgroundColor: colors.accent, opacity: code.trim() ? 1 : 0.4 }]}
				>
					<Text style={[styles.importText, { color: colors.onAccent }]}>Import and use</Text>
				</Pressable>
			</Sheet>
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 12 },
	wheel: { flex: 1, justifyContent: 'center' },
	skin: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, borderRadius: 24, borderWidth: 2 },
	orb: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: 'rgba(255,255,255,0.7)' },
	skinText: { flex: 1, gap: 4 },
	skinName: { fontSize: 18, fontWeight: '800' },
	skinNote: { fontSize: 13 },
	input: { minHeight: 72, maxHeight: 120, borderWidth: 1, borderRadius: 14, padding: 12, textAlignVertical: 'top' },
	import: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
	importText: { fontSize: 15, fontWeight: '800' },
})

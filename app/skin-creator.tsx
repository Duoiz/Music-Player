import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Keyboard, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { useThemeStore } from '../src/stores/themeStore'
import { useVibeStore } from '../src/stores/vibeStore'
import { draftHasChanges, remixOf, useStudioStore } from '../src/stores/studioStore'
import { allThemes } from '../src/themes'
import { fixReadability, readabilityIssues } from '../src/utils/themeEditor'
import { planStudioStart } from '../src/utils/studioOpen'
import { ColorPicker } from '../src/components/studio/ColorPicker'
import { Button, PickerContext, STUDIO, type PickRequest } from '../src/components/studio/controls'
import { PAGES, StudioPage, type PageId } from '../src/components/studio/sections'
import { StudioPreview } from '../src/components/studio/StudioPreview'

/**
 * Skin Studio, the one place for customization: it edits a complete copy of a
 * theme, so nothing is lost between opening and saving, and it also holds the
 * app's layout settings, vibes and share codes. The draft is kept on close.
 */
export default function SkinCreatorScreen() {
	const router = useRouter()
	const { editingThemeId, remixThemeId } = useLocalSearchParams<{
		editingThemeId?: string
		remixThemeId?: string
	}>()

	const draft = useStudioStore((s) => s.draft)
	const editingId = useStudioStore((s) => s.editingId)
	const canUndo = useStudioStore((s) => s.past.length > 0)
	const canRedo = useStudioStore((s) => s.future.length > 0)
	const undo = useStudioStore((s) => s.undo)
	const redo = useStudioStore((s) => s.redo)

	const [page, setPage] = useState<PageId>('start')
	const [picking, setPicking] = useState<PickRequest | null>(null)
	const [ready, setReady] = useState(false)
	const started = useRef(false)

	// Open what was asked for, without silently dropping an unfinished draft.
	useEffect(() => {
		if (started.current) return
		started.current = true

		const begin = () => {
			const themes = useThemeStore.getState()
			const tryingId = themes.previewTheme?.id
			themes.setPreview(null)
			const studio = useStudioStore.getState()
			const author = useVibeStore.getState().authorName

			const editing = themes.customThemes.find((t) => t.id === editingThemeId)
			const source =
				allThemes.find((t) => t.id === remixThemeId) ??
				themes.customThemes.find((t) => t.id === remixThemeId)
			const openRequested = () => {
				// getState again: the preview has just been cleared
				const inUse = useThemeStore.getState().getActiveTheme()
				if (editing) studio.open(editing, editing.id)
				else studio.open(remixOf(source ?? inUse, author), null)
				setReady(true)
			}

			const asked = editing ?? source
			const unfinished = studio.draft
			const plan = planStudioStart({
				hasDraft: unfinished !== null,
				changed: draftHasChanges(studio),
				trying: !!unfinished && tryingId === unfinished.id,
				asked: !!asked,
				sameSource: editing
					? studio.editingId === editing.id
					: !!asked && studio.editingId === null && unfinished?.forkedFrom?.id === asked.id,
			})
			if (plan === 'fresh') return openRequested()
			if (plan === 'resume') return setReady(true)
			Alert.alert(
				'Unfinished skin',
				`“${unfinished?.name}” has unsaved changes.`,
				[
					{ text: 'Keep working on it', onPress: () => setReady(true) },
					{ text: 'Throw it away', style: 'destructive', onPress: openRequested },
				],
				{ cancelable: false }
			)
		}

		// the saved draft may still be loading when the Studio opens straight away
		if (useStudioStore.persist.hasHydrated()) begin()
		else {
			const stop = useStudioStore.persist.onFinishHydration(() => {
				stop()
				begin()
			})
		}
	}, [editingThemeId, remixThemeId])

	// while typing, the preview steps aside so the field stays in view
	const [keyboardHeight, setKeyboardHeight] = useState(0)
	useEffect(() => {
		const shown = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardHeight(e.endCoordinates.height))
		const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0))
		return () => {
			shown.remove()
			hidden.remove()
		}
	}, [])

	const close = useCallback(() => router.back(), [router])

	const discard = useCallback(() => {
		useStudioStore.getState().discard()
		close()
	}, [close])

	const saveNow = useCallback(async () => {
		const saved = await useStudioStore.getState().save()
		if (!saved) return
		Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
		close()
	}, [close])

	const handleSave = useCallback(() => {
		const current = useStudioStore.getState().draft
		if (!current) return
		if (readabilityIssues(current).length === 0) return void saveNow()
		Alert.alert('Some text is hard to see', 'The colours can be adjusted for you before saving.', [
			{ text: 'Cancel', style: 'cancel' },
			{ text: 'Save as it is', onPress: () => void saveNow() },
			{
				text: 'Fix and save',
				onPress: () => {
					useStudioStore.getState().apply(`fix:${Date.now()}`, (d) => fixReadability(d))
					void saveNow()
				},
			},
		])
	}, [saveNow])

	const handleTry = useCallback(() => {
		const current = useStudioStore.getState().draft
		if (!current) return
		useThemeStore.getState().setPreview(current)
		close()
	}, [close])

	const headerButton = (
		icon: keyof typeof Ionicons.glyphMap,
		label: string,
		onPress: () => void,
		disabled = false
	) => (
		<TouchableOpacity
			onPress={onPress}
			disabled={disabled}
			style={[styles.navButton, disabled && styles.disabled]}
			accessibilityLabel={label}
		>
			<Ionicons name={icon} size={20} color={STUDIO.text} />
		</TouchableOpacity>
	)

	return (
		<SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
			<View style={styles.navBar}>
				{headerButton('close', 'Close and keep the draft', close)}
				<View style={styles.titles}>
					<Text style={styles.title} numberOfLines={1}>
						{draft?.name ?? 'Skin Studio'}
					</Text>
					<Text style={styles.subtitle}>{editingId ? 'Editing a saved skin' : 'New skin · draft kept'}</Text>
				</View>
				{headerButton('arrow-undo', 'Undo', undo, !canUndo)}
				{headerButton('arrow-redo', 'Redo', redo, !canRedo)}
			</View>

			{ready && draft ? (
				<PickerContext.Provider value={setPicking}>
					{/* hidden rather than removed, so it remembers which screen it shows */}
					<View style={keyboardHeight > 0 && styles.hidden}>
						<StudioPreview theme={draft} />
					</View>

					<View>
						<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pages}>
							{PAGES.map((p) => {
								const active = page === p.id
								return (
									<TouchableOpacity
										key={p.id}
										onPress={() => {
											Haptics.selectionAsync().catch(() => {})
											setPage(p.id)
										}}
										style={[styles.pageTab, active && styles.pageTabActive]}
										accessibilityState={{ selected: active }}
									>
										<Ionicons name={p.icon} size={15} color={active ? STUDIO.onAccent : STUDIO.muted} />
										<Text style={[styles.pageText, active && styles.pageTextActive]}>{p.label}</Text>
									</TouchableOpacity>
								)
							})}
						</ScrollView>
					</View>

					<ScrollView
						key={page}
						style={styles.flex}
						contentContainerStyle={[styles.body, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}
						keyboardShouldPersistTaps="handled"
						showsVerticalScrollIndicator={false}
					>
						<StudioPage page={page} draft={draft} onDiscard={discard} onOpenPage={setPage} />
					</ScrollView>

					<View style={styles.footer}>
						<View style={styles.flex}>
							<Button label="Try in app" icon="eye-outline" onPress={handleTry} />
						</View>
						<View style={styles.flex}>
							<Button
								label={editingId ? 'Save changes' : 'Save and use'}
								icon="checkmark"
								primary
								onPress={handleSave}
							/>
						</View>
					</View>

					{picking && (
						<ColorPicker
							key={picking.title}
							request={picking}
							palette={[
								draft.colors.accentPrimary,
								draft.colors.accentSecondary,
								draft.colors.textPrimary,
								...draft.colors.backgroundGradient,
								...(draft.colors.sceneColors ?? []),
							]}
							onClose={() => setPicking(null)}
						/>
					)}
				</PickerContext.Provider>
			) : (
				<View style={styles.flex} />
			)}
		</SafeAreaView>
	)
}

const styles = StyleSheet.create({
	safeArea: { flex: 1, backgroundColor: STUDIO.bg },
	flex: { flex: 1 },
	hidden: { display: 'none' },
	navBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
	navButton: {
		width: 38,
		height: 38,
		borderRadius: 19,
		backgroundColor: STUDIO.panel,
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabled: { opacity: 0.35 },
	titles: { flex: 1 },
	title: { color: STUDIO.text, fontSize: 16, fontWeight: '700' },
	subtitle: { color: STUDIO.muted, fontSize: 11 },
	pages: { paddingHorizontal: 12, paddingVertical: 10, gap: 7 },
	pageTab: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		paddingHorizontal: 13,
		paddingVertical: 8,
		borderRadius: 16,
		backgroundColor: STUDIO.panel,
	},
	pageTabActive: { backgroundColor: STUDIO.accent },
	pageText: { color: STUDIO.muted, fontSize: 12, fontWeight: '700' },
	pageTextActive: { color: STUDIO.onAccent },
	body: { paddingHorizontal: 12, paddingBottom: 24 },
	footer: {
		flexDirection: 'row',
		gap: 10,
		paddingHorizontal: 12,
		paddingTop: 2,
		paddingBottom: 10,
		borderTopWidth: 1,
		borderTopColor: STUDIO.border,
	},
})

/** Sending looks out and bringing them in: skin codes and vibes in one place. */
import React, { useState } from 'react'
import { Alert, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { useThemeStore } from '../../stores/themeStore'
import { useStudioStore } from '../../stores/studioStore'
import { useVibeStore } from '../../stores/vibeStore'
import { useLayoutStore } from '../../stores/layoutStore'
import { useAutoPlaylistStore } from '../../stores/autoPlaylistStore'
import { createVibe, exportVibe } from '../../utils/vibe'
import { exportThemeToJSON } from '../../utils/themeBuilder'
import { readSharedCode } from '../../utils/sharedCode'
import type { ResolvedTheme, VibeBundle } from '../../types'
import { Button, STUDIO, Section } from './controls'

async function send(message: string, title: string) {
	try {
		await Share.share({ message, title })
	} catch {
		Alert.alert('Could not share', 'Sharing was cancelled or is unavailable.')
	}
}

const succeeded = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})

/**
 * After something new is applied to the app, shows it in the Studio too, unless
 * that would drop unsaved work. Returns the sentence to add to the message.
 */
function showAppliedSkin(): string {
	const themes = useThemeStore.getState()
	const applied = themes.customThemes.find((t) => t.id === themes.activeThemeId)
	if (!applied) return ''
	return useStudioStore.getState().openIfUnchanged(applied, applied.id)
		? ''
		: ' Your unfinished skin is still open here.'
}

export function SharePage({ draft }: { draft: ResolvedTheme }) {
	const vibes = useVibeStore((s) => s.vibes)
	const authorName = useVibeStore((s) => s.authorName)
	const setAuthorName = useVibeStore((s) => s.setAuthorName)
	const saveVibe = useVibeStore((s) => s.saveVibe)
	const deleteVibe = useVibeStore((s) => s.deleteVibe)
	const applyVibe = useVibeStore((s) => s.applyVibe)

	const [name, setName] = useState('')
	const [code, setCode] = useState('')

	const handleSaveVibe = () => {
		if (!name.trim()) {
			Alert.alert('Name your vibe', 'Give it a name so you can find it later.')
			return
		}
		saveVibe(
			createVibe({
				name,
				author: authorName,
				theme: draft,
				layout: useLayoutStore.getState().layout,
				playlist: useAutoPlaylistStore.getState().defaultConfig ?? undefined,
			})
		)
		setName('')
		succeeded()
	}

	const handleApply = async (bundle: VibeBundle) => {
		await applyVibe(bundle)
		succeeded()
		const note = showAppliedSkin()
		Alert.alert('Vibe applied', `Theme, layout and Smart Mix settings from “${bundle.name}” are on.${note}`)
	}

	const handleImport = async () => {
		const shared = readSharedCode(code)
		if (!shared) {
			Alert.alert('Code not recognised', 'Paste the whole of a skin code or a shared vibe.')
			return
		}
		setCode('')
		if (shared.kind === 'vibe') {
			saveVibe(shared.vibe)
			succeeded()
			Alert.alert('Vibe added', `“${shared.vibe.name}” by ${shared.vibe.author} is under My vibes. Tap Apply to use it.`)
			return
		}
		const added = await useThemeStore.getState().addCustomTheme(shared.theme)
		succeeded()
		const note = showAppliedSkin()
		Alert.alert('Skin imported', `“${added.name}” is saved to your skins and applied.${note}`)
	}

	return (
		<>
			<Section title="Share this skin" hint="Sends the skin you are working on as a code others can import.">
				<Button
					label="Share skin code"
					icon="share-outline"
					onPress={() => send(exportThemeToJSON(draft), draft.name)}
				/>
			</Section>

			<Section title="Import" hint="Takes a skin code or a shared vibe.">
				<TextInput
					style={[styles.input, styles.code]}
					value={code}
					onChangeText={setCode}
					placeholder="Paste a code here..."
					placeholderTextColor={STUDIO.muted}
					autoCapitalize="none"
					autoCorrect={false}
					multiline
					accessibilityLabel="Skin code or vibe"
				/>
				<Button label="Import" icon="download-outline" onPress={handleImport} disabled={!code.trim()} />
			</Section>

			<Section
				title="Vibes"
				hint="A vibe bundles this skin, your layout and Smart Mix settings. It never includes songs or listening data."
			>
				<TextInput
					style={styles.input}
					value={authorName}
					onChangeText={setAuthorName}
					placeholder="Your creator name"
					placeholderTextColor={STUDIO.muted}
					maxLength={40}
					accessibilityLabel="Creator name"
				/>
				<TextInput
					style={styles.input}
					value={name}
					onChangeText={setName}
					placeholder="Vibe name"
					placeholderTextColor={STUDIO.muted}
					maxLength={60}
					accessibilityLabel="Vibe name"
				/>
				<Button label="Save as vibe" icon="bookmark-outline" onPress={handleSaveVibe} />

				{vibes.length === 0 && <Text style={styles.empty}>No vibes saved yet.</Text>}
				{vibes.map(({ id, bundle }) => (
					<View key={id} style={styles.vibe}>
						<View style={styles.vibeText}>
							<Text style={styles.vibeName} numberOfLines={1}>
								{bundle.name}
							</Text>
							<Text style={styles.vibeAuthor} numberOfLines={1}>
								by {bundle.author}
							</Text>
						</View>
						<TouchableOpacity style={styles.apply} onPress={() => handleApply(bundle)}>
							<Text style={styles.applyText}>Apply</Text>
						</TouchableOpacity>
						<TouchableOpacity
							style={styles.icon}
							onPress={() => send(exportVibe(bundle), bundle.name)}
							accessibilityLabel={`Share ${bundle.name}`}
						>
							<Ionicons name="share-outline" size={20} color={STUDIO.accent} />
						</TouchableOpacity>
						<TouchableOpacity
							style={styles.icon}
							onPress={() =>
								Alert.alert('Delete vibe', `Remove “${bundle.name}”?`, [
									{ text: 'Cancel', style: 'cancel' },
									{ text: 'Delete', style: 'destructive', onPress: () => deleteVibe(id) },
								])
							}
							accessibilityLabel={`Delete ${bundle.name}`}
						>
							<Ionicons name="trash-outline" size={20} color={STUDIO.muted} />
						</TouchableOpacity>
					</View>
				))}
			</Section>
		</>
	)
}

const styles = StyleSheet.create({
	input: {
		color: STUDIO.text,
		backgroundColor: STUDIO.panelAlt,
		borderRadius: 12,
		paddingHorizontal: 12,
		paddingVertical: 10,
		fontSize: 14,
		marginTop: 4,
	},
	code: { minHeight: 90, maxHeight: 160, textAlignVertical: 'top', fontSize: 12 },
	empty: { color: STUDIO.muted, fontSize: 12, marginTop: 8 },
	vibe: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: STUDIO.border,
	},
	vibeText: { flex: 1 },
	vibeName: { color: STUDIO.text, fontSize: 13, fontWeight: '700' },
	vibeAuthor: { color: STUDIO.muted, fontSize: 12 },
	apply: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: STUDIO.accent },
	applyText: { color: STUDIO.onAccent, fontSize: 12, fontWeight: '700' },
	icon: { padding: 6 },
})

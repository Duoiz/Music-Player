import React, { useCallback, useMemo, useState } from 'react'
import { Ionicons } from '@expo/vector-icons'
import {
	StyleSheet,
	Text,
	View,
	FlatList,
	TouchableOpacity,
	Alert,
} from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useSkin, useTheme } from '../../src/components/ThemeProvider'
import { ThemeCard } from '../../src/components/ThemeCard'
import { ThemeBackdrop } from '../../src/components/backdrop/ThemeBackdrop'
import { useThemeStore } from '../../src/stores/themeStore'
import { useCanvasSkinStore, useWornSkin } from '../../src/stores/canvasSkinStore'
import { allThemes, freeThemes, premiumThemes } from '../../src/themes'
import * as Haptics from 'expo-haptics'
import type { ThemeStyle } from '../../src/types'

type Filter = 'all' | 'mine' | 'builtin' | 'specialty'

const featuredTheme: ThemeStyle | undefined =
	allThemes.find((t) => t.isFeatured) || allThemes.find((t) => t.id === 'steampunk-chronograph')

/**
 * Theme Store screen — browse and apply visual skins.
 * Free themes + premium themes + In-App Skin Creator for custom skins.
 */
export default function ThemesScreen() {
	const router = useRouter()
	const theme = useTheme()
	const skin = useSkin()
	const activeThemeId = useThemeStore((s) => s.activeThemeId)
	const setTheme = useThemeStore((s) => s.setTheme)
	const isThemeUnlocked = useThemeStore((s) => s.isThemeUnlocked)
	const isPremiumUser = useThemeStore((s) => s.isPremiumUser)
	const unlockPremium = useThemeStore((s) => s.unlockPremium)
	const customThemes = useThemeStore((s) => s.customThemes)
	const deleteCustomTheme = useThemeStore((s) => s.deleteCustomTheme)

	const [filter, setFilter] = useState<Filter>('all')
	const worn = useWornSkin()

	const handleThemePress = useCallback(
		(themeId: string) => {
			const isUnlocked = isThemeUnlocked(themeId)
			if (isUnlocked) {
				useCanvasSkinStore.getState().wear(null)
				setTheme(themeId)
			} else {
				Alert.alert(
					'Premium Theme',
					'This theme requires a premium subscription. Unlock all premium themes?',
					[
						{ text: 'Not now', style: 'cancel' },
						{
							text: 'Unlock Premium',
							onPress: () => {
								unlockPremium()
								useCanvasSkinStore.getState().wear(null)
								setTheme(themeId)
							},
						},
					]
				)
			}
		},
		[isThemeUnlocked, setTheme, unlockPremium]
	)

	const handleEditCustomTheme = useCallback(
		(themeId: string) => {
			router.push({
				pathname: '/skin-creator',
				params: { editingThemeId: themeId },
			})
		},
		[router]
	)

	const handleRemixTheme = useCallback(
		(themeId: string) => {
			// customizing copies a theme, so a locked one has to be unlocked first
			if (!isThemeUnlocked(themeId)) {
				handleThemePress(themeId)
				return
			}
			Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
			router.push({
				pathname: '/skin-creator',
				params: { remixThemeId: themeId },
			})
		},
		[router, isThemeUnlocked, handleThemePress]
	)

	const handleDeleteCustomTheme = useCallback(
		(themeId: string, themeName: string) => {
			Alert.alert(
				'Delete Skin',
				`Are you sure you want to remove "${themeName}" from your custom skins?`,
				[
					{ text: 'Cancel', style: 'cancel' },
					{
						text: 'Delete',
						style: 'destructive',
						onPress: () => {
							Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
							deleteCustomTheme(themeId)
						},
					},
				]
			)
		},
		[deleteCustomTheme]
	)

	const customIds = useMemo(() => new Set(customThemes.map((t) => t.id)), [customThemes])

	const data = useMemo<ThemeStyle[]>(() => {
		switch (filter) {
			case 'mine':
				return customThemes
			case 'builtin':
				return freeThemes
			case 'specialty':
				return premiumThemes
			default:
				return [...customThemes, ...freeThemes, ...premiumThemes]
		}
	}, [filter, customThemes])

	const filters: { id: Filter; label: string }[] = [
		{ id: 'all', label: 'All' },
		...(customThemes.length > 0 ? [{ id: 'mine' as Filter, label: `Mine (${customThemes.length})` }] : []),
		{ id: 'builtin', label: 'Built-in' },
		{ id: 'specialty', label: 'Specialty' },
	]

	const accent = theme.colors.accentPrimary

	const renderItem = useCallback(
		({ item }: { item: ThemeStyle }) => {
			const isCustom = customIds.has(item.id)
			return (
				<View style={styles.cell}>
					<ThemeCard
						themeStyle={item}
						isActive={!worn && activeThemeId === item.id}
						isLocked={!isCustom && !!item.isPremium && !isThemeUnlocked(item.id)}
						onPress={() => handleThemePress(item.id)}
						onRemix={() => handleRemixTheme(item.id)}
					/>
					{isCustom && (
						<View style={styles.customCardActions}>
							<TouchableOpacity
								onPress={() => handleEditCustomTheme(item.id)}
								style={styles.customActionBtn}
								hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
							>
								<Ionicons name="pencil" size={14} color="#38bdf8" />
							</TouchableOpacity>
							<TouchableOpacity
								onPress={() => handleDeleteCustomTheme(item.id, item.name)}
								style={styles.customActionBtn}
								hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
							>
								<Ionicons name="trash-outline" size={14} color="#f87171" />
							</TouchableOpacity>
						</View>
					)}
				</View>
			)
		},
		[
			customIds,
			activeThemeId,
			worn,
			isThemeUnlocked,
			handleThemePress,
			handleRemixTheme,
			handleEditCustomTheme,
			handleDeleteCustomTheme,
		]
	)

	const renderListHeader = () => {
		if (filter === 'specialty' && !isPremiumUser) {
			return (
				<TouchableOpacity
					style={[styles.unlockRow, { borderColor: accent }]}
					onPress={() => {
						Alert.alert(
							'Unlock Premium',
							'In the full version, this connects to a payment provider. For now, tap OK to unlock all specialty themes.',
							[
								{ text: 'Cancel', style: 'cancel' },
								{ text: 'OK', onPress: unlockPremium },
							]
						)
					}}
				>
					<Ionicons name="lock-open-outline" size={16} color={accent} />
					<Text style={[styles.unlockText, { color: accent }]}>Unlock all specialty skins</Text>
				</TouchableOpacity>
			)
		}

		if (filter === 'all' && featuredTheme) {
			const isFeaturedActive = !worn && activeThemeId === featuredTheme.id
			return (
				<LinearGradient
					colors={['#2E1E14', '#19110B']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={styles.featuredRow}
				>
					<Ionicons name="flame" size={18} color="#F5D061" />
					<View style={styles.featuredInfo}>
						<Text style={styles.featuredBadgeText}>SKIN OF THE WEEK</Text>
						<Text style={styles.featuredTitle} numberOfLines={1}>
							{featuredTheme.name}
						</Text>
					</View>
					<TouchableOpacity
						activeOpacity={0.85}
						onPress={() => {
							Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
							useCanvasSkinStore.getState().wear(null)
							setTheme(featuredTheme.id)
						}}
						style={[styles.featuredBtn, isFeaturedActive && styles.featuredBtnActive]}
					>
						<Text style={[styles.featuredBtnText, isFeaturedActive && styles.featuredBtnTextActive]}>
							{isFeaturedActive ? 'Active' : 'Apply'}
						</Text>
					</TouchableOpacity>
					<TouchableOpacity
						activeOpacity={0.85}
						onPress={() => handleRemixTheme(featuredTheme.id)}
						style={styles.featuredBtn}
						accessibilityLabel="Remix this skin"
					>
						<Ionicons name="git-branch-outline" size={15} color="#FFE082" />
					</TouchableOpacity>
				</LinearGradient>
			)
		}

		return null
	}

	return (
		<LinearGradient
			colors={theme.colors.backgroundGradient as [string, string, ...string[]]}
			start={theme.colors.backgroundGradientStart}
			end={theme.colors.backgroundGradientEnd}
			style={styles.container}
		>
			<ThemeBackdrop />
			<SafeAreaView style={styles.safeArea} edges={['top']}>
				{/* Pinned header: title, actions and filters stay visible while the grid scrolls */}
				<View style={styles.header}>
					<View style={styles.titleRow}>
						<Text
							style={[styles.title, skin.heading, { fontWeight: theme.typography.titleWeight }]}
						>
							Themes
						</Text>
						<TouchableOpacity
							onPress={() => router.push('/skin-studio')}
							style={[styles.headerBtn, { backgroundColor: accent, borderColor: accent }]}
							accessibilityLabel="Open Skin Studio to make a skin"
						>
							<Ionicons name="sparkles" size={16} color={theme.colors.textOnAccent} />
							<Text style={[styles.headerBtnText, { color: theme.colors.textOnAccent }]}>Skin Studio</Text>
						</TouchableOpacity>
					</View>

					<TouchableOpacity
						onPress={() => router.push('/skin-showcase')}
						style={[styles.readyRow, { borderColor: accent, backgroundColor: theme.colors.controlBackground }]}
						accessibilityRole="button"
						accessibilityLabel="Ready-made skins, shown running"
					>
						<Ionicons name="play-circle" size={22} color={accent} />
						<View style={styles.readyText}>
							<Text style={[styles.readyTitle, { color: theme.colors.controlIcon }]}>Ready-made skins</Text>
							<Text style={[styles.readyNote, { color: theme.colors.controlIcon }]} numberOfLines={1}>
								{worn ? `Wearing ${worn.name} across the app` : 'Watch them run, then wear one all over the app'}
							</Text>
						</View>
						<Ionicons name="chevron-forward" size={18} color={theme.colors.controlIcon} />
					</TouchableOpacity>

					<View style={styles.filterRow}>
						{filters.map((f) => {
							const active = filter === f.id
							return (
								<TouchableOpacity
									key={f.id}
									onPress={() => {
										Haptics.selectionAsync()
										setFilter(f.id)
									}}
									style={[
										styles.filterChip,
										active
											? { backgroundColor: accent }
											: { backgroundColor: theme.colors.controlBackground },
									]}
								>
									<Text
										numberOfLines={1}
										style={[
											styles.filterText,
											active
												? { color: theme.colors.textOnAccent, fontWeight: '700' }
												: { color: theme.colors.controlIcon },
										]}
									>
										{f.label}
									</Text>
								</TouchableOpacity>
							)
						})}
					</View>
				</View>

				<FlatList
					key={filter}
					data={data}
					numColumns={2}
					keyExtractor={(t) => t.id}
					renderItem={renderItem}
					ListHeaderComponent={renderListHeader}
					columnWrapperStyle={styles.columnWrapper}
					contentContainerStyle={styles.gridContent}
					initialNumToRender={6}
					windowSize={5}
					showsVerticalScrollIndicator={false}
				/>
			</SafeAreaView>
		</LinearGradient>
	)
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	safeArea: { flex: 1 },

	header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 10 },
	titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
	title: { fontSize: 26, letterSpacing: -0.5 },
	headerBtn: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 12,
		paddingVertical: 7,
		borderRadius: 16,
		borderWidth: 1,
	},
	headerBtnText: { fontSize: 12, fontWeight: '700' },

	readyRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 12,
		paddingVertical: 10,
		borderRadius: 14,
		borderWidth: 1,
	},
	readyText: { flex: 1 },
	readyTitle: { fontSize: 14, fontWeight: '800' },
	readyNote: { fontSize: 11, opacity: 0.75 },

	filterRow: { flexDirection: 'row', gap: 6 },
	filterChip: { flex: 1, paddingVertical: 8, borderRadius: 18, alignItems: 'center' },
	filterText: { fontSize: 12 },

	// Room for the floating mini-player + tab bar
	gridContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 150 },
	columnWrapper: { justifyContent: 'space-between' },
	cell: { width: '48%', marginBottom: 12 },
	customCardActions: {
		flexDirection: 'row',
		justifyContent: 'flex-end',
		gap: 8,
		marginTop: 4,
		paddingHorizontal: 4,
	},
	customActionBtn: {
		padding: 4,
		borderRadius: 6,
		backgroundColor: 'rgba(255, 255, 255, 0.08)',
	},

	unlockRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		paddingVertical: 10,
		borderRadius: 12,
		borderWidth: 1,
		marginBottom: 12,
		backgroundColor: 'rgba(0,0,0,0.15)',
	},
	unlockText: { fontSize: 13, fontWeight: '700' },

	/* Skin of the Week (slim row) */
	featuredRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 12,
		paddingVertical: 10,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: 'rgba(218, 165, 32, 0.4)',
		marginBottom: 12,
	},
	featuredInfo: { flex: 1 },
	featuredBadgeText: { color: '#D4AF37', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
	featuredTitle: { color: '#F5D061', fontSize: 15, fontWeight: '800' },
	featuredBtn: {
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: 'rgba(218, 165, 32, 0.6)',
		backgroundColor: 'rgba(218, 165, 32, 0.15)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	featuredBtnActive: { backgroundColor: '#F5D061', borderColor: '#F5D061' },
	featuredBtnText: { color: '#F5D061', fontSize: 12, fontWeight: '700' },
	featuredBtnTextActive: { color: '#1A120B' },
})

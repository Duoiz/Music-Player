import React, { useMemo, useState } from 'react'
import { Alert, FlatList, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useTheme } from '../src/components/ThemeProvider'
import { ThemeBackdrop } from '../src/components/backdrop/ThemeBackdrop'
import { useApiLogStore, ApiErrorEntry, ApiStats } from '../src/stores/apiLogStore'
import { API_DEFINITIONS, ApiName, ERROR_LABELS, friendlyMessage } from '../src/logging/errors'
import { API_BASE_URL } from '../src/services/api'

const timeOf = (at: number) =>
	new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function summary(stats: ApiStats | undefined): string {
	if (!stats || stats.calls === 0) return 'Not used yet'
	const ok = Math.round(((stats.calls - stats.failures) / stats.calls) * 100)
	const average = Math.round(stats.totalMs / stats.calls)
	return `${stats.calls} calls · ${ok}% ok${average > 0 ? ` · ${average} ms` : ''}`
}

const report = (errors: ApiErrorEntry[]) =>
	errors
		.map(
			(e) =>
				`${new Date(e.at).toISOString()} ${e.api} ${e.kind}${e.status ? ` ${e.status}` : ''}${e.count > 1 ? ` x${e.count}` : ''}: ${e.detail}`
		)
		.join('\n')

/**
 * Admin logs: every API the app uses, how often it fails and why. Listeners
 * only ever see the short sentence; the technical detail lives here.
 */
export default function AdminScreen() {
	const theme = useTheme()
	const router = useRouter()
	const errors = useApiLogStore((s) => s.errors)
	const stats = useApiLogStore((s) => s.stats)
	const clear = useApiLogStore((s) => s.clear)

	const [filter, setFilter] = useState<ApiName | null>(null)
	const [openId, setOpenId] = useState<string | null>(null)

	const shown = useMemo(() => errors.filter((e) => !filter || e.api === filter), [errors, filter])
	const failuresOf = (api: ApiName) => errors.filter((e) => e.api === api).reduce((n, e) => n + e.count, 0)
	const selected = API_DEFINITIONS.find((d) => d.id === filter)

	const text = { color: theme.colors.textPrimary }
	const muted = { color: theme.colors.textSecondary }
	const surface = { backgroundColor: theme.colors.controlBackground, borderColor: theme.colors.divider }

	const share = () => {
		if (shown.length === 0) Alert.alert('Nothing to share', 'No errors have been recorded here.')
		else Share.share({ message: report(shown) })
	}

	const confirmClear = () =>
		Alert.alert('Clear log?', selected ? `Remove the ${selected.name} entries.` : 'Remove every entry.', [
			{ text: 'Cancel', style: 'cancel' },
			{ text: 'Clear', style: 'destructive', onPress: () => clear(filter ?? undefined) },
		])

	const chip = (id: ApiName | null, label: string, failures: number) => {
		const active = filter === id
		return (
			<TouchableOpacity
				key={label}
				style={[styles.chip, surface, active && { backgroundColor: theme.colors.accentPrimary }]}
				onPress={() => setFilter(id)}
				accessibilityState={{ selected: active }}
			>
				<Text style={[styles.chipText, { color: active ? theme.colors.textOnAccent : theme.colors.textPrimary }]}>
					{label}
					{failures > 0 ? ` ${failures}` : ''}
				</Text>
			</TouchableOpacity>
		)
	}

	const headerButton = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
		<TouchableOpacity onPress={onPress} style={[styles.round, surface]} accessibilityLabel={label}>
			<Ionicons name={icon} size={18} color={theme.colors.controlIcon} />
		</TouchableOpacity>
	)

	return (
		<LinearGradient
			colors={theme.colors.backgroundGradient as [string, string, ...string[]]}
			start={theme.colors.backgroundGradientStart}
			end={theme.colors.backgroundGradientEnd}
			style={styles.fill}
		>
			<ThemeBackdrop />
			<SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
				<View style={styles.header}>
					{headerButton('chevron-back', 'Back', () => router.back())}
					<View style={styles.fill}>
						<Text style={[styles.title, text]}>Admin logs</Text>
						<Text style={[styles.small, muted]} numberOfLines={1}>
							{API_BASE_URL.replace(/^https?:\/\//, '')}
						</Text>
					</View>
					{headerButton('speedometer-outline', 'Renderer test', () => router.push('/canvas-test'))}
					{headerButton('share-outline', 'Share log', share)}
					{headerButton('trash-outline', 'Clear log', confirmClear)}
				</View>

				<View>
					<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
						{chip(null, 'All', errors.reduce((n, e) => n + e.count, 0))}
						{API_DEFINITIONS.map((d) => chip(d.id, d.name, failuresOf(d.id)))}
					</ScrollView>
				</View>

				{selected && (
					<Text style={[styles.stats, muted]}>
						{selected.about} · {summary(stats[selected.id])}
					</Text>
				)}

				<FlatList
					data={shown}
					keyExtractor={(e) => e.id}
					contentContainerStyle={styles.list}
					ListEmptyComponent={<Text style={[styles.empty, muted]}>No errors recorded.</Text>}
					renderItem={({ item }) => {
						const open = openId === item.id
						return (
							<TouchableOpacity style={[styles.row, surface]} onPress={() => setOpenId(open ? null : item.id)}>
								<View style={styles.rowTop}>
									<Text style={[styles.rowTitle, text]} numberOfLines={1}>
										{API_DEFINITIONS.find((d) => d.id === item.api)?.name} · {ERROR_LABELS[item.kind]}
										{item.status ? ` (${item.status})` : ''}
										{item.count > 1 ? ` ×${item.count}` : ''}
									</Text>
									<Text style={[styles.small, muted]}>{timeOf(item.at)}</Text>
								</View>
								<Text style={[styles.mono, muted]} numberOfLines={open ? undefined : 1} selectable={open}>
									{item.detail}
								</Text>
								{open && (
									<Text style={[styles.small, muted]}>
										Listener saw: {friendlyMessage(item.api, item.kind)}
										{item.durationMs ? `  (after ${item.durationMs} ms)` : ''}
									</Text>
								)}
							</TouchableOpacity>
						)
					}}
				/>
			</SafeAreaView>
		</LinearGradient>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
	round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
	title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
	small: { fontSize: 12 },
	chips: { paddingHorizontal: 16, gap: 8, paddingBottom: 8 },
	chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1 },
	chipText: { fontSize: 12, fontWeight: '700' },
	stats: { fontSize: 12, paddingHorizontal: 16, paddingBottom: 8 },
	list: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
	empty: { fontSize: 14, paddingVertical: 20 },
	row: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 },
	rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
	rowTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
	mono: { fontSize: 11, fontFamily: 'monospace' },
})

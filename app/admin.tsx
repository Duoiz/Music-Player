import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, BackHandler, Share, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTheme } from '../src/components/ThemeProvider'
import { ScreenShell, HeaderAction } from '../src/components/kit/ScreenShell'
import { ChoiceRow, Choice } from '../src/components/kit/ChoiceRow'
import { FittedWheel } from '../src/components/kit/TripleWheel'
import { EmptyState } from '../src/components/kit/EmptyState'
import { GlassCard } from '../src/components/GlassCard'
import { useApiLogStore, ApiErrorEntry, ApiStats } from '../src/stores/apiLogStore'
import { API_DEFINITIONS, API_GROUPS, ApiName, ERROR_LABELS, friendlyMessage } from '../src/logging/errors'
import { API_BASE_URL } from '../src/services/api'

type GroupId = (typeof API_GROUPS)[number]['id']

const GROUP_ICONS: Record<GroupId, Choice<GroupId>['icon']> = {
	online: 'cloud-outline',
	files: 'folder-outline',
	sound: 'musical-notes-outline',
}

const timeOf = (at: number) =>
	new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function summary(stats: ApiStats | undefined): string {
	if (!stats || stats.calls === 0) return 'Not used yet'
	const ok = Math.round(((stats.calls - stats.failures) / stats.calls) * 100)
	const average = Math.round(stats.totalMs / stats.calls)
	return `${stats.calls} calls · ${ok}% ok${average > 0 ? ` · ${average} ms` : ''}`
}

function report(errors: ApiErrorEntry[]): string {
	return errors
		.map(
			(e) =>
				`${new Date(e.at).toISOString()} ${e.api} ${e.kind}${e.status ? ` ${e.status}` : ''}${e.count > 1 ? ` x${e.count}` : ''}: ${e.detail}`
		)
		.join('\n')
}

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

	const [groupId, setGroupId] = useState<GroupId | null>(null)
	const [apiId, setApiId] = useState<ApiName | null>(null)
	const [selected, setSelected] = useState(0)

	const back = useCallback(() => {
		if (apiId) setApiId(null)
		else if (groupId) setGroupId(null)
		else router.back()
	}, [apiId, groupId, router])

	useEffect(() => {
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			back()
			return true
		})
		return () => subscription.remove()
	}, [back])

	const group = API_GROUPS.find((g) => g.id === groupId)
	const api = API_DEFINITIONS.find((d) => d.id === apiId)
	const shown = useMemo(() => errors.filter((e) => !apiId || e.api === apiId), [errors, apiId])
	const countFor = (ids: ApiName[]) => errors.filter((e) => ids.includes(e.api)).reduce((n, e) => n + e.count, 0)
	const detail = shown[Math.min(selected, shown.length - 1)]

	const actions: HeaderAction[] = [
		{
			icon: 'share-outline',
			label: 'Share log',
			onPress: () => {
				if (shown.length === 0) Alert.alert('Nothing to share', 'No errors have been recorded here.')
				else Share.share({ message: report(shown) })
			},
		},
		{
			icon: 'trash-outline',
			label: 'Clear log',
			onPress: () =>
				Alert.alert('Clear log?', api ? `Remove the ${api.name} entries.` : 'Remove every entry.', [
					{ text: 'Cancel', style: 'cancel' },
					{ text: 'Clear', style: 'destructive', onPress: () => clear(apiId ?? undefined) },
				]),
		},
	]

	const renderBody = () => {
		if (api) {
			if (shown.length === 0) {
				return <EmptyState icon="checkmark-circle-outline" title="No errors" message={summary(stats[api.id])} />
			}
			return (
				<View style={styles.fill}>
					<FittedWheel
						items={shown}
						keyOf={(e) => e.id}
						maxItemSize={78}
						showCounter
						label={`${api.name} errors`}
						onIndexChange={setSelected}
						renderItem={(e, focused) => (
							<View
								style={[
									styles.entry,
									{
										backgroundColor: theme.colors.controlBackground,
										borderColor: focused ? theme.colors.accentPrimary : theme.colors.divider,
									},
								]}
							>
								<Text numberOfLines={1} style={[styles.entryTitle, { color: theme.colors.textPrimary }]}>
									{ERROR_LABELS[e.kind]}
									{e.status ? ` (${e.status})` : ''}
									{e.count > 1 ? `  ×${e.count}` : ''}
								</Text>
								<Text style={[styles.small, { color: theme.colors.textSecondary }]}>{timeOf(e.at)}</Text>
							</View>
						)}
					/>
					{detail && (
						<View style={styles.fill}>
							<GlassCard fill style={styles.fill} intensity="light">
								<Text style={[styles.small, { color: theme.colors.textSecondary }]}>Listener saw</Text>
								<Text style={[styles.message, { color: theme.colors.textPrimary }]}>
									{friendlyMessage(detail.api, detail.kind)}
								</Text>
								<Text style={[styles.small, { color: theme.colors.textSecondary }]}>
									Technical detail{detail.durationMs ? ` · after ${detail.durationMs} ms` : ''}
								</Text>
								<Text selectable numberOfLines={6} style={[styles.mono, { color: theme.colors.textPrimary }]}>
									{detail.detail}
								</Text>
							</GlassCard>
						</View>
					)}
				</View>
			)
		}

		if (group) {
			return (
				<ChoiceRow
					stacked
					choices={group.apis.map((d) => {
						const failures = countFor([d.id])
						return {
							id: d.id,
							label: failures > 0 ? `${d.name} · ${failures} error${failures === 1 ? '' : 's'}` : d.name,
							icon: failures > 0 ? 'alert-circle-outline' : 'checkmark-circle-outline',
							hint: `${d.about}\n${summary(stats[d.id])}`,
						}
					})}
					onSelect={(id) => {
						setSelected(0)
						setApiId(id)
					}}
				/>
			)
		}

		return (
			<ChoiceRow
				stacked
				choices={API_GROUPS.map((g) => {
					const failures = countFor(g.apis.map((a) => a.id))
					return {
						id: g.id,
						label: g.name,
						icon: GROUP_ICONS[g.id],
						hint: `${g.apis.map((a) => a.name).join(', ')}\n${failures === 0 ? 'No errors' : `${failures} errors`}`,
					}
				})}
				onSelect={setGroupId}
			/>
		)
	}

	return (
		<ScreenShell
			title={api?.name ?? group?.name ?? 'Admin logs'}
			subtitle={api ? summary(stats[api.id]) : API_BASE_URL.replace(/^https?:\/\//, '')}
			onBack={back}
			actions={actions}
			aboveTabBar={false}
		>
			{renderBody()}
		</ScreenShell>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 10 },
	entry: { flex: 1, borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, justifyContent: 'center', gap: 4 },
	entryTitle: { fontSize: 15, fontWeight: '700' },
	small: { fontSize: 12, marginBottom: 4 },
	message: { fontSize: 15, marginBottom: 12 },
	mono: { fontSize: 12, fontFamily: 'monospace' },
})

import React, { useCallback, useMemo, useState } from 'react'
import { Alert, BackHandler, Linking, StyleSheet, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ScreenShell, HeaderAction } from '../../src/components/kit/ScreenShell'
import { ChoiceRow, Choice } from '../../src/components/kit/ChoiceRow'
import { FittedWheel } from '../../src/components/kit/TripleWheel'
import { WheelCard } from '../../src/components/kit/WheelCard'
import { EmptyState } from '../../src/components/kit/EmptyState'
import { SongBrowser } from '../../src/components/songs/SongBrowser'
import { GroupBrowser } from '../../src/components/library/GroupBrowser'
import { PlaylistModal } from '../../src/components/PlaylistModal'
import { usePlaylistStore } from '../../src/stores/playlistStore'
import { useDownloadStore } from '../../src/stores/downloadStore'
import { useDeviceMediaStore } from '../../src/stores/deviceMediaStore'
import { groupTracks } from '../../src/utils/groups'
import { analyzeLibrary, ISSUE_LABELS, LibraryIssueKind } from '../../src/utils/libraryHealth'

/** Where you are in the library; each step shows at most three things. */
type Place =
	| { at: 'home' }
	| { at: 'phone' }
	| { at: 'songs' }
	| { at: 'artists' }
	| { at: 'albums' }
	| { at: 'group'; by: 'artist' | 'album'; name: string }
	| { at: 'offline' }
	| { at: 'playlists' }
	| { at: 'playlist'; id: string }
	| { at: 'health' }
	| { at: 'issues'; kind: LibraryIssueKind }

const parentOf = (place: Place): Place => {
	switch (place.at) {
		case 'songs':
		case 'artists':
		case 'albums':
		case 'health':
			return { at: 'phone' }
		case 'group':
			return { at: place.by === 'artist' ? 'artists' : 'albums' }
		case 'playlist':
			return { at: 'playlists' }
		case 'issues':
			return { at: 'health' }
		default:
			return { at: 'home' }
	}
}

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

export default function LibraryScreen() {
	const router = useRouter()
	const [place, setPlace] = useState<Place>({ at: 'home' })
	const [creating, setCreating] = useState(false)

	const playlists = usePlaylistStore((s) => s.playlists)
	const deletePlaylist = usePlaylistStore((s) => s.deletePlaylist)
	const downloads = useDownloadStore((s) => s.downloadedTracks)
	const songs = useDeviceMediaStore((s) => s.deviceTracks)
	const duplicates = useDeviceMediaStore((s) => s.duplicates)
	const isScanning = useDeviceMediaStore((s) => s.isScanning)
	const status = useDeviceMediaStore((s) => s.status)
	const message = useDeviceMediaStore((s) => s.message)
	const scan = useDeviceMediaStore((s) => s.scanTracks)

	const artists = useMemo(() => groupTracks(songs, 'artist'), [songs])
	const albums = useMemo(() => groupTracks(songs, 'album'), [songs])
	const offline = useMemo(() => [...downloads].sort((a, b) => a.title.localeCompare(b.title)), [downloads])
	const issues = useMemo(
		() => (place.at === 'health' || place.at === 'issues' ? analyzeLibrary(songs, duplicates) : []),
		[place.at, songs, duplicates]
	)

	// the phone's back button goes up one level before leaving the tab
	useFocusEffect(
		useCallback(() => {
			const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
				if (place.at === 'home') return false
				setPlace(parentOf(place))
				return true
			})
			return () => subscription.remove()
		}, [place])
	)

	const scanAction: HeaderAction = { icon: 'refresh', label: 'Scan phone', onPress: scan, busy: isScanning }
	const mixAction: HeaderAction = { icon: 'sparkles', label: 'Smart mix', onPress: () => router.push('/mix') }

	let title = 'Library'
	let subtitle: string | undefined
	let actions: HeaderAction[] = []
	let body: React.ReactNode = null

	/** Explains an empty phone library and offers the right next step. */
	const renderScanState = () => {
		if (isScanning) {
			return <EmptyState icon="scan" busy title="Looking for music…" message="Reading MP3, M4A, FLAC and more." />
		}
		if (status === 'blocked') {
			return (
				<EmptyState
					icon="lock-closed-outline"
					title="Music access is off"
					message="Turn on the audio permission in Settings, then scan again."
					actionLabel="Open Settings"
					onAction={() => Linking.openSettings()}
				/>
			)
		}
		if (status === 'unavailable') {
			return (
				<EmptyState
					icon="construct-outline"
					title="This build can't scan"
					message="Install the newest app build to read music from your phone."
				/>
			)
		}
		const problem =
			status === 'denied' ? 'Allow audio access to list your songs.' : status === 'error' ? message : null
		return (
			<EmptyState
				icon="musical-notes-outline"
				title={status === 'ok' ? 'No audio files found' : 'Find your music'}
				message={
					problem ??
					(status === 'ok'
						? 'Copy songs into your Music or Download folder, then scan again.'
						: 'Scan the phone for MP3s and other songs.')
				}
				actionLabel={status ? 'Scan again' : 'Scan phone'}
				onAction={scan}
			/>
		)
	}

	switch (place.at) {
		case 'home': {
			actions = [mixAction]
			const choices: Choice<'phone' | 'offline' | 'playlists'>[] = [
				{
					id: 'phone',
					label: 'On this phone',
					icon: 'phone-portrait-outline',
					hint: songs.length > 0 ? count(songs.length, 'song') : 'Scan for MP3s',
				},
				{ id: 'offline', label: 'Saved offline', icon: 'cloud-done-outline', hint: count(downloads.length, 'download') },
				{ id: 'playlists', label: 'Playlists', icon: 'list-outline', hint: count(playlists.length, 'playlist') },
			]
			body = (
				<View style={styles.center}>
					<ChoiceRow stacked choices={choices} onSelect={(at) => setPlace({ at })} />
				</View>
			)
			break
		}
		case 'phone': {
			title = 'On this phone'
			subtitle = songs.length > 0 ? count(songs.length, 'song') : undefined
			actions =
				songs.length > 0
					? [
							{ icon: 'shield-checkmark-outline', label: 'Library check', onPress: () => setPlace({ at: 'health' }) },
							scanAction,
						]
					: [scanAction]
			// a failed rescan keeps the old songs, so say why it failed
			if (songs.length > 0 && status && status !== 'ok') subtitle = message ?? 'The last scan did not finish'
			body =
				songs.length === 0 || isScanning ? (
					renderScanState()
				) : (
					<View style={styles.center}>
						<ChoiceRow
							stacked
							choices={[
								{ id: 'songs', label: 'Songs', icon: 'musical-note-outline', hint: count(songs.length, 'song') },
								{ id: 'artists', label: 'Artists', icon: 'person-outline', hint: count(artists.length, 'artist') },
								{ id: 'albums', label: 'Albums & folders', icon: 'disc-outline', hint: count(albums.length, 'group') },
							]}
							onSelect={(at) => setPlace({ at })}
						/>
					</View>
				)
			break
		}
		case 'songs':
			title = 'Songs'
			subtitle = count(songs.length, 'song')
			body = <SongBrowser tracks={songs} sorted />
			break
		case 'artists':
		case 'albums': {
			const groups = place.at === 'artists' ? artists : albums
			const by = place.at === 'artists' ? 'artist' : 'album'
			title = place.at === 'artists' ? 'Artists' : 'Albums & folders'
			subtitle = count(groups.length, by)
			body = (
				<GroupBrowser
					groups={groups}
					icon={by === 'artist' ? 'person' : 'disc'}
					onOpen={(name) => setPlace({ at: 'group', by, name })}
				/>
			)
			break
		}
		case 'group': {
			const group = (place.by === 'artist' ? artists : albums).find((g) => g.name === place.name)
			title = place.name
			subtitle = group ? count(group.tracks.length, 'song') : undefined
			body = group ? <SongBrowser tracks={group.tracks} /> : <EmptyState icon="help-outline" title="Nothing here now" />
			break
		}
		case 'offline':
			title = 'Saved offline'
			subtitle = count(offline.length, 'download')
			body =
				offline.length === 0 ? (
					<EmptyState
						icon="cloud-download-outline"
						title="No downloads yet"
						message="Search for a song, open its options and choose Download."
						actionLabel="Search"
						onAction={() => router.push('/')}
					/>
				) : (
					<SongBrowser tracks={offline} sorted />
				)
			break
		case 'playlists':
			title = 'Playlists'
			subtitle = count(playlists.length, 'playlist')
			actions = [{ icon: 'add', label: 'New playlist', onPress: () => setCreating(true) }, mixAction]
			body =
				playlists.length === 0 ? (
					<EmptyState
						icon="list-outline"
						title="No playlists yet"
						message="Make one yourself, or let Smart mix build it."
						actionLabel="New playlist"
						onAction={() => setCreating(true)}
					/>
				) : (
						<FittedWheel
							items={playlists}
							keyOf={(p) => p.id}
							maxItemSize={108}
							showCounter
							label="Playlists"
							onActivate={(p) => setPlace({ at: 'playlist', id: p.id })}
							renderItem={(p, focused) => (
								<WheelCard
									title={p.name}
									subtitle={count(p.tracks.length, 'song')}
									artwork={p.tracks.find((t) => t.artwork)?.artwork}
									icon="list"
									focused={focused}
								/>
							)}
						/>
				)
			break
		case 'playlist': {
			const playlist = playlists.find((p) => p.id === place.id)
			title = playlist?.name ?? 'Playlist'
			subtitle = playlist ? `${count(playlist.tracks.length, 'song')} · hold a song to remove it` : undefined
			if (playlist) {
				actions = [
					{
						icon: 'trash-outline',
						label: 'Delete playlist',
						onPress: () =>
							Alert.alert('Delete playlist?', `"${playlist.name}" will be removed. Your songs stay.`, [
								{ text: 'Cancel', style: 'cancel' },
								{
									text: 'Delete',
									style: 'destructive',
									onPress: () => {
										setPlace({ at: 'playlists' })
										deletePlaylist(playlist.id)
									},
								},
							]),
					},
				]
			}
			body =
				playlist && playlist.tracks.length > 0 ? (
					<SongBrowser tracks={playlist.tracks} playlistId={playlist.id} />
				) : (
					<EmptyState icon="musical-notes-outline" title="Playlist is empty" message="Add songs from any song's options." />
				)
			break
		}
		case 'health': {
			title = 'Library check'
			subtitle = issues.length === 0 ? 'Everything looks healthy' : count(issues.length, 'possible issue')
			const of = (kind: LibraryIssueKind) => issues.filter((i) => i.kind === kind).length
			body = (
				<View style={styles.center}>
					<ChoiceRow
						stacked
						choices={(['broken', 'missing-info', 'duplicate'] as LibraryIssueKind[]).map((kind) => ({
							id: kind,
							label: ISSUE_LABELS[kind],
							icon:
								kind === 'broken' ? 'warning-outline' : kind === 'duplicate' ? 'copy-outline' : 'pricetag-outline',
							hint: count(of(kind), 'song'),
						}))}
						onSelect={(kind) => setPlace({ at: 'issues', kind })}
					/>
				</View>
			)
			break
		}
		case 'issues': {
			const list = issues.filter((i) => i.kind === place.kind)
			title = ISSUE_LABELS[place.kind]
			subtitle = count(list.length, 'song')
			body =
				list.length === 0 ? (
					<EmptyState icon="checkmark-circle-outline" title="Nothing to fix" />
				) : (
						<FittedWheel
							items={list}
							keyOf={(i, n) => `${i.track.id}-${n}`}
							maxItemSize={100}
							showCounter
							label={ISSUE_LABELS[place.kind]}
							onActivate={(i) => Alert.alert(i.track.title, `${i.detail}\n\n${i.track.filePath ?? ''}`)}
							renderItem={(i, focused) => (
								<WheelCard title={i.track.title} subtitle={i.detail} icon="document-outline" focused={focused} />
							)}
						/>
				)
			break
		}
	}

	return (
		<ScreenShell
			title={title}
			subtitle={subtitle}
			actions={actions}
			onBack={place.at === 'home' ? undefined : () => setPlace(parentOf(place))}
		>
			{/* a new key per place gives each list a fresh position */}
			<View key={JSON.stringify(place)} style={styles.fill}>
				{body}
			</View>
			<PlaylistModal visible={creating} song={null} onClose={() => setCreating(false)} />
		</ScreenShell>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	center: { flex: 1, justifyContent: 'center' },
})

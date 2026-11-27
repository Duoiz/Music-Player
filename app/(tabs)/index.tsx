import React, { useCallback, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenShell } from '../../src/components/kit/ScreenShell'
import { ChoiceRow, Choice } from '../../src/components/kit/ChoiceRow'
import { EmptyState } from '../../src/components/kit/EmptyState'
import { SearchBar } from '../../src/components/SearchBar'
import { SongBrowser } from '../../src/components/songs/SongBrowser'
import { usePlayerStore } from '../../src/stores/playerStore'
import { useDeviceMediaStore } from '../../src/stores/deviceMediaStore'
import { searchSongs } from '../../src/services/api'
import { shuffled } from '../../src/utils/queue'
import type { Song, Track } from '../../src/types'

type Shortcut = 'mix' | 'shuffle' | 'last'

const toTrack = (song: Song): Track => ({
	id: song.id,
	url: '',
	title: song.title,
	artist: song.artist,
	artwork: song.thumbnail,
	duration: song.duration,
})

/**
 * Discover: a search box, and below it either three shortcuts or the results as
 * a three-song wheel.
 */
export default function DiscoverScreen() {
	const router = useRouter()
	const play = usePlayerStore((s) => s.play)
	const resume = usePlayerStore((s) => s.resume)
	const currentTrack = usePlayerStore((s) => s.currentTrack)
	const deviceTracks = useDeviceMediaStore((s) => s.deviceTracks)

	const [query, setQuery] = useState('')
	const [results, setResults] = useState<Track[]>([])
	const [isSearching, setIsSearching] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const latest = useRef(0)

	const search = useCallback(async (text: string) => {
		const request = ++latest.current
		setQuery(text.trim())
		setError(null)
		if (!text.trim()) {
			setResults([])
			setIsSearching(false)
			return
		}
		setIsSearching(true)
		try {
			const songs = await searchSongs(text)
			// ignore replies to searches that have since been replaced
			if (request === latest.current) setResults(songs.map(toTrack))
		} catch (err) {
			if (request !== latest.current) return
			setResults([])
			setError(err instanceof Error ? err.message : "Couldn't search for music.")
		} finally {
			if (request === latest.current) setIsSearching(false)
		}
	}, [])

	const shortcuts: Choice<Shortcut>[] = [
		{ id: 'mix', label: 'Smart mix', icon: 'sparkles-outline', hint: 'A playlist for your mood' },
		{
			id: 'shuffle',
			label: 'Shuffle my phone',
			icon: 'shuffle-outline',
			hint: deviceTracks.length > 0 ? `${deviceTracks.length.toLocaleString()} songs` : 'Find your music first',
		},
		currentTrack
			? { id: 'last', label: 'Keep listening', icon: 'play-circle-outline', hint: currentTrack.title }
			: { id: 'last', label: 'My library', icon: 'albums-outline', hint: 'Phone, downloads and playlists' },
	]

	const open = (id: Shortcut) => {
		if (id === 'mix') return router.push('/mix')
		if (id === 'shuffle') {
			if (deviceTracks.length === 0) return router.push('/library')
			const order = shuffled(deviceTracks)
			return play(order[0], order)
		}
		if (!currentTrack) return router.push('/library')
		resume()
		router.push('/player')
	}

	const renderBody = () => {
		if (isSearching) return <EmptyState icon="search" busy title="Searching…" message={query} />
		if (error) {
			return (
				<EmptyState
					icon="cloud-offline-outline"
					title="Search didn't work"
					message={error}
					actionLabel="Try again"
					onAction={() => search(query)}
				/>
			)
		}
		if (results.length > 0) return <SongBrowser key={query} tracks={results} />
		if (query) return <EmptyState icon="search" title="No songs found" message="Try a different title or artist." />
		return (
			<View style={styles.shortcuts}>
				<ChoiceRow stacked choices={shortcuts} onSelect={open} />
			</View>
		)
	}

	return (
		<ScreenShell title="Discover">
			<View style={styles.fill}>
				<SearchBar onSearch={search} isLoading={isSearching} placeholder="Search YouTube Music" />
				{renderBody()}
			</View>
		</ScreenShell>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 12 },
	shortcuts: { flex: 1, justifyContent: 'center' },
})

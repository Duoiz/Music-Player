/**
 * A live miniature of the app wearing the draft skin. It uses the real cards,
 * backdrop and carousel, so what shows here is what the app will draw.
 */
import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Ionicons } from '@expo/vector-icons'
import { ThemeOverride, useSkin, useTheme } from '../ThemeProvider'
import { GlassCard } from '../GlassCard'
import { ThemeBackdrop } from '../backdrop/ThemeBackdrop'
import { LiquidBackdrop } from '../glass/LiquidGlass'
import { GlassCylinderCarousel } from '../glass/GlassCylinderCarousel'
import { useLayoutStore } from '../../stores/layoutStore'
import type { ThemeStyle, Track } from '../../types'
import { STUDIO } from './controls'

export type PreviewScreen = 'home' | 'player'

/** the preview gives up height on small phones so the controls stay usable */
const previewHeight = (screenHeight: number) => Math.round(Math.min(340, Math.max(270, screenHeight * 0.37)))

const demo = (id: string, title: string, artist: string, duration: number): Track => ({
	id,
	title,
	artist,
	duration,
	url: '',
	artwork: '',
})

const DEMO_TRACKS = [
	demo('demo-1', 'Glass Horizons', 'Sample Artist', 214),
	demo('demo-2', 'Neon Tide', 'Sample Artist', 187),
	demo('demo-3', 'Paper Lanterns', 'Sample Artist', 241),
	demo('demo-4', 'Copper Skies', 'Sample Artist', 199),
	demo('demo-5', 'Slow Aurora', 'Sample Artist', 263),
]

type Colors = [string, string, ...string[]]

function Slider({ at }: { at: number }) {
	const skin = useSkin()
	const thumbHeight = Number(skin.slider.thumb.height)
	return (
		<View style={[styles.sliderHit, { height: Math.max(thumbHeight, skin.slider.thickness) }]}>
			<View style={[skin.slider.trackStyle, { backgroundColor: skin.slider.track }]}>
				<View style={[styles.fill, { width: `${at * 100}%`, backgroundColor: skin.slider.fill }]} />
			</View>
			<View
				style={[
					skin.slider.thumb,
					styles.thumb,
					{ left: `${at * 100}%`, marginLeft: -skin.slider.thumbWidth / 2 },
				]}
			/>
		</View>
	)
}

function PlayDisc({ size }: { size: number }) {
	const skin = useSkin()
	return (
		<View style={{ borderRadius: skin.play.radius(size), boxShadow: skin.play.shadow }}>
			<LinearGradient
				colors={skin.play.gradient(false) as Colors}
				start={{ x: 0, y: 0 }}
				end={{ x: 1, y: 1 }}
				style={[styles.center, { width: size, height: size, borderRadius: skin.play.radius(size) }, skin.play.ring]}
			>
				<Ionicons name="play" size={size * 0.46} color={skin.play.icon} />
			</LinearGradient>
		</View>
	)
}

function Heading({ children, size }: { children: string; size: number }) {
	const theme = useTheme()
	const skin = useSkin()
	return (
		<Text style={[skin.heading, { fontSize: size, fontWeight: theme.typography.titleWeight }]} numberOfLines={1}>
			{children}
		</Text>
	)
}

function Home() {
	const theme = useTheme()
	const skin = useSkin()
	const layout = useLayoutStore((s) => s.layout)
	const t = theme.typography
	const songText = {
		fontFamily: t.fontFamily,
		textShadowColor: t.textShadowColor,
		textShadowOffset: t.textShadowOffset,
		textShadowRadius: t.textShadowRadius,
	}

	return (
		<View style={styles.screen}>
			<Heading size={t.titleSize + 8}>Discover</Heading>
			<View style={[styles.search, skin.field, { borderRadius: theme.metrics.borderRadiusMedium }]}>
				<Ionicons name="search" size={15} color={theme.colors.textSecondary} />
				<Text style={{ color: theme.colors.textMuted, fontSize: t.bodySize - 1, fontFamily: t.fontFamily }}>
					Search music...
				</Text>
			</View>
			<GlassCard>
				{DEMO_TRACKS.slice(0, 2).map((track, i) => (
					<View key={track.id} style={[styles.row, skin.row.base, i === 0 && skin.row.active]}>
						<LinearGradient
							colors={theme.colors.accentGradient as Colors}
							style={[styles.cover, { borderRadius: theme.metrics.borderRadiusSmall }]}
						/>
						<View style={styles.rowText}>
							<Text
								style={[songText, { color: theme.colors.textPrimary, fontSize: t.bodySize, fontWeight: t.bodyWeight }]}
								numberOfLines={1}
							>
								{track.title}
							</Text>
							<Text style={[songText, { color: theme.colors.textSecondary, fontSize: t.captionSize }]} numberOfLines={1}>
								{track.artist}
							</Text>
						</View>
						<Text style={[skin.row.meta, i === 0 && { color: skin.row.metaActive }]}>3:34</Text>
					</View>
				))}
			</GlassCard>

			<View style={[styles.tabBar, skin.tab.bar]}>
				{(['search', 'albums', 'options', 'color-palette'] as const).map((icon, i) => (
					<View key={icon} style={styles.tab}>
						{i === 0 &&
							(skin.tab.indicatorKind === 'line' ? (
								<View style={[styles.line, skin.tab.indicator]} />
							) : (
								<View style={[styles.indicator, skin.tab.indicator]} />
							))}
						<Ionicons
							name={icon}
							size={layout.tabIconSize - 4}
							color={i === 0 ? theme.colors.tabBarActive : theme.colors.tabBarInactive}
						/>
						{layout.showTabLabels && (
							<Text
								style={[skin.tab.label, { color: i === 0 ? theme.colors.tabBarActive : theme.colors.tabBarInactive }]}
								numberOfLines={1}
							>
								{['Search', 'Library', 'EQ', 'Themes'][i]}
							</Text>
						)}
					</View>
				))}
			</View>
		</View>
	)
}

function Player({ width, height }: { width: number; height: number }) {
	const theme = useTheme()
	const skin = useSkin()
	const [current, setCurrent] = useState(DEMO_TRACKS[0])
	const artwork = theme.widgets.artworkDisplay
	const playSize = Math.round(theme.look.buttons.playSize * 0.68)
	const stageHeight = height - 144
	// the carousel is drawn full size, then shrunk to fit the stage
	const shrink = Math.min(0.7, stageHeight / (250 * theme.look.carousel.cardScale + 40))

	return (
		<View style={styles.player}>
			<View style={[styles.stage, { height: stageHeight }]}>
				{artwork === 'glass-cylinder' ? (
					<View style={{ transform: [{ scale: shrink }] }}>
						<GlassCylinderCarousel queue={DEMO_TRACKS} currentTrack={current} onSelectTrack={setCurrent} width={width} />
					</View>
				) : artwork === 'vinyl' ? (
					<View style={styles.vinyl}>
						<View style={styles.disc}>
							<View style={[styles.discLabel, { backgroundColor: theme.colors.accentPrimary }]} />
						</View>
						<LinearGradient
							colors={theme.colors.accentGradient as Colors}
							style={[styles.sleeve, { borderRadius: theme.metrics.borderRadiusSmall }]}
						/>
					</View>
				) : (
					<GlassCard style={styles.large}>
						<LinearGradient
							colors={theme.colors.accentGradient as Colors}
							style={[styles.largeCover, { borderRadius: theme.metrics.borderRadiusMedium }]}
						/>
					</GlassCard>
				)}
			</View>
			<Heading size={theme.typography.titleSize}>{current.title}</Heading>
			<View style={styles.wide}>
				<Slider at={0.42} />
			</View>
			<View style={styles.controls}>
				<View style={skin.control(40)}>
					<Ionicons name="play-skip-back" size={18} color={theme.colors.controlIcon} />
				</View>
				<PlayDisc size={playSize} />
				<View style={skin.control(40)}>
					<Ionicons name="play-skip-forward" size={18} color={theme.colors.controlIcon} />
				</View>
			</View>
		</View>
	)
}

function Phone({ screen, width, height }: { screen: PreviewScreen; width: number; height: number }) {
	const theme = useTheme()
	const body = screen === 'home' ? <Home /> : <Player width={width} height={height} />

	return (
		<LinearGradient
			colors={theme.colors.backgroundGradient as Colors}
			start={theme.colors.backgroundGradientStart}
			end={theme.colors.backgroundGradientEnd}
			style={[styles.phone, { width, height }]}
		>
			{theme.liquidGlass ? (
				<LiquidBackdrop anchored variant={screen === 'home' ? 'screen' : 'player'}>
					{body}
				</LiquidBackdrop>
			) : (
				<>
					<ThemeBackdrop width={width} height={height} />
					{body}
				</>
			)}
		</LinearGradient>
	)
}

export function StudioPreview({ theme }: { theme: ThemeStyle }) {
	const window = useWindowDimensions()
	const width = window.width - 24
	const height = previewHeight(window.height)
	const [screen, setScreen] = useState<PreviewScreen>('home')
	const [open, setOpen] = useState(true)

	return (
		<View style={styles.wrap}>
			{open && (
				<ThemeOverride theme={theme}>
					<Phone screen={screen} width={width} height={height} />
				</ThemeOverride>
			)}
			<View style={styles.switcher}>
				{(['home', 'player'] as const).map((s) => (
					<TouchableOpacity
						key={s}
						onPress={() => {
							setScreen(s)
							setOpen(true)
						}}
						style={[styles.switch, open && screen === s && styles.switchOn]}
					>
						<Text style={[styles.switchText, open && screen === s && styles.switchTextOn]}>
							{s === 'home' ? 'Home screen' : 'Now Playing'}
						</Text>
					</TouchableOpacity>
				))}
				<TouchableOpacity
					onPress={() => setOpen((v) => !v)}
					style={styles.hide}
					accessibilityLabel={open ? 'Hide preview' : 'Show preview'}
				>
					<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={STUDIO.muted} />
				</TouchableOpacity>
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	wrap: { paddingHorizontal: 12, gap: 8 },
	phone: { borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: STUDIO.border },
	switcher: { flexDirection: 'row', gap: 6 },
	switch: { flex: 1, paddingVertical: 7, borderRadius: 12, alignItems: 'center', backgroundColor: STUDIO.panel },
	switchOn: { backgroundColor: STUDIO.panelAlt },
	switchText: { color: STUDIO.muted, fontSize: 12, fontWeight: '600' },
	switchTextOn: { color: STUDIO.text },
	hide: { width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: STUDIO.panel },
	screen: { flex: 1, padding: 14, gap: 10 },
	search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 36, borderWidth: 1 },
	row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6 },
	rowText: { flex: 1 },
	cover: { width: 34, height: 34 },
	tabBar: {
		position: 'absolute',
		left: 14,
		right: 14,
		bottom: 10,
		height: 48,
		borderRadius: 24,
		borderWidth: 1,
		flexDirection: 'row',
		overflow: 'hidden',
	},
	tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	indicator: { position: 'absolute', top: 4, bottom: 4, left: 6, right: 6, borderRadius: 20 },
	line: { position: 'absolute', bottom: 2, width: 22 },
	player: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8 },
	stage: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
	vinyl: { width: 200, height: 150, justifyContent: 'center' },
	disc: {
		position: 'absolute',
		right: 0,
		width: 140,
		height: 140,
		borderRadius: 70,
		backgroundColor: '#121214',
		alignItems: 'center',
		justifyContent: 'center',
	},
	discLabel: { width: 48, height: 48, borderRadius: 24 },
	sleeve: { width: 150, height: 150 },
	large: { width: 180 },
	largeCover: { height: 130, width: '100%' },
	wide: { alignSelf: 'stretch', paddingHorizontal: 28 },
	sliderHit: { justifyContent: 'center' },
	fill: { height: '100%', borderRadius: 8 },
	thumb: { position: 'absolute' },
	controls: { flexDirection: 'row', alignItems: 'center', gap: 18 },
	center: { alignItems: 'center', justifyContent: 'center' },
})

/**
 * The bento panel. It grows out of the bubble that opened it, takes the bottom
 * of the screen and shows one view at a time, with offered tiles first.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import Animated, {
	Easing,
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from 'react-native-reanimated'
import { BLANK_SKIN } from '../../../canvas/library'
import { useCanvasSkinStore } from '../../../stores/canvasSkinStore'
import { useGuideStore, type OfferedTile } from '../../../stores/guideStore'
import { STUDIO } from '../../studio/controls'
import { GuideTarget } from '../GuideTarget'
import { applyOffer } from '../actions'
import { MaterialArt } from '../art/MaterialArt'
import { partsArt } from '../art/thumbs'
import { buzz } from '../feel'
import { emit, guideAllows, tileId } from '../guide'
import { bubbleSpot, type Metrics } from '../metrics'
import { PANELS } from '../panels'
import type { PanelContext, TileSpec } from '../panels/common'
import { describe } from '../selection'
import { useStudioUi, type PanelId } from '../ui'
import { BigSlider } from './BigSlider'
import { COLUMNS, pack } from './pack'
import { Tile } from './Tile'

const GAP = 7
/** a little overshoot, and done before the walkthrough measures the tiles */
const GROW = { duration: 340, easing: Easing.out(Easing.back(1.25)) }
const SHRINK = { duration: 190, easing: Easing.in(Easing.cubic) }

/** a preview of what an offered tile will add or change */
function offerArt(offer: OfferedTile): TileSpec['art'] {
	if (offer.add?.length) return partsArt(offer.add)
	const look = offer.patch?.change
	if (!look?.mat && !look?.c1) return undefined
	return function newLook(width: number, height: number) {
		return (
			<MaterialArt
				mat={look.mat ?? 'color'}
				c1={look.c1 ?? STUDIO.accent}
				c2={look.c2 ?? '#12305a'}
				width={width}
				height={height}
			/>
		)
	}
}

function Grid({ bubble, view, tiles }: { bubble: PanelId; view: string; tiles: TileSpec[] }) {
	const [size, setSize] = useState({ width: 0, height: 0 })
	const { cells, rows } = pack(tiles.map((t) => t.span ?? [1, 1]))
	const across = (size.width - GAP * (COLUMNS - 1)) / COLUMNS
	// one row of tiles keeps a tile's height instead of stretching over the panel
	const count = Math.max(2, rows)
	const down = (size.height - GAP * (count - 1)) / count

	const press = (tile: TileSpec) => {
		if (!guideAllows(tileId(bubble, tile.value))) {
			buzz.no()
			return
		}
		buzz.tick()
		tile.press()
		emit({ type: 'tile', bubble, value: tile.value })
	}

	return (
		<View
			style={styles.grid}
			onLayout={(e) => {
				const { width, height } = e.nativeEvent.layout
				setSize((was) => (was.width === width && was.height === height ? was : { width, height }))
			}}
		>
			{size.height > 0 &&
				tiles.map((tile, i) => {
					const cell = cells[i]
					const width = cell.w * across + (cell.w - 1) * GAP
					const height = cell.h * down + (cell.h - 1) * GAP
					return (
						<GuideTarget
							key={`${view}:${tile.value}`}
							id={tileId(bubble, tile.value)}
							style={[
								styles.cell,
								{ left: cell.col * (across + GAP), top: cell.row * (down + GAP), width, height },
							]}
						>
							<Tile tile={tile} width={width} height={height} index={i} onPress={() => press(tile)} />
						</GuideTarget>
					)
				})}
		</View>
	)
}

function Contents({ bubble }: { bubble: PanelId }) {
	const router = useRouter()
	const draft = useCanvasSkinStore((s) => s.draft)
	const saved = useCanvasSkinStore((s) => s.saved)
	const activeRef = useCanvasSkinStore((s) => s.activeRef)
	const draftId = useCanvasSkinStore((s) => s.draftId)
	const dirty = useCanvasSkinStore((s) => s.dirty)
	const selection = useStudioUi((s) => s.selection)
	const trail = useStudioUi((s) => s.trail)
	const page = useStudioUi((s) => s.page)
	const prop = useStudioUi((s) => s.prop)
	const allPieces = useStudioUi((s) => s.allPieces)
	const clip = useStudioUi((s) => s.clip)
	const offer = useGuideStore((s) => s.offer)

	const skin = draft ?? BLANK_SKIN
	const picked = useMemo(() => describe(skin, selection), [skin, selection])
	const view = trail[trail.length - 1] ?? ''

	const ctx: PanelContext = {
		skin,
		picked,
		view,
		page,
		prop,
		allPieces,
		clip,
		saved,
		activeRef,
		draftId,
		dirty,
		navigate: (path) => router.push(path),
	}
	const shown = PANELS[bubble](ctx)

	const offered: TileSpec[] =
		offer?.bubble === bubble
			? offer.tiles.map((tile) => ({
					value: tile.value,
					label: tile.label,
					tone: 'offer' as const,
					icon: 'sparkles' as const,
					art: offerArt(tile),
					span: offer.tiles.length === 1 ? [4, 2] : offer.tiles.length === 2 ? [2, 2] : [2, 1],
					// the panel steps aside so the result is seen on the whole skin
					press: () => {
						applyOffer(tile)
						useStudioUi.getState().openPanel(null)
					},
				}))
			: []
	// an offered tile stands in for the ordinary one of the same name
	const tiles = [...offered, ...shown.tiles.filter((t) => !offered.some((o) => o.value === t.value))]

	const back = () => {
		if (!guideAllows(tileId(bubble, 'back'))) return
		buzz.tick()
		useStudioUi.getState().back()
		emit({ type: 'tile', bubble, value: 'back' })
	}
	const close = () => {
		if (!guideAllows(`bubble:${bubble}`)) return
		buzz.tick()
		useStudioUi.getState().openPanel(null)
	}

	return (
		<>
			<View style={styles.header}>
				{trail.length > 0 && (
					<GuideTarget id={tileId(bubble, 'back')}>
						<Pressable onPress={back} style={styles.round} accessibilityRole="button" accessibilityLabel="Back">
							<Ionicons name="chevron-back" size={18} color={STUDIO.text} />
						</Pressable>
					</GuideTarget>
				)}
				<View style={styles.titles}>
					<Text style={styles.title} numberOfLines={1} accessibilityRole="header">
						{shown.title}
					</Text>
					<Text style={styles.subtitle} numberOfLines={1}>
						{shown.subtitle}
					</Text>
				</View>
				<Pressable onPress={close} style={styles.round} accessibilityRole="button" accessibilityLabel="Close panel">
					<Ionicons name="chevron-down" size={18} color={STUDIO.text} />
				</Pressable>
			</View>
			<Grid
				key={`${bubble}:${view}:${page}`}
				bubble={bubble}
				view={`${bubble}:${view}:${page}`}
				tiles={tiles}
			/>
			{shown.dial && (
				<GuideTarget id={tileId(bubble, 'slider')}>
					<BigSlider
						key={shown.dial.prop}
						dial={shown.dial}
						allowed={() => guideAllows(tileId(bubble, shown.dial?.prop ?? '')) || guideAllows(tileId(bubble, 'slider'))}
					/>
				</GuideTarget>
			)}
		</>
	)
}

export function Panel({ m }: { m: Metrics }) {
	const panel = useStudioUi((s) => s.panel)
	const [mounted, setMounted] = useState<PanelId | null>(null)
	const grown = useSharedValue(0)

	useEffect(() => {
		if (panel) {
			setMounted(panel)
			// switching bubbles grows again, from part way, out of the new one
			grown.value = grown.value > 0.5 ? 0.45 : 0
			grown.value = withTiming(1, GROW)
		} else
			grown.value = withTiming(0, SHRINK, (finished) => {
				if (finished) runOnJS(setMounted)(null)
			})
	}, [panel, grown])

	const shown = panel ?? mounted
	const spot = shown ? bubbleSpot(m, shown, true) : { left: 0, top: 0 }
	const fromX = spot.left + m.bubble / 2 - (m.panel.left + m.panel.width / 2)
	const fromY = spot.top + m.bubble / 2 - (m.panel.top + m.panel.height / 2)

	const style = useAnimatedStyle(() => ({
		opacity: Math.max(0, Math.min(1, grown.value * 1.8)),
		transform: [
			{ translateX: fromX * (1 - grown.value) },
			{ translateY: fromY * (1 - grown.value) },
			{ scale: 0.12 + 0.88 * grown.value },
		],
	}))

	if (!shown) return null
	return (
		<Animated.View style={[styles.panel, m.panel, style]} pointerEvents={panel ? 'auto' : 'none'}>
			<Contents bubble={shown} />
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	panel: {
		position: 'absolute',
		padding: 10,
		gap: 8,
		borderRadius: 30,
		borderWidth: 1,
		borderColor: STUDIO.border,
		backgroundColor: 'rgba(19, 26, 44, 0.97)',
		boxShadow: '0px 10px 30px rgba(0, 0, 0, 0.5)',
	},
	header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 },
	titles: { flex: 1, paddingHorizontal: 6 },
	title: { color: STUDIO.text, fontSize: 16, fontWeight: '800' },
	subtitle: { color: STUDIO.muted, fontSize: 11 },
	round: {
		width: 34,
		height: 34,
		borderRadius: 17,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: STUDIO.panelAlt,
	},
	grid: { flex: 1 },
	cell: { position: 'absolute' },
})

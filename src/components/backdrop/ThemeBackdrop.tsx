import React, { useEffect, useRef, useState } from 'react'
import { Dimensions, PixelRatio, StyleSheet, View, useWindowDimensions } from 'react-native'
import { BlurStyle, Canvas, ClipOp, Image as SkiaImage, PaintStyle, Path, Skia, StrokeCap, TileMode } from '@shopify/react-native-skia'
import type { SkImage } from '@shopify/react-native-skia'
import Animated, {
	cancelAnimation,
	Easing,
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withRepeat,
	withTiming,
} from 'react-native-reanimated'
import { useIsFocused } from 'expo-router'
import { Image as Picture } from 'expo-image'
import { useSurfaces, useTheme } from '../ThemeProvider'
import { LiquidBackdrop } from '../glass/LiquidGlass'
import { gearPath, paintScene, type SceneSpec, type SkiaKit } from './scenes'
import { withAlpha } from '../../utils/color'
import type { BackdropScene } from '../../types'

const kit: SkiaKit = {
	Skia,
	blurNormal: BlurStyle.Normal,
	stroke: PaintStyle.Stroke,
	roundCap: StrokeCap.Round,
	clamp: TileMode.Clamp,
	clipIntersect: ClipOp.Intersect,
}

/** Scenes with fine lines need more pixels than soft ones. */
const SHARP: BackdropScene[] = ['bubbles', 'brushed', 'gears', 'synthwave']
// each image is as large as the screen, so keep only a few
const MAX_CACHED = 4
const cache = new Map<string, SkImage>()

function renderScene(key: string, spec: SceneSpec): SkImage | null {
	const scale = Math.min(PixelRatio.get(), SHARP.includes(spec.scene) ? 2 : 1.25)
	try {
		const surface = Skia.Surface.MakeOffscreen(
			Math.max(1, Math.round(spec.width * scale)),
			Math.max(1, Math.round(spec.height * scale))
		)
		if (!surface) return null
		const canvas = surface.getCanvas()
		canvas.scale(scale, scale)
		paintScene(kit, canvas, spec)
		surface.flush()
		const image = surface.makeImageSnapshot().makeNonTextureImage()
		cache.set(key, image)
		// evicted images may still be on screen, so leave disposal to the garbage collector
		const keys = Array.from(cache.keys())
		keys.slice(0, Math.max(0, keys.length - MAX_CACHED)).forEach((k) => cache.delete(k))
		return image
	} catch (error) {
		console.warn('Backdrop scene could not be drawn:', error)
		return null
	}
}

/** The painted scene, drawn just after the screen appears so it never delays it. */
function useSceneImage(spec: SceneSpec): SkImage | null {
	const key = [spec.scene, spec.width, spec.height, spec.colors.join(','), spec.base, spec.intensity].join('|')
	const [, setDrawn] = useState(0)
	const last = useRef<SkImage | null>(null)
	const specRef = useRef(spec)
	specRef.current = spec
	const wanted = spec.scene !== 'none' && spec.scene !== 'liquid' && spec.intensity > 0

	useEffect(() => {
		if (!wanted || cache.has(key)) return
		const timer = setTimeout(() => {
			// several screens share a scene: the first one paints it
			if (!cache.has(key)) renderScene(key, specRef.current)
			setDrawn((v) => v + 1)
		}, 90)
		return () => clearTimeout(timer)
	}, [key, wanted])

	if (!wanted) {
		last.current = null
		return null
	}
	const found = cache.get(key)
	if (found) {
		// mark as in use, so it is the last to be dropped
		cache.delete(key)
		cache.set(key, found)
	}
	// keep showing the previous picture while a changed one is being painted
	last.current = found ?? last.current
	return last.current
}

interface MoteProps {
	index: number
	color: string
	scene: BackdropScene
	width: number
	height: number
}

/** A slowly drifting speck: a bubble, a twinkling star or an ember. */
function Mote({ index, color, scene, width, height }: MoteProps) {
	const drift = useSharedValue(0)

	useEffect(() => {
		drift.value = withDelay(
			index * 350,
			withRepeat(withTiming(1, { duration: 4200 + index * 900, easing: Easing.inOut(Easing.sin) }), -1, true)
		)
		return () => cancelAnimation(drift)
	}, [index, drift])

	const twinkle = scene === 'aurora' || scene === 'synthwave'
	const animatedStyle = useAnimatedStyle(() => ({
		transform: [
			{ translateY: twinkle ? 0 : 18 - drift.value * 36 },
			{ translateX: twinkle ? 0 : drift.value * 14 - 7 },
		],
		opacity: twinkle ? 0.1 + drift.value * 0.8 : 0.25 + drift.value * 0.45,
	}))

	const bubble = scene === 'bubbles'
	const size = twinkle ? 2 + (index % 3) : bubble ? 8 + (index % 3) * 5 : 4 + (index % 2) * 2
	// spread over the screen without lining up
	const left = ((index * 0.37 + 0.08) % 0.92) * width
	const top = ((index * 0.23 + 0.06) % (twinkle ? 0.5 : 0.9)) * height

	return (
		<Animated.View
			style={[
				styles.mote,
				{
					width: size,
					height: size,
					borderRadius: size / 2,
					left,
					top,
					backgroundColor: bubble ? withAlpha(color, 0.25) : color,
					borderWidth: bubble ? 1 : 0,
					borderColor: 'rgba(255, 255, 255, 0.85)',
				},
				animatedStyle,
			]}
		/>
	)
}

/** A brass wheel that turns slowly, tucked into the corner. */
function TurningGear({ color, width, height }: { color: string; width: number; height: number }) {
	const turn = useSharedValue(0)
	const radius = width * 0.22
	const size = Math.ceil(radius * 2 + 4)
	const path = React.useMemo(() => {
		const p = gearPath(kit, radius, 18)
		p.addCircle(0, 0, radius * 0.6)
		p.addCircle(0, 0, radius * 0.16)
		p.offset(size / 2, size / 2)
		return p
	}, [radius, size])

	useEffect(() => {
		turn.value = withRepeat(withTiming(360, { duration: 60000, easing: Easing.linear }), -1, false)
		return () => cancelAnimation(turn)
	}, [turn])

	const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }))

	return (
		<Animated.View
			style={[styles.mote, { left: width - size * 0.55, top: height * 0.36, width: size, height: size }, style]}
		>
			<Canvas style={StyleSheet.absoluteFill}>
				<Path path={path} color={withAlpha(color, 0.5)} style="stroke" strokeWidth={1.5} />
			</Canvas>
		</Animated.View>
	)
}

interface ThemeBackdropProps {
	/** size of the area to cover; the whole screen when omitted */
	width?: number
	height?: number
	/** scales the scenery's strength, e.g. over album colours on Now Playing */
	strength?: number
}

/**
 * Theme scenery behind a screen. Place it first inside the screen's background.
 * On liquid glass themes it is the wallpaper the glass refracts.
 */
export function ThemeBackdrop({ width, height, strength = 1 }: ThemeBackdropProps) {
	const theme = useTheme()
	const surfaces = useSurfaces()
	// Tab screens stay mounted after first visit; without this, every visited
	// tab keeps running its own set of looping animations in the background.
	const isFocused = useIsFocused()
	const window = useWindowDimensions()
	const w = width ?? window.width
	// the window can exclude system bars on Android, so size to the whole screen
	const h = height ?? Math.max(Dimensions.get('screen').height, window.height)
	const { scene, intensity, motion } = theme.look.backdrop
	const colors = theme.colors.sceneColors ?? theme.colors.accentGradient

	const image = useSceneImage({
		scene: theme.liquidGlass ? 'none' : scene,
		width: Math.round(w),
		height: Math.round(h),
		colors,
		base: theme.colors.backgroundGradient[0],
		intensity: Math.round(intensity * strength * 100) / 100,
	})

	if (theme.liquidGlass) return <LiquidBackdrop />

	// a worn skin brings its own wallpaper
	if (surfaces)
		return (
			<View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
				<Picture source={{ uri: surfaces.background }} style={StyleSheet.absoluteFill} contentFit="cover" />
			</View>
		)

	const moving = motion && isFocused && intensity > 0 && scene !== 'none' && scene !== 'brushed' && scene !== 'soft'

	return (
		<View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
			{image && (
				<Canvas style={StyleSheet.absoluteFill}>
					<SkiaImage image={image} x={0} y={0} width={w} height={h} fit="fill" />
				</Canvas>
			)}
			{moving && scene === 'gears' && <TurningGear color={colors[0]} width={w} height={h} />}
			{moving &&
				scene !== 'gears' &&
				Array.from({ length: 7 }, (_, i) => (
					<Mote key={i} index={i} scene={scene} color={colors[i % colors.length]} width={w} height={h} />
				))}
		</View>
	)
}

const styles = StyleSheet.create({
	clip: {
		overflow: 'hidden',
	},
	mote: {
		position: 'absolute',
	},
})

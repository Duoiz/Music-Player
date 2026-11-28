import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { PixelRatio, StyleProp, StyleSheet, useWindowDimensions, Dimensions, View, ViewStyle } from 'react-native'
import { Canvas, Fill, Image as SkiaImage, ImageShader, Shader } from '@shopify/react-native-skia'
import Animated, { measure, useAnimatedRef, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated'
import { useIsFocused } from 'expo-router'
import { useTheme } from '../ThemeProvider'
import {
	getLiquidGlassEffect,
	makeWallpaper,
	resolveGlassConfig,
	Wallpaper,
	WallpaperVariant,
	WallpaperScheme,
} from './liquidGlassCore'
import { luminance } from '../../utils/color'

/** Wallpaper provided by the enclosing screen, when it is not the default one. */
const WallpaperContext = createContext<Wallpaper | null>(null)

const wallpaperCache = new Map<string, Wallpaper>()
// each wallpaper holds screen-sized images, so keep only a few
const MAX_WALLPAPERS = 4
/** Pause before repainting, so skipping through songs paints only the last one. */
const REPAINT_DELAY_MS = 140
/** Frames to wait before measuring again after a view could not be measured. */
const MEASURE_RETRY_FRAMES = 60

/** Reading a wallpaper marks it as in use, so it is the last to be dropped. */
function cachedWallpaper(key: string): Wallpaper | undefined {
	const found = wallpaperCache.get(key)
	if (found) {
		wallpaperCache.delete(key)
		wallpaperCache.set(key, found)
	}
	return found
}

function useWallpaper(variant: WallpaperVariant, palette?: string[]): Wallpaper | null {
	const theme = useTheme()
	const { width } = useWindowDimensions()
	// the window can exclude system bars on Android, so size to the whole screen
	const height = Math.max(Dimensions.get('screen').height, Dimensions.get('window').height)
	const enabled = !!theme.liquidGlass
	const { blur } = resolveGlassConfig(theme.liquidGlass)
	const colors = theme.colors.backgroundGradient
	const scheme: WallpaperScheme = {
		base: variant === 'player' ? colors[colors.length - 1] : colors[0],
		colors: theme.colors.sceneColors ?? [],
		intensity: theme.look.backdrop.intensity,
		darkText: luminance(theme.colors.textPrimary) < 0.4,
	}
	const paletteKey = palette?.join(',') ?? ''
	const key =
		enabled && getLiquidGlassEffect()
			? [width, height, blur, variant, paletteKey, scheme.base, scheme.colors.join(','), scheme.intensity, scheme.darkText].join('|')
			: ''

	const paint = () => {
		const scale = Math.min(PixelRatio.get(), 1.5)
		const made = makeWallpaper(width, height, scale, blur, variant, paletteKey ? paletteKey.split(',') : [], scheme)
		if (!made) return null
		wallpaperCache.set(key, made)
		// drop the longest unused. Evicted images may still be on screen, so leave
		// their disposal to the garbage collector
		const keys = Array.from(wallpaperCache.keys())
		keys.slice(0, Math.max(0, keys.length - MAX_WALLPAPERS)).forEach((k) => wallpaperCache.delete(k))
		return made
	}
	const paintRef = useRef(paint)
	paintRef.current = paint

	const [, setPainted] = useState(0)
	const last = useRef<Wallpaper | null>(null)

	// A change (new song colours, edited theme) repaints after a short pause while
	// the previous picture stays up, so the change never stalls an animation.
	useEffect(() => {
		if (!key || wallpaperCache.has(key)) return
		const timer = setTimeout(() => {
			// every surface asks, the first one paints
			if (!wallpaperCache.has(key)) paintRef.current()
			setPainted((v) => v + 1)
		}, REPAINT_DELAY_MS)
		return () => clearTimeout(timer)
	}, [key])

	if (!key) {
		last.current = null
		return null
	}
	// the very first picture is painted straight away so glass never shows an empty frame
	last.current = cachedWallpaper(key) ?? last.current ?? paint()
	return last.current
}

/** True when the active theme wants refracting glass and the device can draw it. */
export function useLiquidGlassEnabled(): boolean {
	const theme = useTheme()
	return !!theme.liquidGlass && getLiquidGlassEffect() !== null
}

interface LiquidBackdropProps {
	variant?: WallpaperVariant
	palette?: string[]
	/**
	 * For a backdrop smaller than the screen (the Studio preview): line the
	 * wallpaper up with the screen, which is where the glass samples it.
	 */
	anchored?: boolean
	children?: React.ReactNode
}

/**
 * Full-screen wallpaper. Glass surfaces passed as children refract this exact
 * image. Renders only its children on themes without liquid glass.
 */
export function LiquidBackdrop({ variant = 'screen', palette, anchored = false, children }: LiquidBackdropProps) {
	const wallpaper = useWallpaper(variant, palette)
	const anchor = useRef<View>(null)
	const [offset, setOffset] = useState({ x: 0, y: 0 })
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

	const locate = () => anchor.current?.measureInWindow((x, y) => setOffset({ x, y }))
	useEffect(() => () => {
		if (timer.current) clearTimeout(timer.current)
	}, [])

	return (
		<WallpaperContext.Provider value={wallpaper}>
			{anchored && (
				<View
					ref={anchor}
					collapsable={false}
					pointerEvents="none"
					style={StyleSheet.absoluteFill}
					onLayout={() => {
						locate()
						// again once any opening animation has finished
						if (timer.current) clearTimeout(timer.current)
						timer.current = setTimeout(locate, 450)
					}}
				/>
			)}
			{wallpaper && (
				<Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
					<SkiaImage
						image={wallpaper.sharp}
						x={-offset.x}
						y={-offset.y}
						width={wallpaper.width}
						height={wallpaper.height}
						fit="fill"
					/>
				</Canvas>
			)}
			{children}
		</WallpaperContext.Provider>
	)
}

interface LiquidGlassSurfaceProps {
	children?: React.ReactNode
	style?: StyleProp<ViewStyle>
	radius: number
	/** override the theme's white tint */
	tint?: number
	/** alpha of the flat middle; below 1 lets scrolling content show through */
	opacity?: number
}

/**
 * A pane of refracting glass behind its children. It follows its own on-screen
 * position every frame, so the bending stays aligned while it scrolls or slides.
 */
export function LiquidGlassSurface({ children, style, radius, tint, opacity = 1 }: LiquidGlassSurfaceProps) {
	const theme = useTheme()
	const provided = useContext(WallpaperContext)
	// bars outside any screen backdrop refract the default screen wallpaper
	const fallback = useWallpaper('screen')
	const wallpaper = provided ?? fallback
	const effect = getLiquidGlassEffect()
	const config = resolveGlassConfig(theme.liquidGlass)
	const surfaceTint = tint ?? config.tint

	const ref = useAnimatedRef<Animated.View>()
	const frame = useSharedValue({ x: 0, y: 0, width: 0, height: 0 })
	const laidOut = useSharedValue(false)
	const retryIn = useSharedValue(0)
	const isFocused = useIsFocused()

	const tracker = useFrameCallback(() => {
		if (!laidOut.value) return
		if (retryIn.value > 0) {
			retryIn.value -= 1
			return
		}
		const m = measure(ref)
		if (m === null) {
			// e.g. scrolled out of a clipping list; Reanimated warns on every failed call
			retryIn.value = MEASURE_RETRY_FRAMES
			return
		}
		const last = frame.value
		if (m.pageX !== last.x || m.pageY !== last.y || m.width !== last.width || m.height !== last.height) {
			frame.value = { x: m.pageX, y: m.pageY, width: m.width, height: m.height }
		}
	}, false)

	// hidden screens stay mounted, so only follow position while this one is showing
	useEffect(() => {
		tracker.setActive(isFocused)
	}, [isFocused, tracker])

	const pixelRatio = PixelRatio.get()
	const { ior, depth, bevel, dispersion } = config
	const uniforms = useDerivedValue(
		() => ({
			origin: [frame.value.x, frame.value.y],
			size: [frame.value.width, frame.value.height],
			radius,
			ior,
			depth,
			bevel,
			tint: surfaceTint,
			dispersion,
			opacity,
			pixelRatio,
		}),
		[radius, ior, depth, bevel, surfaceTint, dispersion, opacity, pixelRatio]
	)

	return (
		<Animated.View
			ref={ref}
			collapsable={false}
			onLayout={() => {
				laidOut.value = true
				retryIn.value = 0
			}}
			style={[styles.surface, { borderRadius: radius }, style]}
		>
			{effect && wallpaper && (
				<Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
					<Fill>
						<Shader source={effect} uniforms={uniforms}>
							<ImageShader
								image={wallpaper.sharp}
								x={0}
								y={0}
								width={wallpaper.width}
								height={wallpaper.height}
								fit="fill"
								tx="clamp"
								ty="clamp"
							/>
							<ImageShader
								image={wallpaper.soft}
								x={0}
								y={0}
								width={wallpaper.width}
								height={wallpaper.height}
								fit="fill"
								tx="clamp"
								ty="clamp"
							/>
						</Shader>
					</Fill>
				</Canvas>
			)}
			{children}
		</Animated.View>
	)
}

/** Convenience wrapper: glass on liquid themes, nothing at all elsewhere. */
export function MaybeLiquidGlass({ children, ...props }: LiquidGlassSurfaceProps) {
	const enabled = useLiquidGlassEnabled()
	if (!enabled) return <>{children}</>
	return <LiquidGlassSurface {...props}>{children}</LiquidGlassSurface>
}

const styles = StyleSheet.create({
	surface: {
		boxShadow: '0px 10px 26px rgba(38, 24, 92, 0.2)',
	},
})

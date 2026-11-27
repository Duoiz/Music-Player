import React, { createContext, useContext, useEffect, useMemo } from 'react'
import { PixelRatio, StyleProp, StyleSheet, useWindowDimensions, Dimensions, ViewStyle } from 'react-native'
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
} from './liquidGlassCore'

/** Wallpaper provided by the enclosing screen, when it is not the default one. */
const WallpaperContext = createContext<Wallpaper | null>(null)

const wallpaperCache = new Map<string, Wallpaper>()
// each wallpaper is two screen-sized images, so keep only a few
const MAX_ALBUM_WALLPAPERS = 2
/** Frames to wait before measuring again after a view could not be measured. */
const MEASURE_RETRY_FRAMES = 60

function useWallpaper(variant: WallpaperVariant, palette?: string[]): Wallpaper | null {
	const theme = useTheme()
	const { width } = useWindowDimensions()
	// the window can exclude system bars on Android, so size to the whole screen
	const height = Math.max(Dimensions.get('screen').height, Dimensions.get('window').height)
	const enabled = !!theme.liquidGlass
	const { blur } = resolveGlassConfig(theme.liquidGlass)
	const paletteKey = palette?.join(',') ?? ''

	return useMemo(() => {
		if (!enabled || !getLiquidGlassEffect()) return null
		const key = [width, height, blur, variant, paletteKey].join('|')
		const cached = wallpaperCache.get(key)
		if (cached) return cached
		const scale = Math.min(PixelRatio.get(), 2)
		const made = makeWallpaper(width, height, scale, blur, variant, paletteKey ? paletteKey.split(',') : [])
		if (!made) return null
		if (paletteKey) {
			// drop the oldest album wallpapers; the default ones stay cached. Evicted images
			// may still be on screen, so leave their disposal to the garbage collector.
			const albumKeys = Array.from(wallpaperCache.keys()).filter((k) => !k.endsWith('|'))
			albumKeys.slice(0, Math.max(0, albumKeys.length - MAX_ALBUM_WALLPAPERS + 1)).forEach((k) => wallpaperCache.delete(k))
		}
		wallpaperCache.set(key, made)
		return made
	}, [enabled, width, height, blur, variant, paletteKey])
}

/** True when the active theme wants refracting glass and the device can draw it. */
export function useLiquidGlassEnabled(): boolean {
	const theme = useTheme()
	return !!theme.liquidGlass && getLiquidGlassEffect() !== null
}

interface LiquidBackdropProps {
	variant?: WallpaperVariant
	palette?: string[]
	children?: React.ReactNode
}

/**
 * Full-screen wallpaper. Glass surfaces passed as children refract this exact
 * image. Renders only its children on themes without liquid glass.
 */
export function LiquidBackdrop({ variant = 'screen', palette, children }: LiquidBackdropProps) {
	const wallpaper = useWallpaper(variant, palette)

	return (
		<WallpaperContext.Provider value={wallpaper}>
			{wallpaper && (
				<Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
					<SkiaImage
						image={wallpaper.sharp}
						x={0}
						y={0}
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

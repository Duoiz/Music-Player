/**
 * Building blocks of the Skin Studio. The Studio keeps its own fixed dark
 * colours, so it stays usable however a skin turns out.
 */
import React, { createContext, useContext, useState } from 'react'
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Ionicons } from '@expo/vector-icons'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import * as Haptics from 'expo-haptics'
import { LIMITS, MAX_GRADIENT_STOPS, type LimitKey } from '../../utils/themeSchema'

export const STUDIO = {
	bg: '#0A0F1D',
	panel: '#131A2C',
	panelAlt: '#1D2639',
	border: 'rgba(255, 255, 255, 0.12)',
	text: '#FFFFFF',
	muted: '#9AA6BF',
	accent: '#38E1FF',
	onAccent: '#06121C',
	danger: '#FF8A8A',
	good: '#5EE6A8',
}

export interface PickRequest {
	title: string
	value: string
	/** whether the colour may be see-through */
	alpha: boolean
	onChange: (color: string) => void
}

export const PickerContext = createContext<(request: PickRequest) => void>(() => {})
export const usePickColor = () => useContext(PickerContext)

export function Section({
	title,
	hint,
	onReset,
	children,
}: {
	title: string
	hint?: string
	onReset?: () => void
	children: React.ReactNode
}) {
	return (
		<View style={styles.section}>
			<View style={styles.sectionHeader}>
				<Text style={styles.sectionTitle}>{title}</Text>
				{onReset && (
					<TouchableOpacity onPress={onReset} style={styles.reset} accessibilityLabel={`Reset ${title}`}>
						<Ionicons name="refresh" size={13} color={STUDIO.muted} />
						<Text style={styles.resetText}>Reset</Text>
					</TouchableOpacity>
				)}
			</View>
			{hint ? <Text style={styles.hint}>{hint}</Text> : null}
			{children}
		</View>
	)
}

export function Label({ children }: { children: React.ReactNode }) {
	return <Text style={styles.label}>{children}</Text>
}

interface ChipsProps<T> {
	options: readonly { id: T; label: string }[]
	value: T
	onChange: (id: T) => void
}

export function Chips<T extends string | number | undefined>({ options, value, onChange }: ChipsProps<T>) {
	return (
		<View style={styles.chips}>
			{options.map((o) => {
				const active = o.id === value
				return (
					<TouchableOpacity
						key={String(o.id)}
						onPress={() => {
							Haptics.selectionAsync().catch(() => {})
							onChange(o.id)
						}}
						style={[styles.chip, active && styles.chipActive]}
						accessibilityState={{ selected: active }}
					>
						<Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
					</TouchableOpacity>
				)
			})}
		</View>
	)
}

/** Turns ids like "on-drag" into "On drag". */
export const choices = <T extends string>(ids: readonly T[], names: Partial<Record<T, string>> = {}) =>
	ids.map((id) => ({
		id,
		label: names[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '),
	}))

export function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
	return (
		<View style={styles.row}>
			<Text style={styles.rowLabel}>{label}</Text>
			<Switch value={value} onValueChange={onChange} trackColor={{ true: STUDIO.accent, false: STUDIO.panelAlt }} />
		</View>
	)
}

/** A draggable bar for a value between 0 and 1. */
export function TrackBar({
	value,
	onChange,
	colors,
	label,
}: {
	value: number
	onChange: (v: number) => void
	/** paint the whole track with these instead of showing a fill */
	colors?: string[]
	label: string
}) {
	const [width, setWidth] = useState(0)
	const at = Math.min(1, Math.max(0, value))
	const set = (x: number) => {
		if (width > 0) onChange(Math.min(1, Math.max(0, x / width)))
	}

	// sideways drags move the bar; up and down still scrolls the page
	const pan = Gesture.Pan()
		.runOnJS(true)
		.activeOffsetX([-5, 5])
		.failOffsetY([-12, 12])
		.onStart((e) => set(e.x))
		.onUpdate((e) => set(e.x))
	const tap = Gesture.Tap()
		.runOnJS(true)
		.onEnd((e, success) => {
			if (success) set(e.x)
		})

	return (
		<GestureDetector gesture={Gesture.Race(pan, tap)}>
			<View
				style={styles.trackHit}
				onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
				collapsable={false}
				accessible
				accessibilityRole="adjustable"
				accessibilityLabel={label}
				accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
				onAccessibilityAction={(e) =>
					onChange(Math.min(1, Math.max(0, at + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))))
				}
			>
				<View style={styles.track}>
					{colors ? (
						<LinearGradient
							colors={colors as [string, string, ...string[]]}
							start={{ x: 0, y: 0 }}
							end={{ x: 1, y: 0 }}
							style={StyleSheet.absoluteFill}
						/>
					) : (
						<View style={[styles.trackFill, { width: `${at * 100}%` }]} />
					)}
				</View>
				<View pointerEvents="none" style={[styles.knob, { left: at * Math.max(0, width - 20) }]} />
			</View>
		</GestureDetector>
	)
}

interface ValueSliderProps {
	label: string
	value: number
	/** which of the theme's allowed ranges applies, or an explicit one */
	limit: LimitKey | readonly [number, number]
	step: number
	format?: (v: number) => string
	onChange: (v: number) => void
}

export function ValueSlider({ label, value, limit, step, format, onChange }: ValueSliderProps) {
	const [min, max] = typeof limit === 'string' ? LIMITS[limit] : limit
	const snap = (v: number) => {
		const stepped = Math.round(v / step) * step
		return Math.min(max, Math.max(min, Number(stepped.toFixed(4))))
	}
	const set = (v: number) => {
		const next = snap(v)
		if (next !== value) onChange(next)
	}
	const nudge = (direction: 1 | -1) => set(value + step * direction)

	return (
		<View style={styles.slider}>
			<View style={styles.sliderHeader}>
				<Text style={styles.rowLabel}>{label}</Text>
				<Text style={styles.value}>{format ? format(value) : String(Number(value.toFixed(3)))}</Text>
			</View>
			<View style={styles.sliderRow}>
				<TouchableOpacity style={styles.nudge} onPress={() => nudge(-1)} accessibilityLabel={`Less ${label}`}>
					<Ionicons name="remove" size={16} color={STUDIO.text} />
				</TouchableOpacity>
				<View style={styles.sliderBar}>
					<TrackBar label={label} value={(value - min) / (max - min)} onChange={(v) => set(min + v * (max - min))} />
				</View>
				<TouchableOpacity style={styles.nudge} onPress={() => nudge(1)} accessibilityLabel={`More ${label}`}>
					<Ionicons name="add" size={16} color={STUDIO.text} />
				</TouchableOpacity>
			</View>
		</View>
	)
}

export function Swatch({ color, size = 30 }: { color: string; size?: number }) {
	return (
		// the split backing shows how see-through the colour is
		<View style={[styles.swatch, { width: size, height: size, borderRadius: size / 3 }]}>
			<View style={styles.swatchLight} />
			<View style={styles.swatchDark} />
			<View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
		</View>
	)
}

export function ColorRow({
	label,
	value,
	alpha = true,
	onChange,
}: {
	label: string
	value: string
	alpha?: boolean
	onChange: (color: string) => void
}) {
	const pick = usePickColor()
	return (
		<TouchableOpacity style={styles.row} onPress={() => pick({ title: label, value, alpha, onChange })}>
			<Text style={styles.rowLabel}>{label}</Text>
			<View style={styles.rowRight}>
				<Text style={styles.value}>{value.startsWith('#') ? value.toUpperCase() : 'Custom'}</Text>
				<Swatch color={value} />
			</View>
		</TouchableOpacity>
	)
}

export function GradientRow({
	label,
	colors,
	onChange,
}: {
	label: string
	colors: string[]
	onChange: (colors: string[]) => void
}) {
	const pick = usePickColor()
	const replace = (index: number, color: string) => onChange(colors.map((c, i) => (i === index ? color : c)))

	return (
		<View style={styles.gradient}>
			<Text style={styles.rowLabel}>{label}</Text>
			<View style={styles.stops}>
				{colors.map((color, i) => (
					<TouchableOpacity
						key={i}
						onPress={() =>
							pick({ title: `${label} ${i + 1}`, value: color, alpha: true, onChange: (c) => replace(i, c) })
						}
						accessibilityLabel={`${label} colour ${i + 1}`}
					>
						<Swatch color={color} size={38} />
					</TouchableOpacity>
				))}
				{colors.length < MAX_GRADIENT_STOPS && (
					<TouchableOpacity
						style={styles.stopButton}
						onPress={() => onChange([...colors, colors[colors.length - 1]])}
						accessibilityLabel={`Add a colour to ${label}`}
					>
						<Ionicons name="add" size={18} color={STUDIO.text} />
					</TouchableOpacity>
				)}
				{colors.length > 2 && (
					<TouchableOpacity
						style={styles.stopButton}
						onPress={() => onChange(colors.slice(0, -1))}
						accessibilityLabel={`Remove the last colour from ${label}`}
					>
						<Ionicons name="remove" size={18} color={STUDIO.text} />
					</TouchableOpacity>
				)}
			</View>
		</View>
	)
}

export function Button({
	label,
	icon,
	onPress,
	primary = false,
	disabled = false,
}: {
	label: string
	icon?: keyof typeof Ionicons.glyphMap
	onPress: () => void
	primary?: boolean
	disabled?: boolean
}) {
	return (
		<TouchableOpacity
			style={[styles.button, primary && styles.buttonPrimary, disabled && styles.disabled]}
			onPress={onPress}
			disabled={disabled}
		>
			{icon && <Ionicons name={icon} size={16} color={primary ? STUDIO.onAccent : STUDIO.accent} />}
			<Text style={[styles.buttonText, primary && styles.buttonTextPrimary]}>{label}</Text>
		</TouchableOpacity>
	)
}

const styles = StyleSheet.create({
	section: {
		backgroundColor: STUDIO.panel,
		borderRadius: 18,
		padding: 14,
		borderWidth: 1,
		borderColor: STUDIO.border,
		marginBottom: 12,
		gap: 6,
	},
	sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
	sectionTitle: { color: STUDIO.text, fontSize: 15, fontWeight: '700' },
	reset: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
	resetText: { color: STUDIO.muted, fontSize: 12, fontWeight: '600' },
	hint: { color: STUDIO.muted, fontSize: 12, lineHeight: 17 },
	label: { color: STUDIO.muted, fontSize: 12, fontWeight: '700', marginTop: 8 },
	chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 4 },
	chip: {
		paddingHorizontal: 12,
		paddingVertical: 9,
		borderRadius: 12,
		backgroundColor: STUDIO.panelAlt,
		borderWidth: 1,
		borderColor: 'transparent',
	},
	chipActive: { borderColor: STUDIO.accent, backgroundColor: 'rgba(56, 225, 255, 0.16)' },
	chipText: { color: STUDIO.muted, fontSize: 12, fontWeight: '600' },
	chipTextActive: { color: STUDIO.accent },
	row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42, gap: 10 },
	rowRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
	rowLabel: { color: STUDIO.text, fontSize: 13, fontWeight: '500', flexShrink: 1 },
	value: { color: STUDIO.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
	slider: { marginTop: 6 },
	sliderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
	sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	sliderBar: { flex: 1 },
	nudge: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: STUDIO.panelAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	trackHit: { height: 36, justifyContent: 'center' },
	track: { height: 8, borderRadius: 4, backgroundColor: STUDIO.panelAlt, overflow: 'hidden' },
	trackFill: { height: '100%', backgroundColor: STUDIO.accent },
	knob: {
		position: 'absolute',
		width: 20,
		height: 20,
		borderRadius: 10,
		backgroundColor: '#FFFFFF',
		borderWidth: 3,
		borderColor: '#0A0F1D',
		boxShadow: '0px 0px 0px 1px rgba(255, 255, 255, 0.5)',
	},
	swatch: { overflow: 'hidden', flexDirection: 'row', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.35)' },
	swatchLight: { flex: 1, backgroundColor: '#FFFFFF' },
	swatchDark: { flex: 1, backgroundColor: '#33384A' },
	gradient: { marginTop: 6, gap: 8 },
	stops: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
	stopButton: {
		width: 38,
		height: 38,
		borderRadius: 12,
		backgroundColor: STUDIO.panelAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	button: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 7,
		paddingVertical: 12,
		paddingHorizontal: 16,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: 'rgba(56, 225, 255, 0.45)',
		backgroundColor: 'rgba(56, 225, 255, 0.08)',
		marginTop: 6,
	},
	buttonPrimary: { backgroundColor: STUDIO.accent, borderColor: STUDIO.accent },
	buttonText: { color: STUDIO.accent, fontSize: 13, fontWeight: '700' },
	buttonTextPrimary: { color: STUDIO.onAccent },
	disabled: { opacity: 0.4 },
})

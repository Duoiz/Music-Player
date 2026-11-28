import React, { useState } from 'react'
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { formatColor, hsvToRgb, parseRgba, rgbToHsv, toHex, type Hsv, type Rgba } from '../../utils/color'
import { Button, STUDIO, Swatch, TrackBar, type PickRequest } from './controls'

const HUES = ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000']

const BASICS = [
	'#FFFFFF', '#C7CCD6', '#6B7280', '#1F2937', '#000000', '#FF3B6B', '#FF6A3D', '#FFB020',
	'#F5D061', '#7CF06A', '#10D9A0', '#00C8FF', '#2F7BFF', '#7A5CFF', '#C084FC', '#FF6FD0',
]

const hex = (hsv: Hsv) => toHex(hsvToRgb(hsv))

function read(color: string): { hsv: Hsv; alpha: number } {
	const rgba: Rgba = parseRgba(color) ?? { r: 128, g: 128, b: 128, a: 1 }
	return { hsv: rgbToHsv(rgba), alpha: rgba.a }
}

interface ColorPickerProps {
	request: PickRequest
	/** colours already used by the skin, offered as swatches */
	palette: string[]
	onClose: () => void
}

/** Bottom sheet that mixes any colour. Changes show live; Cancel puts it back. */
export function ColorPicker({ request, palette, onClose }: ColorPickerProps) {
	const [initial] = useState(request.value)
	const [state, setState] = useState(() => read(request.value))
	const [typed, setTyped] = useState<string | null>(null)
	const { hsv, alpha } = state
	const current = formatColor({ ...hsvToRgb(hsv), a: alpha })

	const change = (nextHsv: Hsv, nextAlpha: number) => {
		setState({ hsv: nextHsv, alpha: nextAlpha })
		setTyped(null)
		request.onChange(formatColor({ ...hsvToRgb(nextHsv), a: nextAlpha }))
	}

	const type = (text: string) => {
		setTyped(text)
		const candidate = /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(text.trim()) ? `#${text.trim()}` : text
		const parsed = parseRgba(candidate)
		// short hex is skipped so a half-typed code doesn't jump around
		if (!parsed || (candidate.startsWith('#') && candidate.trim().length < 7)) return
		const a = request.alpha ? parsed.a : 1
		setState({ hsv: rgbToHsv(parsed), alpha: a })
		request.onChange(formatColor({ ...parsed, a }))
	}

	const swatches = Array.from(new Set([...palette, ...BASICS])).slice(0, 40)

	return (
		<View style={styles.overlay}>
			<TouchableOpacity style={styles.scrim} onPress={onClose} accessibilityLabel="Done" />
			<View style={styles.sheet}>
				<View style={styles.header}>
					<Swatch color={initial} size={34} />
					<Swatch color={current} size={34} />
					<Text style={styles.title} numberOfLines={1}>
						{request.title}
					</Text>
				</View>

				<Text style={styles.label}>Hue</Text>
				<TrackBar label="Hue" colors={HUES} value={hsv.h / 360} onChange={(v) => change({ ...hsv, h: v * 359.9 }, alpha)} />
				<Text style={styles.label}>Colour strength</Text>
				<TrackBar
					label="Colour strength"
					colors={[hex({ ...hsv, s: 0 }), hex({ ...hsv, s: 1 })]}
					value={hsv.s}
					onChange={(s) => change({ ...hsv, s }, alpha)}
				/>
				<Text style={styles.label}>Brightness</Text>
				<TrackBar
					label="Brightness"
					colors={['#000000', hex({ ...hsv, v: 1 })]}
					value={hsv.v}
					onChange={(v) => change({ ...hsv, v }, alpha)}
				/>
				{request.alpha && (
					<>
						<Text style={styles.label}>Opacity {Math.round(alpha * 100)}%</Text>
						<TrackBar
							label="Opacity"
							colors={[STUDIO.panelAlt, hex(hsv)]}
							value={alpha}
							onChange={(a) => change(hsv, Math.round(a * 100) / 100)}
						/>
					</>
				)}

				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
					{swatches.map((color) => (
						<TouchableOpacity
							key={color}
							onPress={() => {
								const next = read(color)
								change(next.hsv, request.alpha ? next.alpha : 1)
							}}
							accessibilityLabel={`Use ${color}`}
						>
							<Swatch color={color} />
						</TouchableOpacity>
					))}
				</ScrollView>

				<View style={styles.footer}>
					<TextInput
						style={styles.input}
						value={typed ?? current}
						onChangeText={type}
						onBlur={() => setTyped(null)}
						autoCapitalize="none"
						autoCorrect={false}
						accessibilityLabel="Colour code"
					/>
					<Button
						label="Cancel"
						onPress={() => {
							request.onChange(initial)
							onClose()
						}}
					/>
					<Button label="Done" primary onPress={onClose} />
				</View>
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
	scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0, 0, 0, 0.25)' },
	sheet: {
		backgroundColor: STUDIO.panel,
		borderTopLeftRadius: 22,
		borderTopRightRadius: 22,
		borderWidth: 1,
		borderColor: STUDIO.border,
		padding: 16,
	},
	header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
	title: { flex: 1, color: STUDIO.text, fontSize: 15, fontWeight: '700' },
	label: { color: STUDIO.muted, fontSize: 11, fontWeight: '700' },
	swatches: { gap: 8, paddingVertical: 10 },
	footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	input: {
		flex: 1,
		color: STUDIO.text,
		backgroundColor: STUDIO.panelAlt,
		borderRadius: 12,
		paddingHorizontal: 10,
		paddingVertical: 10,
		fontSize: 12,
		marginTop: 6,
	},
})

/** The colour mixer from the older Studio, kept above the phone's bottom bar. */
import React from 'react'
import { StyleSheet, View } from 'react-native'
import type { CanvasSkin } from '../../../canvas/types'
import { ColorPicker } from '../../studio/ColorPicker'
import type { Metrics } from '../metrics'
import { useStudioUi } from '../ui'

/** the colours the skin already uses, offered as swatches */
function coloursOf(skin: CanvasSkin) {
	const all = [skin.bg, ...skin.layers].flatMap((l) => [l.c1, l.c2, l.m1, l.m2, l.strokeC, l.glowC])
	return [...new Set(all.filter((c): c is string => !!c))].slice(0, 20)
}

export function Picker({ m, skin }: { m: Metrics; skin: CanvasSkin }) {
	const request = useStudioUi((s) => s.picker)
	if (!request) return null
	return (
		<View style={[StyleSheet.absoluteFill, { bottom: m.insets.bottom }]}>
			<ColorPicker
				key={request.key}
				request={request}
				palette={coloursOf(skin)}
				onClose={() => useStudioUi.getState().pickColour(null)}
			/>
		</View>
	)
}

import React, { useState } from 'react'
import { useRouter } from 'expo-router'
import { ScreenShell, HeaderAction } from '../../src/components/kit/ScreenShell'
import { Segmented } from '../../src/components/kit/Segmented'
import { EqualizerPanel } from '../../src/components/eq/EqualizerPanel'
import { VisualizerStudio } from '../../src/components/VisualizerStudio'
import { SkinsPanel } from '../../src/components/studio/SkinsPanel'
import { CustomizeSheet } from '../../src/components/CustomizeSheet'
import { View, StyleSheet } from 'react-native'

type Section = 'sound' | 'visuals' | 'skins'

/**
 * Studio: everything about how the player sounds and looks, in three sections
 * that each fit on one screen.
 */
export default function StudioScreen() {
	const router = useRouter()
	const [section, setSection] = useState<Section>('sound')
	const [customizing, setCustomizing] = useState(false)

	const actions: HeaderAction[] = [
		...(section === 'skins'
			? [{ icon: 'options-outline' as const, label: 'Customize layout', onPress: () => setCustomizing(true) }]
			: []),
		{ icon: 'pulse-outline', label: 'Admin logs', onPress: () => router.push('/admin') },
	]

	return (
		<ScreenShell title="Studio" actions={actions}>
			<View style={styles.fill}>
				<Segmented
					options={[
						{ id: 'sound', label: 'Sound' },
						{ id: 'visuals', label: 'Visuals' },
						{ id: 'skins', label: 'Skins' },
					]}
					value={section}
					onChange={setSection}
				/>
				{section === 'sound' ? <EqualizerPanel /> : section === 'visuals' ? <VisualizerStudio /> : <SkinsPanel />}
			</View>
			<CustomizeSheet visible={customizing} onClose={() => setCustomizing(false)} />
		</ScreenShell>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 12 },
})

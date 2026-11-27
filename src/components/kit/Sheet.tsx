import React from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useSheetColors } from '../useSheetColors'

interface SheetProps {
	visible: boolean
	title: string
	subtitle?: string
	onClose: () => void
	children: React.ReactNode
}

/** Bottom sheet for short choices. */
export function Sheet({ visible, title, subtitle, onClose, children }: SheetProps) {
	const colors = useSheetColors()
	const insets = useSafeAreaInsets()

	return (
		<Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
			{/* a Modal is a separate window, so wheels inside it need their own gesture root */}
			<GestureHandlerRootView style={styles.root}>
				<KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
					<Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
					<View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 20) }]}>
						<View style={[styles.grip, { backgroundColor: colors.border }]} />
						<Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
							{title}
						</Text>
						{!!subtitle && (
							<Text numberOfLines={2} style={[styles.subtitle, { color: colors.textSecondary }]}>
								{subtitle}
							</Text>
						)}
						<View style={styles.body}>{children}</View>
					</View>
				</KeyboardAvoidingView>
			</GestureHandlerRootView>
		</Modal>
	)
}

const styles = StyleSheet.create({
	root: { flex: 1 },
	fill: { flex: 1, justifyContent: 'flex-end' },
	backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
	sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
	grip: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
	title: { fontSize: 19, fontWeight: '800' },
	subtitle: { fontSize: 13, marginTop: 2 },
	body: { marginTop: 16, gap: 12 },
})

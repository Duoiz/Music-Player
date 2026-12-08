import React from 'react'
import { StatusBar } from 'expo-status-bar'
import { useSkin, useSurfaces } from './ThemeProvider'

/** The phone's clock and battery, readable over a worn skin's wallpaper. */
export function ThemedStatusBar() {
	const skin = useSkin()
	const dressed = useSurfaces() !== null
	return <StatusBar style={dressed ? (skin.isLight ? 'dark' : 'light') : 'auto'} />
}

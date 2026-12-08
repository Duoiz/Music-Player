/** Hex colour helpers for canvas layers. Pure. */

const channels = (hex: string): [number, number, number] => {
	let h = hex.replace('#', '')
	if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
	const n = parseInt(h, 16)
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const toHex = (v: number) =>
	Math.max(0, Math.min(255, Math.round(v)))
		.toString(16)
		.padStart(2, '0')

export const mix = (a: string, b: string, t: number): string => {
	const from = channels(a)
	const to = channels(b)
	return '#' + from.map((v, i) => toHex(v + (to[i] - v) * t)).join('')
}

export const lighten = (hex: string, t: number) => mix(hex, '#ffffff', t)
export const darken = (hex: string, t: number) => mix(hex, '#000000', t)

export const rgba = (hex: string, alpha: number): string => {
	const [r, g, b] = channels(hex)
	// a fixed number of places: very small numbers would otherwise print as "1e-7"
	return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(4)})`
}

/** repeatable randomness, so a material looks the same every time it is painted */
export const seeded = (seed: number) => {
	let s = ((Math.abs(seed | 0) * 2654435761) % 2147483646) + 1
	return () => (s = (s * 16807) % 2147483647) / 2147483647
}

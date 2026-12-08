/**
 * How the full-screen canvas is shrunk and moved while a panel is open, and how
 * points travel between the screen and the design surface.
 */
import { useEffect, useMemo, useState } from 'react'
import { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated'
import { designTransform, type DesignTransform } from '../../../canvas/contract'
import { CANVAS } from '../../../canvas/types'
import { draftNow } from '../actions'
import { GLIDE } from '../feel'
import type { Metrics } from '../metrics'
import { areaOf, describe, type Area } from '../selection'
import { useStudioUi } from '../ui'

/** scale and shift applied to the whole canvas view, around its middle */
export interface View {
	s: number
	tx: number
	ty: number
}

export const REST: View = { s: 1, tx: 0, ty: 0 }

/** the closest the canvas comes while a panel is open */
const CLOSEST = 0.72

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** the whole skin above an open panel, or closer in on the picked part */
export function viewFor(m: Metrics, open: boolean, part: Area | null): View {
	if (!open) return REST
	const t = designTransform(m.width, m.height)
	if (t.scale <= 0) return REST
	const top = m.insets.top + 6
	const bottom = m.height - m.panelHeight - 8
	const room = bottom - top
	const tall = CANVAS.height * t.scale
	const middle = m.height / 2
	const whole = Math.min(1, room / tall)
	const s = part
		? clamp(
				Math.min(room / (part.h * t.scale + 70), (m.width * 0.6) / (part.w * t.scale || 1)),
				whole,
				Math.max(whole, CLOSEST)
			)
		: whole
	// screen = middle + s * (view - middle) + shift
	const shiftTo = (viewY: number, screenY: number) => screenY - middle - s * (viewY - middle)
	const centred = shiftTo(t.offsetY + (CANVAS.height * t.scale) / 2, top + room / 2)
	if (!part || tall * s <= room) return { s, tx: 0, ty: centred }
	const wanted = shiftTo(t.offsetY + part.y * t.scale, top + room / 2)
	// never leave a gap above or below while the canvas is taller than the room
	return { s, tx: 0, ty: clamp(wanted, shiftTo(t.offsetY + tall, bottom), shiftTo(t.offsetY, top)) }
}

/** the screen box of a design area under a view */
export function onScreen(m: Metrics, t: DesignTransform, view: View, area: Area) {
	const cx = m.width / 2
	const cy = m.height / 2
	const x = cx + view.s * (t.offsetX + area.x * t.scale - cx) + view.tx
	const y = cy + view.s * (t.offsetY + area.y * t.scale - cy) + view.ty
	const width = area.w * t.scale * view.s
	const height = area.h * t.scale * view.s
	return { x: x - width / 2, y: y - height / 2, width, height }
}

export interface CanvasView {
	s: SharedValue<number>
	tx: SharedValue<number>
	ty: SharedValue<number>
	/** where the canvas is heading */
	goal: View
	style: ReturnType<typeof useAnimatedStyle>
	/** a screen point in design units */
	toDesign: (x: number, y: number) => { x: number; y: number }
}

export function useCanvasView(m: Metrics): CanvasView {
	const open = useStudioUi((s) => s.panel !== null)
	const focus = useStudioUi((s) => s.focus)
	const [goal, setGoal] = useState<View>(REST)
	const s = useSharedValue(1)
	const tx = useSharedValue(0)
	const ty = useSharedValue(0)

	// only a new pick, a panel or the screen moves the canvas; editing never does
	useEffect(() => {
		const skin = draftNow()
		const picked = skin ? describe(skin, useStudioUi.getState().selection) : null
		const next = viewFor(m, open, picked ? areaOf(picked.layers) : null)
		setGoal((was) => (was.s === next.s && was.tx === next.tx && was.ty === next.ty ? was : next))
		s.value = withSpring(next.s, GLIDE)
		tx.value = withSpring(next.tx, GLIDE)
		ty.value = withSpring(next.ty, GLIDE)
	}, [m, open, focus, s, tx, ty])

	const style = useAnimatedStyle(() => ({
		transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: s.value }],
	}))

	const toDesign = useMemo(() => {
		const t = designTransform(m.width, m.height)
		return (x: number, y: number) => {
			const cx = m.width / 2
			const cy = m.height / 2
			const viewX = cx + (x - tx.value - cx) / s.value
			const viewY = cy + (y - ty.value - cy) / s.value
			return { x: (viewX - t.offsetX) / t.scale, y: (viewY - t.offsetY) / t.scale }
		}
	}, [m, s, tx, ty])

	return { s, tx, ty, goal, style, toDesign }
}

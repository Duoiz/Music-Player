/**
 * The forced first-time walkthrough, drawn over the Studio. It leads someone
 * through building Walnut hi-fi, one move at a time, and keeps their place if
 * they leave. The Studio must render it last, outside any gesture area, so it
 * lies on top of everything.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { CanvasSkin } from '../../../canvas/types'
import { useGuideStore } from '../../../stores/guideStore'
import { useStillness } from '../showcase/useStillness'
import { Cheer } from './Cheer'
import { ALWAYS_ALLOWED, IDLE_COACH, coachFor, type Find } from './coach'
import { CoachCard } from './CoachCard'
import { Finale } from './Finale'
import { Hand } from './Hand'
import { LAST_STEP, STEPS, offerFor, stageAt, targetSkin } from './lesson'
import { useLesson } from './lessonRunner'
import { cardTop, centreOf, holds, pad, type Rect } from './places'
import { Spotlight } from './Spotlight'

export interface WalkthroughProps {
	/** called once the skin is finished and saved; the Studio then opens the showcase */
	onFinished: (savedId: string) => void
}

/** how long to wait before offering to do a move, by whether there is anything to point at */
const HELP_AFTER = 10000
const HELP_AFTER_LOST = 3500
/** however busy the step has been, help appears by now */
const HELP_AT_LATEST = 24000
const TALLEST_CARD = 220

export function Walkthrough({ onFinished }: WalkthroughProps) {
	const [target] = useState(targetSkin)
	return target ? <Lesson target={target} onFinished={onFinished} /> : null
}

function Lesson({ target, onFinished }: { target: CanvasSkin } & WalkthroughProps) {
	const router = useRouter()
	const insets = useSafeAreaInsets()
	const { still, reading } = useStillness()
	const { state, runner } = useLesson(target, still)
	const { index, mode, memory } = state
	const step = STEPS[index]
	const doing = mode === 'doing'

	// where this layer sits in the window, to read target boxes as its own
	const root = useRef<View>(null)
	const [frame, setFrame] = useState<Rect | null>(null)
	const measure = useCallback(() => {
		root.current?.measureInWindow((x, y, width, height) => {
			if (width <= 0 || height <= 0) return
			setFrame((old) =>
				old && old.x === x && old.y === y && old.width === width && old.height === height
					? old
					: { x, y, width, height },
			)
		})
	}, [])
	useEffect(measure, [measure, index, mode])

	const screen = useMemo<Rect>(
		() => ({ x: 0, y: 0, width: frame?.width ?? 0, height: frame?.height ?? 0 }),
		[frame],
	)
	const targets = useGuideStore((s) => s.targets)
	const find = useCallback<Find>(
		(id) => {
			const box = targets[id]
			if (!box || !frame) return null
			const local = { ...box, x: box.x - frame.x, y: box.y - frame.y }
			// panels waiting off screen do not count
			return holds(screen, centreOf(local)) ? local : null
		},
		[targets, frame, screen],
	)

	const stage = useMemo(() => stageAt(target, index), [target, index])
	const next = useMemo(() => stageAt(target, index + 1), [target, index])
	const coach = useMemo(
		() => (doing && frame ? coachFor({ step, stage, next, memory, find, screen }) : IDLE_COACH),
		[doing, frame, step, stage, next, memory, find, screen],
	)

	// tell the Studio what may be touched and which tile to offer
	const offer = useMemo(() => offerFor(target, index), [target, index])
	const allowed = (doing ? coach.allowed : ALWAYS_ALLOWED).join('|')
	useEffect(() => {
		if (mode === 'loading') return
		useGuideStore.getState().setStep({ allowed: allowed.split('|'), offer })
	}, [allowed, offer, mode])

	// help for anyone who is stuck, or who cannot see where to point
	const [helpFor, setHelpFor] = useState(-1)
	const offered = helpFor === index
	const lost = !coach.spot
	useEffect(() => {
		if (!doing || index === 0 || offered) return
		const timer = setTimeout(() => setHelpFor(index), lost ? HELP_AFTER_LOST : HELP_AFTER)
		return () => clearTimeout(timer)
	}, [doing, index, offered, coach.phase, lost])
	useEffect(() => {
		if (index === 0) return
		const timer = setTimeout(() => setHelpFor(index), HELP_AT_LATEST)
		return () => clearTimeout(timer)
	}, [index])

	// read each new instruction aloud
	const spoken = useRef(-1)
	useEffect(() => {
		if (!doing || !coach.say) return
		const heading =
			spoken.current === index ? '' : `Step ${index + 1} of ${STEPS.length}. ${step.title}. `
		spoken.current = index
		AccessibilityInfo.announceForAccessibility(heading + coach.say)
	}, [doing, index, step.title, coach.say])
	useEffect(() => {
		if (mode === 'cheer') AccessibilityInfo.announceForAccessibility(step.praise)
	}, [mode, step.praise])

	// a tap in the dark makes the ring call out
	const [nudge, setNudge] = useState(0)
	const missed = useCallback(() => {
		Haptics.selectionAsync().catch(() => {})
		setNudge((n) => n + 1)
	}, [])

	const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))
	const closeBubble = find('bubble:close')

	const [cardHeight, setCardHeight] = useState(180)
	const keepClear = [coach.hole, coach.dest].filter((r): r is Rect => !!r)
	const top =
		coach.phase === 'intro'
			? Math.max(insets.top, (screen.height - cardHeight) / 2)
			: cardTop(screen, cardHeight, insets, keepClear)
	// the close bubble is never covered: the card moves over to make room for it. A fixed
	// height is used here, as the real one changes with the width.
	const besideClose =
		!!closeBubble && top < closeBubble.y + closeBubble.height && top + TALLEST_CARD > closeBubble.y
	const left = besideClose && closeBubble ? closeBubble.x + closeBubble.width + 10 : 12
	// while a move is being celebrated the card stays where it was
	const [restingTop, setRestingTop] = useState(0)
	useEffect(() => {
		if (doing) setRestingTop(top)
	}, [doing, top])

	return (
		<View
			ref={root}
			style={styles.root}
			pointerEvents="box-none"
			collapsable={false}
			onLayout={measure}
		>
			{frame && mode !== 'done' && (
				<>
					<Spotlight
						screen={screen}
						hole={coach.hole}
						ring={coach.spot}
						dest={coach.dest}
						open={closeBubble ? [pad(closeBubble, 4)] : []}
						round={coach.round}
						dim={coach.dim}
						still={still}
						nudge={nudge}
						onMiss={missed}
					/>
					{doing && coach.spot && coach.gesture !== 'none' && (
						<Hand
							gesture={coach.gesture}
							spot={coach.spot}
							dest={coach.dest}
							grip={coach.grip}
							screen={screen}
							still={still}
						/>
					)}
					{mode !== 'loading' && (
						<CoachCard
							top={doing ? top : restingTop}
							left={left}
							index={index}
							total={STEPS.length}
							title={step.title}
							say={doing ? coach.say : ''}
							note={
								state.resumed ? `Welcome back · step ${index + 1} of ${STEPS.length}` : undefined
							}
							done={mode === 'cheer'}
							still={still}
							onHeight={setCardHeight}
							onStart={doing && index === 0 ? runner.start : undefined}
							onHelp={doing && index > 0 && (offered || reading) ? runner.doItForMe : undefined}
							onLeave={doing && !closeBubble ? leave : undefined}
						/>
					)}
					{mode === 'cheer' && (
						<Cheer key={index} praise={step.praise} screen={screen} still={still} />
					)}
				</>
			)}
			{frame && mode === 'done' && (
				<Finale
					skin={stageAt(target, LAST_STEP + 1)}
					screen={screen}
					insets={insets}
					kept={state.kept}
					still={still}
					onNext={() => runner.close(onFinished)}
				/>
			)}
		</View>
	)
}

const styles = StyleSheet.create({
	// above the Studio's bubbles and panels, including raised ones on Android
	root: {
		position: 'absolute',
		left: 0,
		top: 0,
		right: 0,
		bottom: 0,
		zIndex: 1000,
		elevation: 1000,
	},
})

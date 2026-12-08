/** How a part moves with the music, and what it does when tapped. */
import React from 'react'
import { ACTIONS, REACTS, SOURCES, type ActionName, type ReactName, type SourceName } from '../../../canvas/types'
import { patch, patchEach } from '../actions'
import { MotionArt } from '../art/MotionArt'
import { buzz } from '../feel'
import type { Picked } from '../selection'
import { useStudioUi } from '../ui'
import {
	dialTile,
	drill,
	nameOf,
	needPart,
	panelView,
	percent,
	type Entry,
	type IconName,
	type PanelContext,
	type PanelView,
} from './common'

const SOURCE_ICONS: Record<SourceName, IconName> = {
	bass: 'pulse',
	mid: 'mic',
	treble: 'flash',
	beat: 'heart',
	time: 'time',
	progress: 'trending-up',
	volume: 'volume-medium',
}

const ACTION_ICONS: Record<ActionName, IconName> = {
	'': 'remove-circle-outline',
	play: 'play',
	next: 'play-skip-forward',
	prev: 'play-skip-back',
	seek: 'swap-horizontal',
	volume: 'volume-high',
	shuffle: 'shuffle',
	repeat: 'repeat',
	themes: 'chevron-down',
}

function movement(picked: Picked, react: ReactName): Entry {
	return {
		value: `react:${react || 'still'}`,
		label: nameOf(REACTS, react),
		art: (_w, h) => <MotionArt react={react} size={h} />,
		on: picked.main.react === react,
		press: () =>
			// the whole pick moves; filling and turning follow what they usually show
			patchEach(picked.ids, (layer) => ({
				react,
				...(react === 'fill' ? { source: 'progress' as const } : {}),
				...(react === 'turn' && layer.action === 'volume' ? { source: 'volume' as const } : {}),
			})),
	}
}

function job(picked: Picked, action: ActionName): Entry {
	return {
		value: `action:${action || 'none'}`,
		label: nameOf(ACTIONS, action),
		icon: ACTION_ICONS[action],
		on: picked.main.action === action,
		press: () => {
			const old = picked.main.action
			// the main piece takes the job, with any piece that shared its old one
			const ids = picked.layers
				.filter((l) => l.id === picked.main.id || (!!old && l.action === old))
				.map((l) => l.id)
			patch(ids, { action })
			if (action) buzz.done()
			if (action === 'seek' || action === 'volume')
				useStudioUi.getState().say('Try it with the test drive bubble')
		},
	}
}

export function motionView(ctx: PanelContext): PanelView {
	const { picked, view } = ctx
	if (!picked) return needPart(ctx, 'Motion', 'Then make it move or give it a job')
	const { main, label } = picked

	if (view === 'moves')
		return panelView(ctx, 'Movement', label, [
			...(['', 'spin', 'turn', 'slide', 'pulse', 'bob', 'sway'] as const).map((r) => movement(picked, r)),
			drill('moves-more', 'More', 'moves-more', { icon: 'ellipsis-horizontal' }),
		])
	if (view === 'moves-more')
		return panelView(
			ctx,
			'Movement',
			label,
			(['shake', 'fill', 'glow', 'flicker', 'blink'] as const).map((r) => movement(picked, r))
		)
	if (view === 'driven')
		return panelView(
			ctx,
			'Driven by',
			label,
			SOURCES.map(([source, name]) => ({
				value: `source:${source}`,
				label: name,
				icon: SOURCE_ICONS[source],
				on: main.source === source,
				press: () => patch(picked.ids, { source }),
			}))
		)
	if (view === 'tapped')
		return panelView(ctx, 'When tapped', label, [
			...(['', 'play', 'next', 'prev', 'seek', 'volume'] as const).map((a) => job(picked, a)),
			drill('tapped-more', 'More', 'tapped-more', { icon: 'ellipsis-horizontal' }),
		])
	if (view === 'tapped-more')
		return panelView(
			ctx,
			'When tapped',
			label,
			(['shuffle', 'repeat', 'themes'] as const).map((a) => job(picked, a))
		)

	return panelView(ctx, 'Motion', label, [
		drill('moves', 'Movement', 'moves', {
			note: nameOf(REACTS, main.react),
			art: (_w, h) => <MotionArt react={main.react} size={h} />,
			span: [2, 2],
		}),
		drill('driven', 'Driven by', 'driven', {
			note: nameOf(SOURCES, main.source),
			icon: SOURCE_ICONS[main.source],
			off: !main.react,
			why: 'Pick a movement first',
			span: [2, 1],
		}),
		dialTile(
			ctx,
			{
				prop: 'amt',
				label: 'How much',
				min: -1,
				max: 1,
				step: 0.05,
				at: main.amt,
				format: percent,
				change: (v) => patch(picked.ids, { amt: v }, 'dial:amt'),
			},
			{ off: !main.react, why: 'Pick a movement first', span: [2, 1] }
		),
		drill('tapped', 'When tapped', 'tapped', {
			note: nameOf(ACTIONS, main.action),
			icon: ACTION_ICONS[main.action],
			on: !!main.action,
			span: [4, 1],
		}),
	])
}

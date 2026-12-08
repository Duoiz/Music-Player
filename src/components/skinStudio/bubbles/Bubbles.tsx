/** The only buttons that are always on screen. */
import React, { useCallback } from 'react'
import { useCanvasSkinStore } from '../../../stores/canvasSkinStore'
import { LEFT_BUBBLES, RIGHT_BUBBLES, type BubbleId } from '../../../stores/guideStore'
import { buzz } from '../feel'
import { emit, guideAllows } from '../guide'
import { bubbleSpot, sideOf, type Metrics } from '../metrics'
import { useStudioUi, type PanelId } from '../ui'
import { Bubble, type BubbleProps } from './Bubble'

const LOOKS: Record<BubbleId, { icon: BubbleProps['icon']; label: string }> = {
	close: { icon: 'close', label: 'Leave the Studio' },
	undo: { icon: 'arrow-undo', label: 'Undo' },
	redo: { icon: 'arrow-redo', label: 'Redo' },
	test: { icon: 'play', label: 'Test drive the buttons' },
	save: { icon: 'bookmark', label: 'Save' },
	ready: { icon: 'sparkles', label: 'Ready-made and saved skins' },
	add: { icon: 'add', label: 'Add a part' },
	paint: { icon: 'color-palette', label: 'Paint' },
	shape: { icon: 'shapes', label: 'Shape' },
	motion: { icon: 'pulse', label: 'Motion and button actions' },
	layers: { icon: 'layers', label: 'Layers' },
}

function place(m: Metrics, id: BubbleId, open: boolean) {
	const ids: readonly BubbleId[] = sideOf(id) === 'left' ? LEFT_BUBBLES : RIGHT_BUBBLES
	return {
		...bubbleSpot(m, id, open),
		...LOOKS[id],
		id,
		side: sideOf(id),
		size: m.bubble,
		index: ids.indexOf(id),
	}
}

export function Bubbles({ m, onClose }: { m: Metrics; onClose: () => void }) {
	const panel = useStudioUi((s) => s.panel)
	const test = useStudioUi((s) => s.test)
	const canUndo = useCanvasSkinStore((s) => s.past.length > 0)
	const canRedo = useCanvasSkinStore((s) => s.future.length > 0)

	const press = useCallback((id: BubbleId) => {
		// leaving must always work, whatever the walkthrough allows
		if (id === 'close') {
			buzz.pop()
			emit({ type: 'bubble', id, open: false })
			onClose()
			return
		}
		if (!guideAllows(`bubble:${id}`)) {
			buzz.no()
			return
		}
		const ui = useStudioUi.getState()
		const store = useCanvasSkinStore.getState()
		buzz.pop()
		if (id === 'undo' || id === 'redo') {
			if ((id === 'undo' ? store.past : store.future).length === 0) {
				ui.say(id === 'undo' ? 'Nothing to undo yet' : 'Nothing to redo')
				return
			}
			store[id]()
			emit({ type: 'bubble', id, open: true })
		} else if (id === 'test') {
			const on = !ui.test
			ui.setTest(on)
			emit({ type: 'bubble', id, open: on })
			ui.say(on ? 'Test drive: use the buttons on your skin' : 'Back to editing')
		} else ui.openPanel(ui.panel === id ? null : (id as PanelId))
	}, [onClose])

	return (
		<>
			{[...LEFT_BUBBLES, ...RIGHT_BUBBLES].map((id) => (
				<Bubble
					key={id}
					{...place(m, id, panel !== null)}
					{...(id === 'test' && test ? { icon: 'checkmark' as const, label: 'Back to editing' } : {})}
					on={panel === id || (id === 'test' && test)}
					dim={(id === 'undo' && !canUndo) || (id === 'redo' && !canRedo)}
					tucked={test && id !== 'test' && id !== 'close'}
					onPress={press}
				/>
			))}
		</>
	)
}

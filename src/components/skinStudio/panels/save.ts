/** Name the skin, keep it, put it on. */
import { hasPlayControl } from '../../../canvas/edit'
import { LIMITS } from '../../../canvas/types'
import { useCanvasSkinStore } from '../../../stores/canvasSkinStore'
import { addParts } from '../actions'
import { skinArt } from '../art/thumbs'
import { buzz, throttle } from '../feel'
import { emit } from '../guide'
import { useStudioUi } from '../ui'
import { closeWhenDone, panelView, type PanelContext, type PanelView } from './common'

const ui = () => useStudioUi.getState()

/** saves the draft and says so; null when there is no room */
function save(): string | null {
	const id = useCanvasSkinStore.getState().save()
	if (!id) {
		buzz.no()
		ui().say('Your shelf is full. Delete a saved skin first.')
		return null
	}
	buzz.done()
	ui().celebrate()
	emit({ type: 'saved', id })
	return id
}

function addPlayButton() {
	const added = addParts([
		{
			type: 'shape',
			name: 'Play button',
			group: 'Play button',
			shape: 'ellipse',
			x: 180,
			y: 640,
			w: 84,
			h: 84,
			mat: 'chrome',
			c1: '#e9ecf2',
			c2: '#4d535e',
			bevel: 0.8,
			shadow: 0.6,
			action: 'play',
		},
		{
			type: 'shape',
			name: 'Play / pause sign',
			group: 'Play button',
			shape: 'ic_pp',
			x: 180,
			y: 640,
			w: 34,
			h: 34,
			mat: 'color',
			c1: '#12141a',
			action: 'play',
		},
	])
	if (!added) return
	buzz.done()
	closeWhenDone()
	ui().say('Play button added. Drag it into place.')
}

export function saveView(ctx: PanelContext): PanelView {
	const { skin, dirty, draftId } = ctx
	const playable = hasPlayControl(skin)
	const kept = !!draftId && !dirty

	return panelView(ctx, 'Save', playable ? 'Ready to wear' : 'It needs a play button to be worn', [
		{
			value: 'name',
			label: skin.name,
			note: 'Tap to rename',
			icon: 'create',
			span: [4, 1],
			press: () => {
				const live = throttle((name: string) => useCanvasSkinStore.getState().rename(name), 150)
				ui().typeText({ title: 'Skin name', value: skin.name, max: LIMITS.nameLength, onChange: live.push })
			},
		},
		{
			value: 'save',
			label: kept ? 'Saved' : 'Save',
			note: draftId ? 'Updates this skin' : 'Adds it to yours',
			art: skinArt(skin),
			span: [2, 2],
			on: kept,
			press: () => {
				if (save()) ui().say('Saved to your skins')
			},
		},
		{
			value: 'wear',
			label: 'Save and wear',
			note: playable ? 'Straight to your player' : 'Needs something that plays the music',
			icon: 'shirt',
			tone: 'accent',
			off: !playable,
			span: [2, playable ? 2 : 1],
			press: () => {
				if (!playable) {
					buzz.no()
					ui().say('Give a part the “Play and pause” job under Motion, or add a play button')
					return
				}
				const id = save()
				if (id && useCanvasSkinStore.getState().wear(id)) ui().say('Saved, and your player wears it now')
			},
		},
		...(playable
			? []
			: [
					{
						value: 'add-play',
						label: 'Add a play button',
						icon: 'add-circle' as const,
						span: [2, 1] as [number, number],
						press: addPlayButton,
					},
				]),
		{
			value: 'app',
			label: 'App colours & layout',
			icon: 'phone-portrait',
			drill: true,
			span: [4, 1],
			press: () => ctx.navigate('/skin-creator'),
		},
	])
}

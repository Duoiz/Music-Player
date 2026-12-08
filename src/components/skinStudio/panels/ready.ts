/** Ready-made skins and your own: remix one, wear one, or watch them all run. */
import { Alert } from 'react-native'
import { readySkin, READY_SKINS } from '../../../canvas/library'
import type { CanvasSkin } from '../../../canvas/types'
import { readyRef, useCanvasSkinStore, type SkinRef } from '../../../stores/canvasSkinStore'
import { openSkin } from '../actions'
import { skinArt } from '../art/thumbs'
import { buzz } from '../feel'
import { useStudioUi } from '../ui'
import { closeWhenDone, drill, paged, panelView, type Entry, type PanelContext, type PanelView } from './common'

const ui = () => useStudioUi.getState()

function remix(skin: CanvasSkin, draftId: string | null, message: string) {
	openSkin(skin, draftId, () => {
		closeWhenDone()
		ui().say(message)
	})
}

function wearTile(ctx: PanelContext, ref: SkinRef, name: string): Entry {
	const worn = ctx.activeRef === ref
	return {
		value: 'wear',
		label: worn ? 'Take it off' : 'Wear it',
		note: worn ? 'Your player wears it' : 'On your player now',
		icon: worn ? 'checkmark-circle' : 'shirt',
		on: worn,
		span: [2, 1],
		press: () => {
			const ok = useCanvasSkinStore.getState().wear(worn ? null : ref)
			if (!ok) {
				buzz.no()
				ui().say(`${name} has no play button, so the player can't wear it`)
				return
			}
			buzz.done()
			ui().say(worn ? 'Back to the classic player' : `Your player wears ${name} now`)
		},
	}
}

function readyDetail(ctx: PanelContext, id: string): PanelView | null {
	const ready = readySkin(id)
	if (!ready) return null
	return panelView(ctx, ready.name, ready.vibe, [
		{ value: 'preview', label: ready.name, art: skinArt(ready.skin), span: [2, 3], off: true, press: () => {} },
		{
			value: 'remix',
			label: 'Remix a copy',
			note: 'Take it apart',
			icon: 'color-wand',
			tone: 'accent',
			span: [2, 2],
			press: () => remix(ready.skin, null, `Remixing ${ready.name}`),
		},
		wearTile(ctx, readyRef(ready.id), ready.name),
	])
}

function savedDetail(ctx: PanelContext, id: string): PanelView | null {
	const entry = ctx.saved.find((s) => s.id === id)
	if (!entry) return null
	const { name } = entry.skin
	return panelView(ctx, name, 'Saved by you', [
		{ value: 'preview', label: name, art: skinArt(entry.skin), span: [2, 3], off: true, press: () => {} },
		{
			value: 'edit',
			label: 'Edit',
			note: ctx.draftId === id ? 'Reload the saved one' : 'Saving updates it',
			icon: 'pencil',
			tone: 'accent',
			span: [2, 1],
			press: () => remix(entry.skin, id, `Editing ${name}`),
		},
		wearTile(ctx, id, name),
		{
			value: 'remix',
			label: 'Copy',
			icon: 'copy',
			span: [1, 1],
			press: () =>
				remix({ ...entry.skin, name: `${name.slice(0, 26)} copy` }, null, `Remixing a copy of ${name}`),
		},
		{
			value: 'delete',
			label: 'Delete',
			icon: 'trash',
			tone: 'danger',
			span: [1, 1],
			press: () =>
				Alert.alert('Delete this skin?', `“${name}” is removed for good.`, [
					{ text: 'Keep it', style: 'cancel' },
					{
						text: 'Delete',
						style: 'destructive',
						onPress: () => {
							useCanvasSkinStore.getState().remove(id)
							ui().back()
						},
					},
				]),
		},
	])
}

const thumbEntry = (ref: SkinRef, value: string, skin: CanvasSkin, ctx: PanelContext): Entry =>
	drill(value, skin.name, value, {
		art: skinArt(skin),
		on: ctx.activeRef === ref,
		span: [1, 2],
		drill: false,
	})

/** one or two saved skins are shown large */
const roomy = (entries: Entry[]): Entry[] =>
	entries.length > 2 ? entries : entries.map((e) => ({ ...e, span: [entries.length > 1 ? 2 : 4, 3] }))

export function readyView(ctx: PanelContext): PanelView {
	const [kind, id] = ctx.view.split(':')
	const detail = kind === 'ready' ? readyDetail(ctx, id) : kind === 'saved' ? savedDetail(ctx, id) : null
	if (detail) return detail

	if (ctx.view === 'yours' && ctx.saved.length)
		return panelView(
			ctx,
			'Your skins',
			`${ctx.saved.length} saved`,
			roomy(
				paged(ctx, ctx.saved, 4, (s) => thumbEntry(s.id, `saved:${s.id}`, s.skin, ctx)).map((e) =>
					e.value === 'more' ? { ...e, span: [4, 1] as [number, number] } : e
				)
			)
		)

	const paging = READY_SKINS.length > 4
	const shelf = paged(ctx, READY_SKINS, 4, (r) => thumbEntry(readyRef(r.id), `ready:${r.id}`, r.skin, ctx))
	return panelView(ctx, 'Ready-made', 'Remix one or wear it', [
		...shelf.map((e) => (e.value === 'more' ? { ...e, span: [1, 1] as [number, number] } : e)),
		{
			value: 'yours',
			label: 'Yours',
			note: ctx.saved.length ? `${ctx.saved.length} saved` : 'None yet',
			icon: 'bookmarks',
			span: paging ? [1, 1] : [2, 1],
			off: !ctx.saved.length,
			drill: ctx.saved.length > 0,
			press: () => {
				if (ctx.saved.length) ui().go('yours')
				else ui().say('Skins you save land here')
			},
		},
		{
			value: 'showcase',
			label: 'See them all running',
			icon: 'play-circle',
			tone: 'accent',
			span: [2, 1],
			press: () => ctx.navigate('/skin-showcase'),
		},
	])
}

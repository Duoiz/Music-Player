/** Every part of the skin, front first: pick one, then reorder, hide, lock, copy or delete it. */
import { groupOf } from '../../../canvas/edit'
import type { CanvasLayer, CanvasSkin } from '../../../canvas/types'
import { copyPicked, removePicked, stepPicked, toggleFlag } from '../actions'
import { partsArt } from '../art/thumbs'
import { emit } from '../guide'
import { describe, type Picked } from '../selection'
import { useStudioUi, type Selection } from '../ui'
import { paged, panelView, type Entry, type PanelContext, type PanelView } from './common'

const ui = () => useStudioUi.getState()

/** a picture of some parts on their own, hidden ones included */
const picture = (layers: Partial<CanvasLayer>[]) => partsArt(layers.map((l) => ({ ...l, hide: false })))

/** groups and loose layers, the one in front first */
function entriesOf(skin: CanvasSkin): Selection[] {
	const seen = new Set<string>()
	const out: Selection[] = []
	for (let i = skin.layers.length - 1; i >= 0; i--) {
		const { id, group } = skin.layers[i]
		const key = group || id
		if (!id || !key || seen.has(key)) continue
		seen.add(key)
		out.push({ anchor: id, whole: groupOf(skin, id).length > 1 })
	}
	return out
}

function listEntry(skin: CanvasSkin, selection: Selection, picked: Picked | null): Entry | null {
	const part = describe(skin, selection)
	if (!part) return null
	const hidden = part.layers.every((l) => l.hide)
	const locked = part.layers.some((l) => l.lock)
	const flags = [
		part.whole ? `${part.ids.length} pieces` : '',
		hidden ? 'Hidden' : '',
		locked ? 'Locked' : '',
	].filter(Boolean)
	return {
		// two parts may share a name, so the tile goes by the layer
		value: `part:${selection.anchor}`,
		label: part.label,
		note: flags.join(' · '),
		art: hidden || locked ? undefined : picture(part.layers),
		icon: hidden ? 'eye-off' : 'lock-closed',
		on: !!picked && picked.ids.length === part.ids.length && part.ids.every((id) => picked.ids.includes(id)),
		press: () => {
			ui().select(selection)
			emit({ type: 'select', group: part.group, name: part.name })
		},
	}
}

function list(ctx: PanelContext, title: string, subtitle: string, items: Selection[], lead: Entry[]): PanelView {
	const entries = paged(ctx, items, 7 - lead.length, (s) => {
		const entry = listEntry(ctx.skin, s, ctx.picked)
		return entry ?? { value: s.anchor, label: 'Part', press: () => {} }
	})
	return panelView(ctx, title, subtitle, [...lead, ...entries])
}

export function layersView(ctx: PanelContext): PanelView {
	const { skin, picked, view } = ctx
	const all: Entry = {
		value: 'all',
		label: 'All parts',
		icon: 'layers',
		press: () => {
			ui().select(null)
		},
	}

	if (!skin.layers.length)
		return panelView(ctx, 'Layers', 'Empty', [
			{
				value: 'empty',
				label: 'No parts yet',
				note: 'Add one',
				icon: 'add-circle',
				span: [4, 2],
				press: () => ui().openPanel('add'),
			},
		])

	// the pieces of the picked group
	if (view === 'pieces' && picked?.group) {
		const pieces = groupOf(skin, picked.anchor.id)
			.reverse()
			.map((anchor): Selection => ({ anchor, whole: false }))
		return list(ctx, picked.group, `${pieces.length} pieces, front first`, pieces, [all])
	}

	if (!picked || view === 'list')
		return list(ctx, 'Layers', `${skin.layers.length} parts, front first`, entriesOf(skin), [])

	const hidden = picked.layers.some((l) => l.hide)
	const locked = picked.layers.some((l) => l.lock)
	const grouped = groupOf(skin, picked.anchor.id).length > 1
	return panelView(ctx, picked.label, picked.whole ? `${picked.ids.length} pieces` : 'One part', [
		{
			value: 'card',
			label: 'All parts',
			art: picture(picked.layers),
			icon: 'layers',
			drill: true,
			span: [2, 2],
			press: () => ui().go('list'),
		},
		{ value: 'forward', label: 'Forward', icon: 'arrow-up', span: [1, 1], press: () => stepPicked(1) },
		{ value: 'backward', label: 'Back', icon: 'arrow-down', span: [1, 1], press: () => stepPicked(-1) },
		{
			value: 'hide',
			label: hidden ? 'Show' : 'Hide',
			icon: hidden ? 'eye-off' : 'eye',
			on: hidden,
			span: [1, 1],
			press: () => toggleFlag('hide'),
		},
		{
			value: 'lock',
			label: locked ? 'Unlock' : 'Lock',
			icon: locked ? 'lock-closed' : 'lock-open',
			on: locked,
			span: [1, 1],
			press: () => toggleFlag('lock'),
		},
		{ value: 'copy', label: 'Copy', icon: 'copy', span: [2, 1], press: copyPicked },
		{ value: 'delete', label: 'Delete', icon: 'trash', tone: 'danger', span: [2, 1], press: removePicked },
		...(grouped
			? [
					picked.whole
						? ({
								value: 'pieces',
								label: 'Pick one piece',
								icon: 'grid',
								drill: true,
								span: [4, 1],
								press: () => ui().go('pieces'),
							} satisfies Entry)
						: ({
								value: 'group',
								label: 'Whole group',
								icon: 'albums',
								span: [4, 1],
								press: () => ui().select({ anchor: picked.anchor.id, whole: true }),
							} satisfies Entry),
				]
			: []),
	])
}

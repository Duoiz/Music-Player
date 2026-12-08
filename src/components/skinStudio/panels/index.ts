/** Which view each bubble's panel shows. */
import type { PanelId } from '../ui'
import { addView } from './add'
import type { PanelContext, PanelView } from './common'
import { layersView } from './layers'
import { motionView } from './motion'
import { paintView } from './paint'
import { readyView } from './ready'
import { saveView } from './save'
import { shapeView } from './shape'

export const PANELS: Record<PanelId, (ctx: PanelContext) => PanelView> = {
	ready: readyView,
	add: addView,
	paint: paintView,
	shape: shapeView,
	motion: motionView,
	layers: layersView,
	save: saveView,
}

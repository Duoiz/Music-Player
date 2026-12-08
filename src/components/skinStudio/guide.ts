/** The Studio's side of the walkthrough contract in src/stores/guideStore.ts. */
import { guideAllows, useGuideStore, type BubbleId, type StudioEvent } from '../../stores/guideStore'

export const tileId = (bubble: BubbleId, value: string) => `tile:${bubble}:${value}`

export const emit = (event: StudioEvent) => useGuideStore.getState().emit(event)

/** a part may be touched when the whole canvas may, or when it is named itself */
export const partAllowed = (group: string, name: string) =>
	guideAllows('canvas') || (!!group && guideAllows(`part:${group}`)) || guideAllows(`part:${name}`)

export { guideAllows }

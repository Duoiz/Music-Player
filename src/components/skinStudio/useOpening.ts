/**
 * What the Studio opens with: the skin asked for by `remix`, else the draft in
 * progress, else the worn skin, else a ready one. During the walkthrough it
 * leaves the draft to the walkthrough.
 */
import { useEffect, useRef, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { BLANK_SKIN, readySkin } from '../../canvas/library'
import { findSkin, useCanvasSkinStore } from '../../stores/canvasSkinStore'
import { openSkin } from './actions'
import { useStudioUi } from './ui'

/** true once saved skins have been read from the phone */
function useHydrated() {
	const [ready, setReady] = useState(() => useCanvasSkinStore.persist.hasHydrated())
	useEffect(() => {
		const stop = useCanvasSkinStore.persist.onFinishHydration(() => setReady(true))
		if (useCanvasSkinStore.persist.hasHydrated()) setReady(true)
		return stop
	}, [])
	return ready
}

function resume() {
	const { draft, saved, activeRef, open } = useCanvasSkinStore.getState()
	if (draft) return
	const worn = findSkin(saved, activeRef)
	// saving a worn skin of your own updates it; a ready one is only ever copied
	if (worn) open(worn, saved.some((s) => s.id === activeRef) ? activeRef : null)
	else open(readySkin('hifi')?.skin ?? BLANK_SKIN)
}

export function useOpening(): boolean {
	const hydrated = useHydrated()
	const router = useRouter()
	const { remix } = useLocalSearchParams<{ remix?: string }>()
	/** the request already dealt with */
	const handled = useRef<string | null>(null)

	useEffect(() => {
		const asked = remix ?? ''
		if (!hydrated || handled.current === asked) return
		const first = handled.current === null
		handled.current = asked
		const store = useCanvasSkinStore.getState()
		if (!store.tutorialDone) return

		if (asked) {
			// spent, so asking for the same skin again later works
			router.setParams({ remix: '' })
			const id = asked.replace(/^ready:/, '')
			const found = readySkin(id)?.skin ?? findSkin(store.saved, id)
			// whatever happens to the question below, there is something on screen
			resume()
			if (found) {
				openSkin(found, null, () => useStudioUi.getState().say(`Remixing ${found.name}`))
				return
			}
			useStudioUi.getState().say('That skin is gone, so here is your draft')
		} else if (first) resume()
	}, [hydrated, remix, router])

	return hydrated
}

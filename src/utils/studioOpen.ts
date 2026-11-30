/** What the Studio should put on the bench when it opens. Pure. */
export type StudioStart =
	/** carry on with the draft */
	| 'resume'
	/** start from the theme asked for, or the one in use */
	| 'fresh'
	/** unsaved work is in the way: let the listener choose */
	| 'ask'

export function planStudioStart(state: {
	hasDraft: boolean
	changed: boolean
	/** the draft was being tried on around the app */
	trying: boolean
	/** a particular theme was asked for */
	asked: boolean
	/** and the draft already comes from it */
	sameSource: boolean
}): StudioStart {
	if (!state.hasDraft) return 'fresh'
	// opened without a theme in mind: only work worth keeping is worth resuming
	if (!state.asked) return state.changed || state.trying ? 'resume' : 'fresh'
	if (!state.changed) return 'fresh'
	return state.sameSource ? 'resume' : 'ask'
}

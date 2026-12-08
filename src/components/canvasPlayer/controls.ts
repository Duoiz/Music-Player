/**
 * What the buttons and sliders on a layered skin do. Shared by the real player
 * and the Studio's test drive.
 */
import { layerBoxes, type Hit } from '../../canvas/hit'
import type { ActionName, CanvasSkin } from '../../canvas/types'
import { usePlayerStore } from '../../stores/playerStore'
import type { RepeatMode } from '../../types'

const REPEAT_ORDER: RepeatMode[] = ['off', 'all', 'one']

/** how far a finger travels, in design units, to turn a knob from silent to full */
const KNOB_SWEEP = 160

/**
 * A round volume part is turned rather than slid, because where it is touched
 * says nothing about loudness. Judged on all the volume pieces grouped with it.
 */
export function isKnob(skin: CanvasSkin, hit: Hit): boolean {
	if (hit.layer.action !== 'volume') return false
	const { group, id } = hit.layer
	const pieces = skin.layers.filter(
		(l) => l.action === 'volume' && !l.hide && (group ? l.group === group : l.id === id)
	)
	const boxes = pieces.map((l) => layerBoxes(l)[0])
	const width = Math.max(...boxes.map((b) => b.x + b.w / 2)) - Math.min(...boxes.map((b) => b.x - b.w / 2))
	const height = Math.max(...boxes.map((b) => b.y + b.h / 2)) - Math.min(...boxes.map((b) => b.y - b.h / 2))
	return width <= height * 1.4 && height <= width * 1.4
}

/** the knob's value after dragging dx, dy from where it was: up or right is louder */
export const turnedValue = (start: number, dx: number, dy: number) =>
	Math.max(0, Math.min(1, start + (dx - dy) / KNOB_SWEEP))

/** value is 0 to 1 and only matters for seek and volume */
export function runControl(action: ActionName, value: number, close: () => void) {
	const player = usePlayerStore.getState()
	const clamped = Math.max(0, Math.min(1, value))
	switch (action) {
		case 'play':
			if (player.isPlaying) player.pause()
			else if (player.currentTrack) player.resume()
			break
		case 'next':
			player.next()
			break
		case 'prev':
			player.previous()
			break
		case 'seek':
			if (player.duration > 0) player.seekTo(clamped * player.duration)
			break
		case 'volume':
			player.setVolume(clamped)
			break
		case 'shuffle':
			player.toggleShuffle()
			break
		case 'repeat':
			player.setRepeatMode(REPEAT_ORDER[(REPEAT_ORDER.indexOf(player.repeatMode) + 1) % REPEAT_ORDER.length])
			break
		case 'themes':
			close()
			break
		default:
			break
	}
}

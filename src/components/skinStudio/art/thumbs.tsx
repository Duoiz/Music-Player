/** Tile pictures of a whole skin, or of a few parts framed close. */
import React from 'react'
import type { CanvasLayer, CanvasSkin } from '../../../canvas/types'
import { areaOf } from '../selection'
import { SkinThumb } from './SkinThumb'

export const skinArt = (skin: CanvasSkin) =>
	function wholeSkin(width: number, height: number) {
		return <SkinThumb layers={skin.layers} bg={skin.bg} width={width} height={height} />
	}

export const partsArt = (layers: Partial<CanvasLayer>[]) =>
	function someParts(width: number, height: number) {
		const area = areaOf(layers)
		if (!area) return null
		return (
			<SkinThumb
				layers={layers}
				width={width}
				height={height}
				frame={{ ...area, w: area.w * 1.12, h: area.h * 1.12 }}
			/>
		)
	}

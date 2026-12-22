import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

interface PointerReorderOptions {
	/** 滚动容器，行元素需带 data-drag-row 属性且等高 */
	listRef: RefObject<HTMLElement | null>
	onReorder: (fromIndex: number, toIndex: number) => void
}

interface DragState {
	from: number
	to: number
	startY: number
	lastY: number
	scrollStart: number
	pitch: number
	rows: HTMLElement[]
	raf: number
}

/**
 * 长列表拖拽排序（全部音乐 789 首）：不用 motion Reorder 的全量 layout 动画，
 * 拖动中不触发任何 React 状态更新，只用 transform 移动被拖行与让位行，
 * 松手时才通过 onReorder 提交一次顺序，iPad Safari 上也能跟手。
 */
export function usePointerReorder({ listRef, onReorder }: PointerReorderOptions) {
	const dragRef = useRef<DragState | null>(null)
	const onReorderRef = useRef(onReorder)
	onReorderRef.current = onReorder

	const applyDrag = useCallback((clientY: number) => {
		const drag = dragRef.current
		const list = listRef.current
		if (!drag || !list) return
		const dy = clientY - drag.startY + (list.scrollTop - drag.scrollStart)
		const row = drag.rows[drag.from]
		row.style.transform = `translate3d(0, ${dy}px, 0) scale(1.01)`
		const to = Math.max(0, Math.min(drag.rows.length - 1, drag.from + Math.round(dy / drag.pitch)))
		if (to === drag.to) return
		const prev = drag.to
		drag.to = to
		// 只更新让位范围内的行，其余行不动
		const lo = Math.min(drag.from, prev, to)
		const hi = Math.max(drag.from, prev, to)
		for (let i = lo; i <= hi; i++) {
			if (i === drag.from) continue
			const shift = drag.from < i && i <= to ? -drag.pitch : to <= i && i < drag.from ? drag.pitch : 0
			const el = drag.rows[i]
			el.style.transition = 'transform 180ms ease'
			el.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : ''
		}
	}, [listRef])

	const endDrag = useCallback((commit: boolean) => {
		const drag = dragRef.current
		if (!drag) return
		dragRef.current = null
		cancelAnimationFrame(drag.raf)
		window.removeEventListener('pointermove', onMove)
		window.removeEventListener('pointerup', onUp)
		window.removeEventListener('pointercancel', onCancel)
		const lo = Math.min(drag.from, drag.to)
		const hi = Math.max(drag.from, drag.to)
		for (let i = lo; i <= hi; i++) {
			const el = drag.rows[i]
			el.style.transform = ''
			el.style.transition = ''
			el.style.zIndex = ''
			el.style.boxShadow = ''
			el.style.willChange = ''
		}
		if (commit && drag.to !== drag.from) onReorderRef.current(drag.from, drag.to)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])

	const onMove = useCallback((e: PointerEvent) => {
		const drag = dragRef.current
		if (!drag) return
		drag.lastY = e.clientY
		applyDrag(e.clientY)
	}, [applyDrag])
	const onUp = useCallback(() => endDrag(true), [endDrag])
	const onCancel = useCallback(() => endDrag(false), [endDrag])

	// 组件卸载时若还在拖，清理监听
	useEffect(() => () => endDrag(false), [endDrag])

	const startDrag = useCallback((e: ReactPointerEvent, index: number) => {
		const list = listRef.current
		if (!list || dragRef.current) return
		if (e.pointerType === 'mouse' && e.button !== 0) return
		const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-drag-row]'))
		const row = rows[index]
		if (!row) return
		e.preventDefault()
		const pitch = rows.length > 1 ? rows[1].offsetTop - rows[0].offsetTop : row.offsetHeight
		const drag: DragState = {
			from: index,
			to: index,
			startY: e.clientY,
			lastY: e.clientY,
			scrollStart: list.scrollTop,
			pitch: pitch > 0 ? pitch : row.offsetHeight,
			rows,
			raf: 0,
		}
		dragRef.current = drag
		row.style.transition = 'none'
		row.style.zIndex = '20'
		row.style.boxShadow = '0 10px 28px rgba(0, 0, 0, 0.35)'
		row.style.willChange = 'transform'
		window.addEventListener('pointermove', onMove, { passive: true })
		window.addEventListener('pointerup', onUp)
		window.addEventListener('pointercancel', onCancel)
		// 拖到列表边缘自动滚动，方便跨长距离
		const tick = () => {
			if (dragRef.current !== drag) return
			const rect = list.getBoundingClientRect()
			const edge = 56
			let delta = 0
			if (drag.lastY < rect.top + edge) delta = -Math.ceil((rect.top + edge - drag.lastY) / 4)
			else if (drag.lastY > rect.bottom - edge) delta = Math.ceil((drag.lastY - (rect.bottom - edge)) / 4)
			if (delta !== 0) {
				list.scrollTop += delta
				applyDrag(drag.lastY)
			}
			drag.raf = requestAnimationFrame(tick)
		}
		drag.raf = requestAnimationFrame(tick)
	}, [listRef, onMove, onUp, onCancel, applyDrag])

	return startDrag
}

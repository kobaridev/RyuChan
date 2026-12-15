import { CoverSection } from './sections/cover-section'
import { MetaSection } from './sections/meta-section'
import { ImagesSection } from './sections/images-section'
import { ANIMATION_DELAY, INIT_DELAY } from '@/consts'
import type { ReactNode } from 'react'

type WriteSidebarProps = {
	categories?: string[]
}

// 可折叠面板（参考 YYsuni 2025-blog 编辑器侧栏）
function Panel({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
	return (
		<details open={defaultOpen} className='group rounded-[28px] border border-base-200 bg-base-100/80 shadow-sm backdrop-blur-sm'>
			<summary className='flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden'>
				{title}
				<span className='opacity-50 transition-transform group-open:rotate-180'>⌄</span>
			</summary>
			<div className='px-2 pb-2'>{children}</div>
		</details>
	)
}

export function WriteSidebar({ categories = [] }: WriteSidebarProps) {
	return (
		<div className='w-full max-w-[320px] space-y-4'>
			<Panel title='封面' defaultOpen>
				<CoverSection delay={INIT_DELAY + ANIMATION_DELAY * 0} />
			</Panel>
			<Panel title='文章设置'>
				<MetaSection delay={INIT_DELAY + ANIMATION_DELAY * 1} categories={categories} />
			</Panel>
			<Panel title='图片'>
				<ImagesSection delay={INIT_DELAY + ANIMATION_DELAY * 2} />
			</Panel>
		</div>
	)
}

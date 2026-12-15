import { motion } from 'motion/react'
import { useWriteStore } from '../stores/write-store'
import { INIT_DELAY } from '@/consts'
import { useRef, useState } from 'react'
import {
	Undo2, Redo2, Heading1, Heading2, Heading3, Heading4,
	Bold, Italic, Strikethrough, Code, Link,
	List, ListOrdered, Quote, SquareCode, Minus, Table, Blocks, ChevronDown
} from 'lucide-react'

const defaultText = 'text'

export function WriteEditor() {
	const { form, updateForm, addFiles } = useWriteStore()
	const textareaRef = useRef<HTMLTextAreaElement>(null)

	const insertText = (text: string) => {
		const textarea = textareaRef.current
		if (!textarea) return

		textarea.focus()
		const { selectionStart, selectionEnd } = textarea
		textarea.setRangeText(text, selectionStart, selectionEnd, 'end')
		updateForm({ md: textarea.value })
		setTimeout(() => {
			textarea.setSelectionRange(selectionStart + text.length, selectionStart + text.length)
			textarea.focus()
		}, 0)
	}

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		const textarea = textareaRef.current
		if (!textarea) return

		const { selectionStart, selectionEnd, value } = textarea
		const selectedText = value.substring(selectionStart, selectionEnd)

		// Ctrl/Cmd + B: Toggle Bold
		if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
			e.preventDefault()
			const before = value.substring(0, selectionStart)
			const after = value.substring(selectionEnd)

			// Check if already bold
			const isBold = before.endsWith('**') && after.startsWith('**')

			if (isBold && selectedText) {
				// Remove bold - select including markers and replace
				textarea.setSelectionRange(selectionStart - 2, selectionEnd + 2)
				insertText(selectedText)
			} else {
				// Add bold
				const text = selectedText || defaultText
				insertText(`**${text}**`)
				if (!selectedText) {
					setTimeout(() => {
						textarea.setSelectionRange(selectionStart + 2, selectionStart + 2 + defaultText.length)
					}, 0)
				}
			}
			return
		}

		// Ctrl/Cmd + I: Toggle Italic
		if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
			e.preventDefault()
			const before = value.substring(0, selectionStart)
			const after = value.substring(selectionEnd)

			// Check if already italic
			const isItalic = before.endsWith('*') && after.startsWith('*') && !(before.endsWith('**') && after.startsWith('**'))

			if (isItalic && selectedText) {
				// Remove italic and replace
				textarea.setSelectionRange(selectionStart - 1, selectionEnd + 1)
				insertText(selectedText)
			} else {
				// Add italic
				const text = selectedText || defaultText
				insertText(`*${text}*`)
				if (!selectedText) {
					// Select the default text
					setTimeout(() => {
						textarea.setSelectionRange(selectionStart + 1, selectionStart + 1 + defaultText.length)
					}, 0)
				}
			}
			return
		}

		// Ctrl/Cmd + K: Link
		if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
			e.preventDefault()
			const text = selectedText || defaultText
			insertText(`[${text}](url)`)
			// Select 'url' part
			setTimeout(() => {
				const urlStart = selectionStart + text.length + 3
				textarea.setSelectionRange(urlStart, urlStart + 3)
			}, 0)
			return
		}

		// Tab: Indent
		if (e.key === 'Tab' && !e.shiftKey) {
			e.preventDefault()
			insertText('\t')
			return
		}

		// Shift + Tab: Outdent
		if (e.key === 'Tab' && e.shiftKey) {
			e.preventDefault()
			const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
			const line = value.substring(lineStart, value.indexOf('\n', selectionStart))

			if (line.startsWith('\t')) {
				textarea.setSelectionRange(lineStart, lineStart + 1)
				insertText('')
			} else if (line.startsWith('  ')) {
				textarea.setSelectionRange(lineStart, lineStart + 2)
				insertText('')
			}
			return
		}
	}

	const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
		const items = e.clipboardData.items
		if (!items) return

		const imageFiles: File[] = []
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			if (item.type.startsWith('image/')) {
				const file = item.getAsFile()
				if (file) {
					imageFiles.push(file)
				}
			}
		}

		if (imageFiles.length > 0) {
			e.preventDefault()

			const resultImages = await addFiles(imageFiles).catch(() => [])

			if (resultImages && resultImages.length > 0) {
				// 为所有处理后的图片（包括新添加和已存在的）生成 markdown
				const markdowns = resultImages.map(item => (item.type === 'url' ? `![](${item.url})` : `![](local-image:${item.id})`)).join('\n')
				insertText(markdowns)
			}
		}
	}


	// 格式工具栏（参考 YYsuni 2025-blog 编辑器）
	const wrapSelection = (before: string, after = before, placeholder = '文本') => {
		const textarea = textareaRef.current
		if (!textarea) return
		const { selectionStart, selectionEnd, value } = textarea
		const selected = value.substring(selectionStart, selectionEnd) || placeholder
		insertText(`${before}${selected}${after}`)
		setTimeout(() => {
			textarea.setSelectionRange(selectionStart + before.length, selectionStart + before.length + selected.length)
			textarea.focus()
		}, 0)
	}

	const linePrefix = (prefix: string) => {
		const textarea = textareaRef.current
		if (!textarea) return
		const { selectionStart, value } = textarea
		const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
		textarea.setSelectionRange(lineStart, lineStart)
		insertText(prefix)
	}


	// 全部 MDX 组件模板（发布时自动注入 import，编辑框内不写 import）
	const mdxComponents: { name: string; label: string; template: string }[] = [
		{ name: 'Info', label: '信息提示', template: '\n<Info>提示内容</Info>\n' },
		{ name: 'Warning', label: '警告提示', template: '\n<Warning>警告内容</Warning>\n' },
		{ name: 'Success', label: '成功提示', template: '\n<Success>成功内容</Success>\n' },
		{ name: 'Error', label: '错误提示', template: '\n<Error>错误内容</Error>\n' },
		{ name: 'Collapse', label: '折叠框', template: '\n<Collapse title="展开查看">\n隐藏内容\n</Collapse>\n' },
		{ name: 'TocCollapse', label: '目录折叠', template: '\n<TocCollapse headings={[]} title="目录" />\n' },
		{ name: 'Kbd', label: '键盘按键', template: '<Kbd>Ctrl</Kbd>' },
		{ name: 'Diff', label: '图片对比', template: '\n<Diff l="/image/before.webp" r="/image/after.webp" />\n' },
		{ name: 'LinkCard', label: '链接卡片', template: '\n<LinkCard title="标题" desc="简介" url="https://example.com" />\n' },
		{ name: 'FeatureCard', label: '特性卡片', template: '\n<FeatureCard title="标题" description="简介" icon="lucide:sparkles" />\n' },
		{ name: 'FriendCard', label: '友链卡片', template: '\n<FriendCard name="名字" avatar="https://example.com/avatar.png" description="简介" url="https://example.com" />\n' },
		{ name: 'NavigationCard', label: '导航卡片', template: '\n<NavigationCard name="名字" avatar="https://example.com/avatar.png" description="简介" url="https://example.com" category="分类" />\n' },
		{ name: 'ProjectCard', label: '项目卡片', template: '\n<ProjectCard name="项目名" avatar="https://example.com/avatar.png" description="简介" url="https://example.com" />\n' },
		{ name: 'RepositoryCard', label: '仓库卡片', template: '\n<RepositoryCard repo="username/repo" />\n' },
		{ name: 'Showcase', label: '展示链接', template: '\n<Showcase name="名称" url="https://example.com" />\n' },
		{ name: 'GitHubStats', label: 'GitHub 统计', template: '\n<GitHubStats username="kobaridev" />\n' },
		{ name: 'TimeLine', label: '时间线', template: '\n<TimeLine items={[{ year: "2025", event: "事件" }, { year: "2026", event: "事件" }]} />\n' }
	]
	const [componentMenuOpen, setComponentMenuOpen] = useState(false)
	const [componentMenuPos, setComponentMenuPos] = useState({ top: 0, left: 0 })

	const toolbarBtn = 'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/10'
	const divider = <span className='mx-1.5 h-5 w-px shrink-0 bg-black/10 dark:bg-white/10' />
	const iconProps = { size: 18, strokeWidth: 1.8 } as const

	return (
		<motion.div
			initial={{ opacity: 0, scale: 0.8 }}
			animate={{ opacity: 1, scale: 1 }}
			transition={{ delay: INIT_DELAY }}
			className='bg-base-100 flex h-[calc(100vh-190px)] min-h-[560px] w-full max-w-[800px] flex-col rounded-[40px] border border-base-200 p-8 pb-4 shadow-xl'>
			<div className='mb-4 flex shrink-0 flex-col md:flex-row gap-4'>
				<input
					type='text'
					placeholder='标题'
					className='input input-bordered w-full md:flex-1 bg-base-100 focus:input-primary transition-all h-12 p-4 rounded-lg text-base font-medium'
					value={form.title}
					onChange={e => updateForm({ title: e.target.value })}
				/>
				<input
					type='text'
					placeholder='slug（xx-xx）'
					className='input input-bordered w-full md:w-[200px] bg-base-100 focus:input-primary transition-all h-12 p-4 rounded-lg text-base font-medium'
					value={form.slug}
					onChange={e => updateForm({ slug: e.target.value.toLowerCase() })}
				/>
			</div>
			<div className='mb-2 flex shrink-0 flex-nowrap overflow-x-auto items-center gap-0.5 border-b border-base-200 pb-2'>
				<button type='button' title='撤销' aria-label='撤销' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => document.execCommand('undo')}><Undo2 {...iconProps} /></button>
				<button type='button' title='重做' aria-label='重做' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => document.execCommand('redo')}><Redo2 {...iconProps} /></button>
				{divider}
				{[Heading1, Heading2, Heading3, Heading4].map((Icon, i) => (
					<button key={i} type='button' title={`标题 ${i + 1}`} aria-label={`标题 ${i + 1}`} className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => linePrefix('#'.repeat(i + 1) + ' ')}>
						<Icon {...iconProps} />
					</button>
				))}
				{divider}
				<button type='button' title='粗体' aria-label='粗体' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => wrapSelection('**')}><Bold {...iconProps} /></button>
				<button type='button' title='斜体' aria-label='斜体' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => wrapSelection('*')}><Italic {...iconProps} /></button>
				<button type='button' title='删除线' aria-label='删除线' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => wrapSelection('~~')}><Strikethrough {...iconProps} /></button>
				<button type='button' title='行内代码' aria-label='行内代码' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => wrapSelection('`', '`', 'code')}><Code {...iconProps} /></button>
				<button type='button' title='链接' aria-label='链接' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => wrapSelection('[', '](https://)', '链接文字')}><Link {...iconProps} /></button>
				{divider}
				<button type='button' title='无序列表' aria-label='无序列表' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => linePrefix('- ')}><List {...iconProps} /></button>
				<button type='button' title='有序列表' aria-label='有序列表' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => linePrefix('1. ')}><ListOrdered {...iconProps} /></button>
				<button type='button' title='引用' aria-label='引用' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => linePrefix('> ')}><Quote {...iconProps} /></button>
				<button type='button' title='代码块' aria-label='代码块' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => wrapSelection('```\n', '\n```', 'code')}><SquareCode {...iconProps} /></button>
				<button type='button' title='分隔线' aria-label='分隔线' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => insertText('\n\n---\n\n')}><Minus {...iconProps} /></button>
				<button type='button' title='表格' aria-label='表格' className={toolbarBtn} onMouseDown={e => e.preventDefault()} onClick={() => insertText('\n| 列1 | 列2 |\n| --- | --- |\n| 内容 | 内容 |\n')}><Table {...iconProps} /></button>
				{divider}
				<div className='relative'>
					<button
						type='button'
						title='插入 MDX 组件'
						aria-label='插入 MDX 组件'
						className='flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/10'
						onMouseDown={e => e.preventDefault()}
						onClick={e => {
							const rect = e.currentTarget.getBoundingClientRect()
							setComponentMenuPos({ top: rect.bottom + 6, left: Math.min(rect.left, window.innerWidth - 300) })
							setComponentMenuOpen(open => !open)
						}}>
						<Blocks {...iconProps} />
						组件
						<ChevronDown size={14} strokeWidth={1.8} className={componentMenuOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
					</button>
					{componentMenuOpen && (
						<>
							<div className='fixed inset-0 z-10' onClick={() => setComponentMenuOpen(false)} />
							<div style={{ top: componentMenuPos.top, left: componentMenuPos.left }} className='fixed z-50 grid max-h-[420px] w-72 grid-cols-2 gap-0.5 overflow-y-auto rounded-2xl border border-base-200 bg-base-100 p-2 shadow-xl'>
								{mdxComponents.map(c => (
									<button
										key={c.name}
										type='button'
										className='flex flex-col items-start rounded-xl px-3 py-2 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/10'
										onMouseDown={e => e.preventDefault()}
										onClick={() => {
											insertText(c.template)
											setComponentMenuOpen(false)
										}}>
										<span className='text-sm font-medium'>{c.label}</span>
										<span className='text-xs opacity-50'>&lt;{c.name}&gt;</span>
									</button>
								))}
							</div>
						</>
					)}
				</div>
			</div>
			<textarea
				ref={textareaRef}
				placeholder='用 Markdown 开始写作…（支持粘贴图片）'
				className='w-full flex-1 resize-none overflow-y-auto bg-transparent p-2 text-base leading-relaxed outline-none'
				value={form.md}
				onChange={e => updateForm({ md: e.target.value })}
				onKeyDown={handleKeyDown}
				onPaste={handlePaste}
			/>
		</motion.div>
	)
}

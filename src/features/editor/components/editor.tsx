import { motion } from 'motion/react'
import { useWriteStore } from '../stores/write-store'
import { INIT_DELAY } from '@/consts'
import { useRef } from 'react'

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

	const toolbarBtn = 'btn btn-ghost btn-sm px-2 min-h-8 h-8 font-medium opacity-70 hover:opacity-100 hover:bg-base-200 rounded-lg'
	const divider = <span className='mx-1 h-5 w-px bg-base-300' />

	return (
		<motion.div
			initial={{ opacity: 0, scale: 0.8 }}
			animate={{ opacity: 1, scale: 1 }}
			transition={{ delay: INIT_DELAY }}
			className='bg-base-100 flex min-h-[800px] w-full max-w-[800px] flex-col rounded-[40px] border border-base-200 p-8 shadow-xl'>
			<div className='mb-4 flex flex-col md:flex-row gap-4'>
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
			<div className='mb-2 flex flex-wrap items-center gap-0.5 border-b border-base-200 pb-2'>
				<button type='button' title='撤销' className={toolbarBtn} onClick={() => document.execCommand('undo')}>↩</button>
				<button type='button' title='重做' className={toolbarBtn} onClick={() => document.execCommand('redo')}>↪</button>
				{divider}
				{[1, 2, 3, 4].map(n => (
					<button key={n} type='button' title={`标题 ${n}`} className={toolbarBtn} onClick={() => linePrefix('#'.repeat(n) + ' ')}>
						H{n}
					</button>
				))}
				{divider}
				<button type='button' title='粗体' className={`${toolbarBtn} font-bold`} onClick={() => wrapSelection('**')}>B</button>
				<button type='button' title='斜体' className={`${toolbarBtn} italic`} onClick={() => wrapSelection('*')}>I</button>
				<button type='button' title='删除线' className={`${toolbarBtn} line-through`} onClick={() => wrapSelection('~~')}>S</button>
				<button type='button' title='行内代码' className={toolbarBtn} onClick={() => wrapSelection('`', '`', 'code')}>&lt;/&gt;</button>
				<button type='button' title='链接' className={toolbarBtn} onClick={() => wrapSelection('[', '](https://)', '链接文字')}>🔗</button>
				{divider}
				<button type='button' title='无序列表' className={toolbarBtn} onClick={() => linePrefix('- ')}>☰</button>
				<button type='button' title='有序列表' className={toolbarBtn} onClick={() => linePrefix('1. ')}>☷</button>
				<button type='button' title='引用' className={toolbarBtn} onClick={() => linePrefix('> ')}>❝</button>
				<button type='button' title='代码块' className={toolbarBtn} onClick={() => wrapSelection('```\n', '\n```', 'code')}>⌘</button>
				<button type='button' title='分隔线' className={toolbarBtn} onClick={() => insertText('\n\n---\n\n')}>—</button>
				<button type='button' title='表格' className={toolbarBtn} onClick={() => insertText('\n| 列1 | 列2 |\n| --- | --- |\n| 内容 | 内容 |\n')}>▦</button>
				{divider}
				<button type='button' title='插入提示框（MDX）' className={toolbarBtn} onClick={() => insertText('\n<Info>提示内容</Info>\n')}>Info</button>
				<button type='button' title='插入折叠框（MDX）' className={toolbarBtn} onClick={() => insertText('\n<Collapse title="展开查看">\n隐藏内容\n</Collapse>\n')}>折叠</button>
			</div>
			<textarea
				ref={textareaRef}
				placeholder='用 Markdown 开始写作…（支持粘贴图片）'
				className='h-[650px] w-full flex-1 resize-none bg-transparent p-2 text-base leading-relaxed outline-none'
				value={form.md}
				onChange={e => updateForm({ md: e.target.value })}
				onKeyDown={handleKeyDown}
				onPaste={handlePaste}
			/>
		</motion.div>
	)
}

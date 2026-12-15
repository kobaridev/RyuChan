'use client'

import { useWriteStore } from './stores/write-store'
import { usePreviewStore } from './stores/preview-store'
import { WriteEditor } from './components/editor'
import { WriteSidebar } from './components/sidebar'
import { WriteActions } from './components/actions'
import { WritePreview } from './components/preview'
import { useEffect, useState } from 'react'
import { Toaster } from 'sonner'
import { useLoadBlog } from './hooks/use-load-blog'

type WritePageProps = {
    categories?: string[]
}

export default function WritePage({ categories = [] }: WritePageProps) {
    const { form, cover, reset, loading } = useWriteStore()
    const { isPreview, closePreview } = usePreviewStore()
    const [slug, setSlug] = useState<string | null>(null)

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const s = params.get('slug')
        if (s) {
            setSlug(s)
        } else {
            reset()
        }
    }, [])

    useLoadBlog(slug || undefined)

    const coverPreviewUrl = cover ? (cover.type === 'url' ? cover.url : cover.previewUrl) : null

    return (
        <>
            <Toaster
                position="top-left"
                offset={{ top: 150, left: 72 }}
                toastOptions={{
                    className: 'rounded-full border border-base-200 bg-base-100/90 shadow-lg backdrop-blur-md',
                    style: {
                        fontSize: '0.85rem',
                        padding: '8px 16px',
                        width: 'fit-content',
                        maxWidth: 'min(420px, calc(100vw - 48px))',
                        borderRadius: '999px',
                    },
                    classNames: {
                        title: 'text-sm font-medium',
                        description: 'text-xs opacity-60',
                        error: 'text-error',
                        success: 'text-success',
                    },
                    duration: 4000,
                    closeButton: false,
                }}
            />
            {isPreview ? (
                <WritePreview form={form} coverPreviewUrl={coverPreviewUrl} onClose={closePreview} slug={slug || undefined} />
            ) : (
                <>
                    <WriteActions />
                    {loading && slug ? (
                        <div className='flex flex-col md:flex-row h-full justify-center gap-6 px-4 md:px-6 pt-2 pb-12 animate-pulse' aria-label='正在加载文章'>
                            <div className='flex-1 max-w-3xl space-y-4 rounded-3xl bg-base-100 p-6 shadow-sm'>
                                <div className='h-10 w-2/3 rounded-xl bg-base-200' />
                                <div className='h-4 w-1/3 rounded-lg bg-base-200' />
                                <div className='space-y-3 pt-4'>
                                    {[...Array(8)].map((_, i) => (
                                        <div key={i} className='h-4 rounded-lg bg-base-200' style={{ width: `${92 - (i % 4) * 14}%` }} />
                                    ))}
                                </div>
                                <p className='pt-2 text-sm opacity-50'>正在加载文章…</p>
                            </div>
                            <div className='w-full md:w-80 space-y-4'>
                                <div className='h-44 rounded-3xl bg-base-100 shadow-sm' />
                                <div className='h-64 rounded-3xl bg-base-100 shadow-sm' />
                            </div>
                        </div>
                    ) : (
                        <div className='flex flex-col md:flex-row h-full justify-center gap-6 px-4 md:px-6 pt-2 pb-12'>
                            <WriteEditor />
                            <WriteSidebar categories={categories} />
                        </div>
                    )}
                </>
            )}
        </>
    )
}

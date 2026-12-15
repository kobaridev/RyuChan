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
                richColors
                position="top-left"
                offset={{ top: 148, left: 24 }}
                toastOptions={{
                    className: 'shadow-xl rounded-2xl border-2 border-primary/20 backdrop-blur-sm',
                    style: {
                        fontSize: '0.85rem',
                        padding: '8px 14px',
                        zIndex: '999999',
                        borderRadius: '12px',
                        boxShadow: '0 10px 40px rgba(0, 0, 0, 0.15)',
                        transition: 'all 0.3s ease-in-out',
                    },
                    classNames: {
                        title: 'text-sm font-semibold tracking-tight',
                        description: 'text-xs font-medium opacity-90',
                        error: 'bg-error/95 text-error-content border-error/30',
                        success: 'bg-success/95 text-success-content border-success/30',
                        warning: 'bg-warning/95 text-warning-content border-warning/30',
                        info: 'bg-info/95 text-info-content border-info/30',
                    },
                    duration: 5000,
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

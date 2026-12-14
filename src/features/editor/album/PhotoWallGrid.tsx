'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Fancybox } from '@fancyapps/ui'
import '@fancyapps/ui/dist/fancybox/fancybox.css'
import { Camera, ImageOff, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAlbumStore } from '@/stores/album-store'
import type { AlbumItem, Photo } from '@/data/albums'

interface Props {
  initialAlbum: AlbumItem | null
  event?: string
}

const VARIANT_RATIO: Record<string, string> = {
  '1x1': '1 / 1',
  '4x3': '4 / 3',
  '4x5': '4 / 5',
  '9x16': '9 / 16',
}

// 为 <img> 提供 width/height 属性，确保浏览器在懒加载前就能预留正确的盒子空间
const VARIANT_DIMENSIONS: Record<string, { w: number; h: number }> = {
  '1x1': { w: 400, h: 400 },
  '4x3': { w: 400, h: 300 },
  '4x5': { w: 400, h: 500 },
  '9x16': { w: 360, h: 640 },
}

function PhotoImage({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const [error, setError] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const dims = VARIANT_DIMENSIONS[photo.variant] || VARIANT_DIMENSIONS['1x1']

  if (error) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-base-200 text-base-content/20 p-4">
        <ImageOff className="w-10 h-10 mb-2 opacity-40" />
        <p className="text-xs text-center opacity-40">图片加载失败</p>
        <p className="text-[10px] text-center opacity-20 mt-1 truncate max-w-full px-2">
          {photo.src}
        </p>
      </div>
    )
  }

  return (
    <>
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-base-200/50 backdrop-blur-[2px] z-10">
          <span className="loading loading-infinity w-10 text-primary/80"></span>
        </div>
      )}
      <a
        href={photo.src}
        onClick={(e) => { e.preventDefault(); onOpen() }}
        className="block w-full h-full"
      >
        <img
          key={attempt}
          src={attempt === 0 ? photo.src : `${photo.src}${photo.src.includes('?') ? '&' : '?'}retry=${attempt}`}
          alt={photo.title || ''}
          width={dims.w}
          height={dims.h}
          className={`w-full h-full object-cover transform group-hover:scale-105 transition-all duration-500 ease-out ${loaded ? 'opacity-100' : 'opacity-0'}`}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            // 图片多时并发请求容易瞬时失败，延迟重试两次再报失败
            if (attempt < 2) {
              setTimeout(() => setAttempt(attempt + 1), 800 * (attempt + 1))
            } else {
              setLoaded(true); setError(true)
            }
          }}
        />
      </a>
    </>
  )
}

export default function PhotoWallGrid({ initialAlbum, event }: Props) {
  const { isEditMode, reorderPhotos } = useAlbumStore()

  const getAlbumIdFromURL = (): string => {
    if (typeof window === 'undefined') return event || ''
    const params = new URLSearchParams(window.location.search)
    return params.get('id') || event || ''
  }

  const albumId = initialAlbum?.id || getAlbumIdFromURL()

  const getAlbumFromStore = useCallback((): AlbumItem | undefined => {
    if (!albumId) return undefined
    return useAlbumStore.getState().albums.find((a) => a.id === albumId)
  }, [albumId])

  const getPhotosFromStore = useCallback((): Photo[] => {
    return getAlbumFromStore()?.photos || []
  }, [getAlbumFromStore])

  const [photos, setPhotos] = useState<Photo[]>(() => {
    const storePhotos = getPhotosFromStore()
    if (storePhotos.length > 0) return storePhotos
    return initialAlbum?.photos || []
  })

  const mountedRef = useRef(false)

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      const storePhotos = getPhotosFromStore()
      if (storePhotos.length > 0) {
        setPhotos(storePhotos)
      }
    }
    
    // Function to update document and page title from store
    const syncPageInfo = (album: AlbumItem | undefined) => {
      if (!album) return
      document.title = `${album.event} - 照片集`
      const titleEl = document.getElementById("photo-wall-title")
      if (titleEl) titleEl.textContent = `${album.icon || ''} ${album.event}`.trim()
      const descEl = document.getElementById("photo-wall-description")
      if (descEl) descEl.textContent = album.title || ''
    }

    // Sync initially
    syncPageInfo(getAlbumFromStore())

    if (!albumId) return

    const unsub = useAlbumStore.subscribe((state, prevState) => {
      if (state.albums === prevState.albums) return
      const album = state.albums.find((a) => a.id === albumId)
      if (album) {
        setPhotos(album.photos || [])
        syncPageInfo(album)
      }
    })

    return unsub
  }, [albumId, getPhotosFromStore, getAlbumFromStore])

  const [colCount, setColCount] = useState(3)

  useEffect(() => {
    const update = () => {
      const w = window.innerWidth
      if (w >= 1024) setColCount(3)
      else if (w >= 640) setColCount(2)
      else setColCount(1)
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // 灯箱直接喂全部照片数据（不依赖网格挂载了多少），Fancybox 只按需
  // 加载当前及相邻幻灯片，翻页即滚动加载，图片再多也不全量解码
  const openLightbox = useCallback((startIndex: number) => {
    Fancybox.show(
      photos.map((photo) => ({
        src: photo.src,
        thumbSrc: photo.src,
        caption: photo.title || '',
        type: 'image' as const,
      })),
      {
        startIndex,
        Hash: false,
        Toolbar: {
          display: {
            left: ['infobar'],
            middle: [
              'zoomIn',
              'zoomOut',
              'toggle1to1',
              'rotateCCW',
              'rotateCW',
              'flipX',
              'flipY',
            ],
            right: ['slideshow', 'thumbs', 'close'],
          },
        },
      } as any
    )
  }, [photos])

  useEffect(() => {
    return () => { Fancybox.destroy() }
  }, [])

  // 增量渲染：图片再多也只挂载靠近视口的一部分，避免全量 DOM + 原图
  // 解码把内存打爆（移动端崩溃主因）
  const PAGE_SIZE = 24
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  useEffect(() => { setVisibleCount(PAGE_SIZE) }, [albumId])
  const sentinelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || visibleCount >= photos.length) return
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setVisibleCount((c) => Math.min(c + PAGE_SIZE, photos.length))
      }
    }, { rootMargin: '800px' })
    io.observe(el)
    return () => io.disconnect()
  }, [visibleCount, photos.length])

  const visiblePhotos = photos.slice(0, visibleCount)
  const cols: Photo[][] = Array.from({ length: colCount }, () => [])
  visiblePhotos.forEach((photo, i) => {
    cols[i % colCount].push(photo)
  })

  return (
    <div>
      {photos.length === 0 ? (
        <div className="text-center py-16">
          <Camera className="w-16 h-16 mx-auto mb-3 text-base-content/20" />
          <p className="text-lg text-base-content/30">暂无照片</p>
          {isEditMode && (
            <p className="text-sm text-base-content/30 mt-1">
              返回相册管理面板添加照片
            </p>
          )}
        </div>
      ) : (
        <div id="photo-wall-grid" className="flex gap-4 items-start">
          {cols.map((colPhotos, colIdx) => (
            <div key={colIdx} className="flex-1 min-w-0 flex flex-col gap-4">
              {colPhotos.map((photo, row) => {
                const idx = colIdx + row * colCount
                return (
                  <div
                    key={`${photo.src}-${idx}`}
                    className="w-full bg-base-100 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border border-base-200 group"
                  >
                    <div
                      className="w-full relative overflow-hidden bg-base-200"
                      style={{ aspectRatio: VARIANT_RATIO[photo.variant] || '1 / 1' }}
                    >
                      <PhotoImage photo={photo} onOpen={() => openLightbox(idx)} />
                    </div>

                    <div className="p-5">
                      <div className="min-h-[88px]">
                        <h3 className="text-xl font-bold mb-2">{photo.title}</h3>
                        {photo.description && (
                          <p className="text-base-content/85 text-base font-medium leading-relaxed">{photo.description}</p>
                        )}
                      </div>

                      {isEditMode && (
                        <div className="flex items-center justify-center gap-3 pt-3">
                          <button
                            onClick={() => idx > 0 && reorderPhotos(albumId, idx, idx - 1)}
                            disabled={idx === 0}
                            className="btn btn-sm btn-primary btn-outline gap-1.5"
                            title="前移"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" /> 前移
                          </button>
                          <span className="text-sm font-semibold text-base-content/40 tabular-nums min-w-[3rem] text-center">
                            {idx + 1} / {photos.length}
                          </span>
                          <button
                            onClick={() => idx < photos.length - 1 && reorderPhotos(albumId, idx, idx + 1)}
                            disabled={idx === photos.length - 1}
                            className="btn btn-sm btn-primary btn-outline gap-1.5"
                            title="后移"
                          >
                            后移 <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {visibleCount < photos.length && (
        <div ref={sentinelRef} className="text-center py-8 text-sm text-base-content/40">
          已显示 {visibleCount} / {photos.length} 张，继续下滑加载…
        </div>
      )}
    </div>
  )
}

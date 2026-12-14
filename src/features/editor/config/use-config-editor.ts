import { useEffect, useState, useRef } from 'react'
import { toast } from 'sonner'
import { getAuthToken } from '@/lib/auth'
import { GITHUB_CONFIG } from '@/consts'
import {
    readTextFileFromRepo,
    putFile,
    toBase64Utf8,
    createBlob,
    createTree,
    createCommit,
    updateRef,
    getRef,
    getCommit,
    type TreeItem
} from '@/lib/github-client'
import yaml from 'js-yaml'
import { useAuthStore } from '../hooks/use-auth'
import { readFileAsText, fileToBase64NoPrefix } from '@/lib/file-utils'
import { SOCIAL_PRESETS } from './constants'

export function useConfigEditor() {
    const [configContent, setConfigContent] = useState('')
    const [lastFetchedContent, setLastFetchedContent] = useState<string | null>(null)
    const [isDirty, setIsDirty] = useState(false)
    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [mode, setMode] = useState<'visual' | 'code'>('visual')
    const [parsedConfig, setParsedConfig] = useState<any>(null)
    const { isAuth, setPrivateKey } = useAuthStore()
    const keyInputRef = useRef<HTMLInputElement>(null)

    // Image upload state
    const [uploadingImage, setUploadingImage] = useState(false)
    const [uploadTarget, setUploadTarget] = useState<string>('')
    const imageInputRef = useRef<HTMLInputElement>(null)
    // 缓存待上传图片 { [targetKey]: { file, previewUrl } }
    const [pendingImages, setPendingImages] = useState<Record<string, { file: File, previewUrl: string }>>({})

    // 歌单选中状态 - 用于歌单连续上下移动
    const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null)

    // music.json 相关状态
    const [musicData, setMusicData] = useState<any>(null)
    const [musicDataDirty, setMusicDataDirty] = useState(false)
    // 自定义歌单的原始 JSON 文本（未解析），解决编辑时 JSON 解析失败导致输入无法更新的问题
    const [customPlaylistText, setCustomPlaylistText] = useState<Record<string, string>>({})

    useEffect(() => {
        loadConfig()
    }, [isAuth])

    useEffect(() => {
        // 从服务端注入的歌单数据初始化
        const serverPlaylists = (window as any).__SERVER_PLAYLISTS__
        if (serverPlaylists && Array.isArray(serverPlaylists) && serverPlaylists.length > 0) {
            setParsedConfig((prev: any) => {
                if (!prev) return { music: { playlists: serverPlaylists } }
                if (!prev.music?.playlists?.length) {
                    return { ...prev, music: { ...prev.music, playlists: serverPlaylists } }
                }
                return prev
            })
        }
    }, [])

    useEffect(() => {
        if (configContent && mode === 'visual') {
            try {
                const parsed = yaml.load(configContent) as any
                // 确保 music 配置结构完整
                if (!parsed.music) parsed.music = { api: 'https://163.hyc.moe', playlists: [] }
                if (!parsed.music.api) parsed.music.api = 'https://163.hyc.moe'
                if (!parsed.music.playlists) parsed.music.playlists = []
                setParsedConfig(parsed)
            } catch (e) {
                console.error(e)
                toast.error('YAML 解析失败，已切换回代码模式')
                setMode('code')
            }
        }
    }, [configContent, mode])



    const loadMusicData = async () => {
        try {
            let content: string | null | undefined

            // 1. 优先尝试本地 fetch（比 GitHub 快得多）
            try {
                const localRes = await fetch('/data/music.json')
                if (localRes.ok) {
                    content = await localRes.text()
                    console.log('Loaded music.json from local file')
                }
            } catch (e) {
                console.log('Local music.json not available')
            }

            // 2. GitHub 作为后备
            if (!content) {
                let token: string | undefined
                try {
                    token = await getAuthToken()
                } catch (e) {
                    console.log('Public access mode for music data')
                }

                try {
                    content = await readTextFileFromRepo(
                        token,
                        GITHUB_CONFIG.OWNER,
                        GITHUB_CONFIG.REPO,
                        'src/data/music.json',
                        GITHUB_CONFIG.BRANCH
                    )
                    if (content) {
                        console.log('Loaded music.json from GitHub repo')
                    }
                } catch (e) {
                    console.log('GitHub music.json fetch failed, trying local...')
                }
            }

            if (content) {
                const parsed = JSON.parse(content)
                setMusicData(parsed)
            }
        } catch (error) {
            console.error('加载 music.json 失败:', error)
        }
    }

    const loadConfig = async () => {
        try {
            setLoading(true)
            let content: string | null | undefined

            // 1. 优先从服务器注入获取（config.astro 在构建时读取本地文件注入，无需网络）
            if ((window as any).__SERVER_CONFIG__) {
                content = (window as any).__SERVER_CONFIG__
                console.log('Loaded config from server injection')
            }

            // 2. 尝试本地 fetch（dev 模式可能不可用，但值得一试）
            if (!content) {
                try {
                    const localRes = await fetch('/ryuchan.config.yaml')
                    if (localRes.ok) {
                        content = await localRes.text()
                        console.log('Loaded config from local file')
                    }
                } catch (e) {
                    console.log('Local config not available')
                }
            }

            // 3. 最后尝试从 GitHub 仓库读取 ryuchan.config.yaml
            if (!content) {
                let token: string | undefined
                try {
                    token = await getAuthToken()
                } catch (e) {
                    console.log('Public access mode')
                }

                try {
                    content = await readTextFileFromRepo(
                        token,
                        GITHUB_CONFIG.OWNER,
                        GITHUB_CONFIG.REPO,
                        'ryuchan.config.yaml',
                        GITHUB_CONFIG.BRANCH
                    )
                    if (content) {
                        console.log('Loaded config from GitHub repo')
                    }
                } catch (e) {
                    console.log('GitHub config fetch failed, using local config...')
                }
            }

            if (content) {
                if (isDirty) {
                    toast.info('检测到本地未保存更改，已跳过远程配置覆盖')
                } else {
                    setConfigContent(content)
                    try {
                        const parsed = yaml.load(content) as any
                        if (!parsed.music) parsed.music = { api: 'https://163.hyc.moe', playlists: [] }
                        if (!parsed.music.api) parsed.music.api = 'https://163.hyc.moe'
                        if (!parsed.music.playlists) parsed.music.playlists = []
                        // 如果远程配置没有歌单，使用服务端注入的本地歌单
                        if (parsed.music.playlists.length === 0) {
                            const serverPlaylists = (window as any).__SERVER_PLAYLISTS__
                            if (serverPlaylists && Array.isArray(serverPlaylists) && serverPlaylists.length > 0) {
                                parsed.music.playlists = serverPlaylists
                            }
                        }
                        setParsedConfig(parsed)
                    } catch (e) {
                        console.error(e)
                    }
                }
                setLastFetchedContent(content)
            }

            // 后台静默加载 music.json（不阻塞页面渲染）
            loadMusicData().catch(console.error)
        } catch (error: any) {
            toast.error('加载配置失败: ' + error.message)
        } finally {
            setLoading(false)
        }
    }

    const updateConfigValue = (path: string, value: any) => {
        const baseConfig = parsedConfig || {}
        console.log('[ConfigPage] updateConfigValue', path, value)
        const newConfig = JSON.parse(JSON.stringify(baseConfig))
        const parts = path.split('.')
        let current = newConfig
        for (let i = 0; i < parts.length - 1; i++) {
            if (!current[parts[i]]) current[parts[i]] = {}
            current = current[parts[i]]
        }
        current[parts[parts.length - 1]] = value
        setParsedConfig(newConfig)
        // no localTitleType sync here; UI derives from parsedConfig
        setConfigContent(yaml.dump(newConfig))
        setIsDirty(true)
    }

    const handleSetTitleType = (value: 'image' | 'text') => {
        const baseConfig = parsedConfig || {}
        const newConfig = JSON.parse(JSON.stringify(baseConfig))
        if (!newConfig.site) newConfig.site = {}
        newConfig.site.title_type = value
        newConfig.site.titleType = value
        setParsedConfig(newConfig)
        setConfigContent(yaml.dump(newConfig))
        setIsDirty(true)
    }

    useEffect(() => {
        // Debug helper: allow calling from page context to directly set title_type
        ; (window as any).__updateSiteTitleType = (v: 'image' | 'text') => {
            const baseConfig = parsedConfig || {}
            const newConfig = JSON.parse(JSON.stringify(baseConfig))
            if (!newConfig.site) newConfig.site = {}
            newConfig.site.title_type = v
            newConfig.site.titleType = v
            setParsedConfig(newConfig)
            setConfigContent(yaml.dump(newConfig))
            setIsDirty(true)
        }
        return () => { try { delete (window as any).__updateSiteTitleType } catch (e) { } }
    }, [parsedConfig])


    const handleSocialChange = (index: number, field: string, value: any) => {
        const social = [...(parsedConfig?.user?.sidebar?.social || [])]
        if (!social[index]) social[index] = {}
        social[index][field] = value

        // Auto-set title/ariaLabel when icon changes
        if (field === 'svg') {
            const preset = SOCIAL_PRESETS.find(p => p.value === value)
            if (preset) {
                social[index].title = preset.label
                social[index].ariaLabel = preset.label
            }
        }

        updateConfigValue('user.sidebar.social', social)
    }

    const addSocial = () => {
        const social = [...(parsedConfig?.user?.sidebar?.social || [])]
        social.push({
            href: '',
            title: 'New Link',
            ariaLabel: 'New Link',
            svg: 'ri:link'
        })
        updateConfigValue('user.sidebar.social', social)
    }

    const removeSocial = (index: number) => {
        const social = [...(parsedConfig?.user?.sidebar?.social || [])]
        social.splice(index, 1)
        updateConfigValue('user.sidebar.social', social)
    }

    const moveSocial = (index: number, direction: 'up' | 'down') => {
        const social = [...(parsedConfig?.user?.sidebar?.social || [])]
        if (direction === 'up' && index > 0) {
            [social[index], social[index - 1]] = [social[index - 1], social[index]]
        } else if (direction === 'down' && index < social.length - 1) {
            [social[index], social[index + 1]] = [social[index + 1], social[index]]
        }
        updateConfigValue('user.sidebar.social', social)
    }

    // --- Footer Social Button Handlers ---
    const handleFooterSocialChange = (index: number, field: string, value: any) => {
        const social = [...(parsedConfig?.user?.footer?.social || [])]
        if (!social[index]) social[index] = {}
        social[index][field] = value

        // Auto-set title/ariaLabel when icon changes
        if (field === 'svg') {
            const preset = SOCIAL_PRESETS.find(p => p.value === value)
            if (preset) {
                social[index].title = preset.label
                social[index].ariaLabel = preset.label
            }
        }

        updateConfigValue('user.footer.social', social)
    }

    const addFooterSocial = () => {
        const social = [...(parsedConfig?.user?.footer?.social || [])]
        social.push({
            href: '',
            title: 'New Link',
            ariaLabel: 'New Link',
            svg: 'ri:link'
        })
        updateConfigValue('user.footer.social', social)
    }

    const removeFooterSocial = (index: number) => {
        const social = [...(parsedConfig?.user?.footer?.social || [])]
        social.splice(index, 1)
        updateConfigValue('user.footer.social', social)
    }

    const moveFooterSocial = (index: number, direction: 'up' | 'down') => {
        const social = [...(parsedConfig?.user?.footer?.social || [])]
        if (direction === 'up' && index > 0) {
            [social[index], social[index - 1]] = [social[index - 1], social[index]]
        } else if (direction === 'down' && index < social.length - 1) {
            [social[index], social[index + 1]] = [social[index + 1], social[index]]
        }
        updateConfigValue('user.footer.social', social)
    }

    // --- Playlist CRUD (歌单列表管理 - 管理歌单ID和名称) ---
    const addPlaylistEntry = () => {
        const playlists = [...(parsedConfig?.music?.playlists || [])]
        const newId = `__new_${playlists.length}`
        playlists.push({
            id: newId,
            name: '',
            server: 'netease',
            type: 'id' // 'id' 或 'custom'；新建默认为在线平台歌单
        })
        updateConfigValue('music.playlists', playlists)
        setSelectedPlaylistId(newId)
        toast.success('已添加歌单条目')
    }

    const isTempId = (id: string) => !id || id.startsWith('__')

    // 获取自定义歌单的歌曲数据
    const getCustomPlaylistSongs = (playlistId: string) => {
        if (!musicData?.playlistSongs?.[playlistId]) {
            return ''
        }
        return JSON.stringify({ songs: musicData.playlistSongs[playlistId] }, null, 4)
    }

    // 更新自定义歌单的歌曲数据到 musicData
    const updateCustomPlaylistSongs = (playlistId: string, jsonData: string) => {
        try {
            let songs: any[] = []
            if (jsonData.trim()) {
                const parsed = JSON.parse(jsonData)
                songs = parsed.songs || []
            }

            setMusicData((prev: any) => {
                const newData = JSON.parse(JSON.stringify(prev || { songs: [], playlistCounts: {}, playlistSongs: {} }))

                // 更新 playlistSongs
                if (!newData.playlistSongs) newData.playlistSongs = {}
                newData.playlistSongs[playlistId] = songs

                // 更新 playlistCounts
                if (!newData.playlistCounts) newData.playlistCounts = {}
                newData.playlistCounts[playlistId] = songs.length

                // 更新 songs 数组（合并所有歌单的歌曲，去重）
                const songMap = new Map()
                Object.values(newData.playlistSongs || {}).forEach(plSongs => {
                    (plSongs as any[]).forEach(song => {
                        if (song.url) songMap.set(song.url, song)
                    })
                })
                newData.songs = Array.from(songMap.values())

                return newData
            })

            setMusicDataDirty(true)
            setIsDirty(true)
        } catch (e) {
            console.error('解析自定义歌单数据失败:', e)
        }
    }

    const removePlaylistEntry = (index: number) => {
        const playlists = [...(parsedConfig?.music?.playlists || [])]
        const removed = playlists[index]
        playlists.splice(index, 1)
        updateConfigValue('music.playlists', playlists)
        toast.info(`已移除歌单: ${removed?.name || removed?.id || '未命名'}`)
    }

    const updatePlaylistEntry = (index: number, field: string, value: string) => {
        const playlists = JSON.parse(JSON.stringify(parsedConfig?.music?.playlists || []))
        if (!playlists[index]) playlists[index] = {}

        // 如果是更新ID，并且是自定义歌单，需要同步更新 musicData.playlistSongs 中的键
        if (field === 'id' && playlists[index].type === 'custom' && musicData) {
            const oldId = playlists[index].id
            const isOldIdValid = oldId && !isTempId(oldId)
            if (isOldIdValid && musicData.playlistSongs && musicData.playlistSongs[oldId]) {
                setMusicData((prev: any) => {
                    const newData = JSON.parse(JSON.stringify(prev))
                    // 迁移旧ID的数据到新ID
                    newData.playlistSongs[value] = newData.playlistSongs[oldId]
                    // 删除旧ID的数据
                    delete newData.playlistSongs[oldId]
                    // 同时更新 playlistCounts
                    if (newData.playlistCounts && newData.playlistCounts[oldId]) {
                        newData.playlistCounts[value] = newData.playlistCounts[oldId]
                        delete newData.playlistCounts[oldId]
                    }
                    return newData
                })
                setMusicDataDirty(true)
                // 同步迁移原始 JSON 文本
                setCustomPlaylistText(prev => {
                    if (prev[oldId] !== undefined) {
                        const next = { ...prev }
                        next[value] = next[oldId]
                        delete next[oldId]
                        return next
                    }
                    return prev
                })
            }
        }

        playlists[index][field] = value

        // 自定义歌单不依赖 server，切换类型时清理/补默认值，避免写入无意义字段
        if (field === 'type') {
            if (value === 'custom') {
                delete playlists[index].server
            } else if (!playlists[index].server) {
                playlists[index].server = 'netease'
            }
        }

        updateConfigValue('music.playlists', playlists)
    }

    const movePlaylistEntry = (playlistId: string, direction: 'up' | 'down') => {
        const playlists = [...(parsedConfig?.music?.playlists || [])]
        const currentIndex = playlists.findIndex(p => p.id === playlistId)
        if (currentIndex === -1) return

        const newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1
        if (newIndex < 0 || newIndex >= playlists.length) return

        [playlists[currentIndex], playlists[newIndex]] = [playlists[newIndex], playlists[currentIndex]]
        updateConfigValue('music.playlists', playlists)
    }

    const moveSelectedPlaylist = (direction: 'up' | 'down') => {
        if (selectedPlaylistId) {
            movePlaylistEntry(selectedPlaylistId, direction)
        }
    }
    // --- End Playlist CRUD ---

    const handleSave = async () => {
        if (!window.confirm('确定保存配置吗？这将直接推送到 GitHub 仓库。')) {
            return
        }
        try {
            setSaving(true)
            const token = await getAuthToken()
            if (!token) throw new Error('未授权')

            // 保存前将原始自定义歌单文本刷入 musicData，防止丢失未解析完成的编辑
            // 构建合并后的 musicData 用于保存（不依赖 setState 的异步更新）
            let musicDataForSave = musicData ? JSON.parse(JSON.stringify(musicData)) : { songs: [], playlistCounts: {}, playlistSongs: {} }
            const playlists = parsedConfig?.music?.playlists || []
            for (const pl of playlists) {
                if (pl.type === 'custom' && customPlaylistText[pl.id] !== undefined) {
                    const rawText = customPlaylistText[pl.id]
                    try {
                        let songs: any[] = []
                        if (rawText.trim()) {
                            const parsed = JSON.parse(rawText)
                            songs = parsed.songs || []
                        }
                        if (!musicDataForSave.playlistSongs) musicDataForSave.playlistSongs = {}
                        musicDataForSave.playlistSongs[pl.id] = songs
                        if (!musicDataForSave.playlistCounts) musicDataForSave.playlistCounts = {}
                        musicDataForSave.playlistCounts[pl.id] = songs.length
                    } catch {
                        toast.error(`自定义歌单 "${pl.name || pl.id}" 的 JSON 格式无效，请修正后再保存`)
                        setSaving(false)
                        return
                    }
                }
            }
            // 重建 songs 数组（合并所有歌单，按 url 去重）
            {
                const songMap = new Map()
                Object.values(musicDataForSave.playlistSongs || {}).forEach(plSongs => {
                    (plSongs as any[]).forEach(song => {
                        if (song.url) songMap.set(song.url, song)
                    })
                })
                musicDataForSave.songs = Array.from(songMap.values())
            }
            setMusicData(musicDataForSave)

            const toastId = toast.loading('🚀 正在初始化保存...')

            let configToUpdate = parsedConfig ? JSON.parse(JSON.stringify(parsedConfig)) : null
            const treeItems: TreeItem[] = []

            // 1. Process Images
            if (Object.keys(pendingImages).length > 0) {
                const totalImages = Object.keys(pendingImages).length
                toast.loading(`📤 准备上传 ${totalImages} 张图片...`, { id: toastId })

                let idx = 1
                for (const [target, { file }] of Object.entries(pendingImages)) {
                    toast.loading(`📸 正在处理图片 (${idx}/${totalImages}): ${file.name}...`, { id: toastId })
                    const base64 = await fileToBase64NoPrefix(file)
                    let path, filename, publicPath

                    // 处理favicon和profile.png，直接覆盖原文件
                    if (target === 'site.favicon') {
                        path = 'public/favicon.ico'
                        filename = 'favicon.ico'
                        publicPath = '/favicon.ico'
                    } else if (target === 'user.avatar') {
                        path = 'public/profile.png'
                        filename = 'profile.png'
                        publicPath = '/profile.png'
                    } else if (target === 'user.title_image') {
                        path = 'public/logo.png'
                        filename = 'logo.png'
                        publicPath = '/logo.png'
                    } else if (target === 'user.qr_wechat') {
                        path = 'public/WeChat.jpg'
                        filename = 'WeChat.jpg'
                        publicPath = '/WeChat.jpg'
                    } else if (target === 'user.qr_alipay') {
                        path = 'public/Alipay.jpg'
                        filename = 'Alipay.jpg'
                        publicPath = '/Alipay.jpg'
                    } else {
                        // 不处理其他图片类型
                        continue
                    }

                    // Create Blob
                    const { sha } = await createBlob(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, base64, 'base64')
                    treeItems.push({
                        path: path,
                        mode: '100644',
                        type: 'blob',
                        sha: sha
                    })

                    // Update config with new path
                    if (configToUpdate) {
                        const parts = target.split('.')
                        let current = configToUpdate
                        for (let i = 0; i < parts.length - 1; i++) {
                            if (!current[parts[i]]) current[parts[i]] = {}
                            current = current[parts[i]]
                        }
                        current[parts[parts.length - 1]] = publicPath
                    }
                    idx++
                }
                setPendingImages({})
            }

            // 2. Process Config File — 直接写入 ryuchan.config.yaml
            let contentToSave = configContent
            let savedConfigContent = configContent  // 用于重置 dirty 状态
            if (mode === 'visual' && configToUpdate) {
                contentToSave = yaml.dump(configToUpdate)
                savedConfigContent = contentToSave
                setParsedConfig(configToUpdate)
                setConfigContent(contentToSave)
            } else if (mode === 'code') {
                // 代码模式：校验 YAML 格式
                try {
                    yaml.load(configContent)
                } catch {
                    toast.error('YAML 格式无效，请检查语法')
                    setSaving(false)
                    return
                }
            }

            toast.loading('正在创建配置文件 Blob...', { id: toastId })
            const configBase64 = toBase64Utf8(contentToSave)
            const { sha: configSha } = await createBlob(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, configBase64, 'base64')
            treeItems.push({
                path: 'ryuchan.config.yaml',
                mode: '100644',
                type: 'blob',
                sha: configSha
            })

            // 3. Process Music Data File (if dirty)
            if (musicDataDirty && musicDataForSave) {
                toast.loading('正在创建 music.json Blob...', { id: toastId })
                const musicContent = JSON.stringify(musicDataForSave, null, 4)
                const musicBase64 = toBase64Utf8(musicContent)
                const { sha: musicSha } = await createBlob(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, musicBase64, 'base64')
                treeItems.push({
                    path: 'src/data/music.json',
                    mode: '100644',
                    type: 'blob',
                    sha: musicSha
                })
            }

            // 4. Create Commit
            toast.loading('正在获取分支信息...', { id: toastId })

            // Get current ref
            const refName = `heads/${GITHUB_CONFIG.BRANCH}`
            const ref = await getRef(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, refName)
            const currentCommitSha = ref.sha

            // Get tree of current commit
            const commit = await getCommit(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, currentCommitSha)
            const baseTreeSha = commit.tree.sha

            // Create new tree
            toast.loading('🌳 正在构建文件树...', { id: toastId })
            const { sha: newTreeSha } = await createTree(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, treeItems, baseTreeSha)

            // Create new commit
            toast.loading('💾 正在创建提交...', { id: toastId })
            const commitMessage = musicDataDirty
                ? 'chore(config): update site configuration and custom playlists'
                : 'chore(config): update site configuration'
            const { sha: newCommitSha } = await createCommit(
                token,
                GITHUB_CONFIG.OWNER,
                GITHUB_CONFIG.REPO,
                commitMessage,
                newTreeSha,
                [currentCommitSha]
            )

            // Update ref
            toast.loading('🔄 正在同步远程分支...', { id: toastId })
            await updateRef(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, refName, newCommitSha)

            // Reset dirty states
            setIsDirty(false)
            setMusicDataDirty(false)
            setLastFetchedContent(savedConfigContent)

            toast.success('🎉 配置更新成功！', {
                id: toastId,
                description: '更改已推送到仓库，GitHub Actions 将会自动重新部署。'
            })
        } catch (error: any) {
            console.error(error)
            toast.error('❌ 保存配置失败', {
                description: error.message
            })
        } finally {
            setSaving(false)
        }
    }

    const triggerImageUpload = (target: string) => {
        setUploadTarget(target)
        imageInputRef.current?.click()
    }

    const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file || !uploadTarget) return

        const previewUrl = URL.createObjectURL(file)
        setPendingImages(prev => ({ ...prev, [uploadTarget]: { file, previewUrl } }))

        // Update preview in UI immediately
        updateConfigValue(uploadTarget, previewUrl)

        setUploadTarget('')
        if (imageInputRef.current) imageInputRef.current.value = ''
        toast.info('图片已缓存，保存配置时会统一上传')
    }

    const handleImportKey = () => {
        keyInputRef.current?.click()
    }

    const onChoosePrivateKey = async (file: File) => {
        try {
            const pem = await readFileAsText(file)
            if (!pem || pem.trim().length === 0) {
                throw new Error('密钥文件为空')
            }
            if (!pem.includes('BEGIN') && !pem.includes('PRIVATE')) {
                throw new Error('无效的密钥格式，请确保选择 .pem 文件')
            }
            await setPrivateKey(pem)
            toast.success('密钥导入成功')
        } catch (e: any) {
            console.error('Key import error:', e)
            toast.error('密钥导入失败: ' + (e?.message || '未知错误'))
        }
    }

    const currentTitleType = parsedConfig?.site?.title_type || parsedConfig?.site?.titleType || 'text'


    return {
        addFooterSocial,
        addPlaylistEntry,
        addSocial,
        configContent,
        currentTitleType,
        customPlaylistText,
        getCustomPlaylistSongs,
        handleFooterSocialChange,
        handleImageSelect,
        handleImportKey,
        handleSave,
        handleSetTitleType,
        handleSocialChange,
        imageInputRef,
        isAuth,
        isTempId,
        keyInputRef,
        loading,
        mode,
        moveFooterSocial,
        movePlaylistEntry,
        moveSocial,
        musicData,
        onChoosePrivateKey,
        parsedConfig,
        removeFooterSocial,
        removePlaylistEntry,
        removeSocial,
        saving,
        selectedPlaylistId,
        setConfigContent,
        setCustomPlaylistText,
        setIsDirty,
        setMode,
        setMusicData,
        setMusicDataDirty,
        setSelectedPlaylistId,
        triggerImageUpload,
        updateConfigValue,
        updatePlaylistEntry,
        uploadTarget,
        uploadingImage
    }
}

// 全局音乐播放器（迷你播放器 + 音乐页全屏播放器共用单例）
// 由 GlobalAudio.astro 以初始歌单 JSON 调用 initGlobalAudio

// QQ 音乐 type=url 返回的不是重定向，而是 Meting 占位文本：
// @qq_get_url_from_json@callback@callback@https://u.y.qq.com/cgi-bin/musicu.fcg?...
// 直接赋给 audio.src 播不了。播放前先 fetch 该地址拿到占位文本，再走 JSONP
// （u.y.qq.com 无 CORS 头，只能 script 标签）取 req_0.data.sip[0] + midurlinfo[0].purl
// 拼真实音频地址。网易云 type=url 是 302 重定向，原样返回。
const resolvedUrlCache = new Map();
async function resolveSongUrl(song) {
    let rawUrl = song.url || '';
    if (!rawUrl && song.songmid) {
        const api = (song.lrc || '').split('?')[0] || 'https://music.kobari.de5.net/api';
        const res = await fetch(`${api}?server=tencent&type=url&id=${encodeURIComponent(song.songmid)}`);
        if (!res.ok) throw new Error(String(res.status));
        rawUrl = (await res.text()).trim();
    }
    // 快照里 QQ 存的是 type=url 现取地址：先 fetch 拿到占位文本再解析
    if (/[?&]server=tencent&/.test(rawUrl) && /[?&]type=url(&|$)/.test(rawUrl)) {
        const res = await fetch(rawUrl);
        if (!res.ok) throw new Error(String(res.status));
        rawUrl = (await res.text()).trim();
    }
    if (!rawUrl) throw new Error('无可用播放地址');
    if (!rawUrl.startsWith('@')) return rawUrl;
    const cached = resolvedUrlCache.get(rawUrl);
    if (cached) return cached;
    const match = rawUrl.match(/^@([^@]+)@([^@]+)@([^@]+)@([\s\S]+)$/);
    if (!match) throw new Error('无法识别的歌曲地址');
    const [, , callbackParam, , jsonpUrl] = match;
    return new Promise((resolve, reject) => {
        const cbName = `__qqMusicCb${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
        const script = document.createElement('script');
        const timer = setTimeout(() => cleanup(new Error('QQ 音乐地址解析超时')), 10000);
        const cleanup = (err, url) => {
            clearTimeout(timer);
            script.remove();
            delete window[cbName];
            if (err) reject(err); else resolve(url);
        };
        window[cbName] = (data) => {
            const req = data?.req_0?.data;
            const sip = req?.sip?.find(Boolean);
            const purl = req?.midurlinfo?.[0]?.purl;
            if (!sip || !purl) return cleanup(new Error('QQ 音乐无可用播放地址（可能无版权）'));
            const url = sip.replace(/^http:\/\//, 'https://') + purl;
            resolvedUrlCache.set(rawUrl, url);
            cleanup(undefined, url);
        };
        script.onerror = () => cleanup(new Error('QQ 音乐地址解析失败'));
        script.src = `${jsonpUrl}${jsonpUrl.includes('?') ? '&' : '?'}${callbackParam}=${cbName}`;
        document.head.appendChild(script);
    });
}

export function initGlobalAudio(initialPlaylist, musicConfig = {}) {
    class GlobalMusicPlayer {
        constructor() {
            // First time init: assume elements are present
            this.playlist = JSON.parse(initialPlaylist);
            this.currentIndex = 0;
            this.isPlaying = false;
            this.isShuffle = false;
            // 'all' = Loop All (Sequential), 'one' = Loop One, 'off' = No Loop (Stop at end)
            this.repeatMode = 'all'; 
            // 浏览列表与播放队列分离：点歌单只换 browseList 展示，不打断播放；
            // 点具体歌曲才让该歌单成为播放队列（this.playlist）
            this.browseList = this.playlist;
            this.browsePlaylistId = 'all';
            this.isMiniOpen = false;
            this.hasBoundDocumentClick = false;
            this.closeTimer = null;
            this.isDraggingProgress = false;
            this.isDraggingVolume = false;
            this.playlistCounts = {};
            this.playlistSongs = {};
            this.activePlaylistId = 'all'; // 播放队列所属歌单
            this.playlistSearchQuery = '';
            // 运行时动态增量：静态快照秒开，后台逐歌单 fetch 新歌增量合并
            this.musicApi = musicConfig.api || 'https://music.kobari.de5.net/api';
            this.musicPlaylists = (musicConfig.playlists || []).filter(pl => pl.server && pl.type !== 'custom');
            this.dynamicRefreshRunning = false;
            this.dynamicRefreshAt = {}; // playlistId -> 上次刷新时间戳，限速防重复请求
            // 动态新增歌持久化（同 2025blog 的 localStorage 思路）：只存快照外的新歌
            // 及其在 API 歌单中的位置，切页/刷新后立即恢复，不必等重新 fetch
            this.dynamicAdditions = this.loadDynamicAdditions(); // playlistId -> [{index, song}]
            this.staticSongKeys = {}; // playlistId -> Set(title|artist)，静态快照基线
            this.applyAdditionsToAllQueue();

            // Initial binding
            this.handlePageLoad();

            // Load initial song if needed
            if (this.playlist.length > 0 && this.audio && !this.audio.src) {
               this.loadSong(0, false);
            }
            
            // Listen for future navigations
            document.addEventListener('astro:page-load', () => this.handlePageLoad());
        }

        handlePageLoad() {
            // Re-acquire all DOM references to handle persistence failures or DOM updates
            this.bindGlobalAudioEvents();
            this.bindMiniPlayerEvents();
            
            // Check for Main Player widget
            this.container = document.querySelector('.music-player-widget');
            if (this.container) {
                // Bind Main Player UI
                this.playBtn = document.getElementById('play-btn');
                this.prevBtn = document.getElementById('prev-btn');
                this.nextBtn = document.getElementById('next-btn');
                this.shuffleBtn = document.getElementById('shuffle-btn');
                this.repeatBtn = document.getElementById('repeat-btn');
                this.iconPlay = document.getElementById('icon-play');
                this.iconPause = document.getElementById('icon-pause');
                this.recordOuter = document.getElementById('record-outer');
                this.recordInner = document.getElementById('record-inner');
                this.needle = document.getElementById('player-needle');
                this.statusDot = document.getElementById('player-status-dot');
                this.statusText = document.getElementById('player-status-text');
                this.currentTimeEl = document.getElementById('current-time');
                this.totalTimeEl = document.getElementById('total-time');
                this.progressBar = document.getElementById('progress-bar');
                this.progressContainer = document.getElementById('progress-container');
                this.lyricsContainer = document.getElementById('lyrics-container');
                this.volumeControl = document.getElementById('volume-control');
                this.volumeBar = document.getElementById('volume-bar');
                this.btnPlaylist = document.getElementById('btn-show-playlist');
                this.btnLyrics = document.getElementById('btn-show-lyrics');
                this.playlistContainer = document.getElementById('playlist-container');
                this.playlistSearchInput = document.getElementById('playlist-search-input');
                this.playlistEmptyState = document.getElementById('playlist-empty-state');
                this.playerTitle = document.getElementById('player-title');
                this.playerArtist = document.getElementById('player-artist');
                this.playerCover = document.getElementById('player-cover');
                
                this.bindUIEvents();

                // Load static per-playlist songs from build-time data。
                // 注意每次 astro:page-load 都会重解析静态快照，必须随后把动态新增歌
                // 重新合并回去，否则计数已更新、列表却回到快照（新歌消失）
                const playlistSongsAttr = this.container?.dataset?.playlistSongs;
                if (playlistSongsAttr) {
                    try { this.playlistSongs = JSON.parse(playlistSongsAttr); } catch(e) {}
                }
                this.applyDynamicAdditions();

                this.bindPlaylistEvents();
                this.bindPlaylistSearchEvents();

                // 恢复浏览中的歌单：浏览列表指向合并后的歌单数组，计数与列表同源
                if (this.browseList !== this.playlist && this.playlistSongs[this.browsePlaylistId]) {
                    this.browseList = this.playlistSongs[this.browsePlaylistId];
                } else if (this.browsePlaylistId === 'all' && this.activePlaylistId !== 'all'
                    && this.playlistSongs.all) {
                    // 浏览全部音乐但播放队列是单个歌单：列表不能指向队列
                    this.browseList = this.playlistSongs.all;
                }
                this.renderPlaylistList();
                for (const id of Object.keys(this.playlistSongs)) this.updatePlaylistCountDom(id);
                this.highlightPlaylistEntry(this.browsePlaylistId || this.activePlaylistId);
                this.startDynamicRefresh();
            }

            // Sync playback status with audio element
            if (this.audio && !this.audio.paused) {
                 this.isPlaying = true;
            }

            // Update UI State (syncs both Mini and Main players)
            this.updateUI();

            // Handle Mini Player Visibility
            const path = window.location.pathname;
            const isMusicPage = path.includes('/music');
            
            if (this.miniContainer) {
                if (isMusicPage) {
                    this.miniContainer.classList.add('opacity-0', 'hidden');
                    this.miniContainer.classList.remove('opacity-100');
                    this.closeMiniPlayer();
                } else {
                    this.miniContainer.classList.remove('opacity-0', 'hidden');
                    this.miniContainer.classList.add('opacity-100');
                }
            }
        }

        bindGlobalAudioEvents() {
             this.audio = document.getElementById('global-audio-player');
             if(this.audio && !this.audio.dataset.hasGlobalEvents) {
                this.audio.volume = 1.0;
                this.audio.addEventListener('timeupdate', () => this.updateProgress());
                this.audio.addEventListener('ended', () => this.nextSong(true));
                this.audio.addEventListener('play', () => { this.isPlaying = true; this.updateUI(); });
                this.audio.addEventListener('pause', () => { this.isPlaying = false; this.updateUI(); });
                this.audio.addEventListener('error', (e) => console.error("Audio error", e));
                this.audio.dataset.hasGlobalEvents = "true";
             }
             
            if ('mediaSession' in navigator) {
                navigator.mediaSession.setActionHandler('play', () => this.togglePlay());
                navigator.mediaSession.setActionHandler('pause', () => this.togglePlay());
                navigator.mediaSession.setActionHandler('previoustrack', () => this.prevSong());
                navigator.mediaSession.setActionHandler('nexttrack', () => this.nextSong());
            }
        }

        bindMiniPlayerEvents() {
            // Always query fresh elements
            this.miniContainer = document.getElementById('mini-player-container');
            this.miniCard = document.getElementById('mini-player-card');
            this.miniFab = document.getElementById('mini-fab');
            this.miniPlayBtn = document.getElementById('mini-play');
            this.miniPrevBtn = document.getElementById('mini-prev');
            this.miniNextBtn = document.getElementById('mini-next');
            
            this.miniCover = document.getElementById('mini-cover');
            this.miniFabCover = document.getElementById('mini-fab-cover');
            this.miniTitle = document.getElementById('mini-title');
            this.miniArtist = document.getElementById('mini-artist');
            this.miniIconPlay = document.getElementById('mini-icon-play');
            this.miniIconPause = document.getElementById('mini-icon-pause');
            this.miniFabSpin = document.getElementById('mini-fab-spin');
            this.miniFabIconPlay = document.getElementById('mini-fab-icon-play');
            this.miniFabIconPause = document.getElementById('mini-fab-icon-pause');
            this.visualizerBars = document.querySelectorAll('#mini-fab-visualizer div');

            // Bind events only if not already bound on THIS specific element instance
            if(this.miniFab && !this.miniFab.dataset.bound) {
                this.miniFab.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.togglePlay();
                });
                this.miniFab.addEventListener('mouseenter', () => this.openMiniPlayer());
                this.miniFab.addEventListener('mouseleave', () => this.scheduleCloseMiniPlayer());
                this.miniFab.dataset.bound = "true";
            }
            
            if(this.miniCard && !this.miniCard.dataset.bound) {
                this.miniCard.addEventListener('mouseenter', () => this.openMiniPlayer());
                this.miniCard.addEventListener('mouseleave', () => this.scheduleCloseMiniPlayer());
                this.miniCard.dataset.bound = "true";
            }
            
            // Remove old document logic for clicking outside since we are using hover now
            /* if (!this.hasBoundDocumentClick) { ... } */

            if(this.miniPlayBtn && !this.miniPlayBtn.dataset.bound) {
                this.miniPlayBtn.addEventListener('click', () => this.togglePlay());
                this.miniPlayBtn.dataset.bound = "true";
            }
            if(this.miniPrevBtn && !this.miniPrevBtn.dataset.bound) {
                this.miniPrevBtn.addEventListener('click', () => this.prevSong());
                this.miniPrevBtn.dataset.bound = "true";
            }
            if(this.miniNextBtn && !this.miniNextBtn.dataset.bound) {
                this.miniNextBtn.addEventListener('click', () => this.nextSong(false));
                this.miniNextBtn.dataset.bound = "true";
            }
        }

        bindUIEvents() {
            if (this.playBtn && !this.playBtn.dataset.bound) {
                this.playBtn.addEventListener('click', () => this.togglePlay());
                this.playBtn.dataset.bound = "true";
            }
            if (this.prevBtn && !this.prevBtn.dataset.bound) {
                this.prevBtn.addEventListener('click', () => this.prevSong());
                this.prevBtn.dataset.bound = "true";
            }
            if (this.nextBtn && !this.nextBtn.dataset.bound) {
                this.nextBtn.addEventListener('click', () => this.nextSong(false));
                this.nextBtn.dataset.bound = "true";
            }
            if (this.shuffleBtn && !this.shuffleBtn.dataset.bound) {
                this.shuffleBtn.addEventListener('click', () => this.toggleShuffle());
                this.shuffleBtn.dataset.bound = "true";
            }
            if (this.repeatBtn && !this.repeatBtn.dataset.bound) {
                this.repeatBtn.addEventListener('click', () => this.toggleRepeat());
                this.repeatBtn.dataset.bound = "true";
            }
            
            if (this.btnPlaylist && !this.btnPlaylist.dataset.bound) {
                this.btnPlaylist.addEventListener('click', () => this.switchView('playlist'));
                this.btnPlaylist.dataset.bound = "true";
            }
            if (this.btnLyrics && !this.btnLyrics.dataset.bound) {
                this.btnLyrics.addEventListener('click', () => this.switchView('lyrics'));
                this.btnLyrics.dataset.bound = "true";
            }
            
            // Progress Bar Dragging (mouse + touch)
            if(this.progressContainer && !this.progressContainer.dataset.bound) {
                const startProgressDrag = (e) => {
                    e.preventDefault(); // prevent scrolling on touch
                    this.isDraggingProgress = true;
                    this.updateProgressFromEvent(e);

                    const onMove = (moveEvent) => {
                         if (this.isDraggingProgress) {
                             moveEvent.preventDefault();
                             this.updateProgressFromEvent(moveEvent);
                         }
                    };

                    const onEnd = () => {
                        this.isDraggingProgress = false;
                        document.removeEventListener('mousemove', onMove);
                        document.removeEventListener('mouseup', onEnd);
                        document.removeEventListener('touchmove', onMove);
                        document.removeEventListener('touchend', onEnd);
                    };

                    document.addEventListener('mousemove', onMove);
                    document.addEventListener('mouseup', onEnd);
                    document.addEventListener('touchmove', onMove, { passive: false });
                    document.addEventListener('touchend', onEnd);
                };
                this.progressContainer.addEventListener('mousedown', startProgressDrag);
                this.progressContainer.addEventListener('touchstart', startProgressDrag, { passive: false });
                this.progressContainer.dataset.bound = "true";
            }

            // Volume Bar Dragging (mouse + touch)
             if(this.volumeControl && !this.volumeControl.dataset.bound) {
                const startVolumeDrag = (e) => {
                    e.preventDefault();
                    this.isDraggingVolume = true;
                    this.updateVolumeFromEvent(e);

                    const onMove = (moveEvent) => {
                        if (this.isDraggingVolume) {
                             moveEvent.preventDefault();
                             this.updateVolumeFromEvent(moveEvent);
                        }
                    };

                    const onEnd = () => {
                        this.isDraggingVolume = false;
                        document.removeEventListener('mousemove', onMove);
                        document.removeEventListener('mouseup', onEnd);
                        document.removeEventListener('touchmove', onMove);
                        document.removeEventListener('touchend', onEnd);
                    };

                    document.addEventListener('mousemove', onMove);
                    document.addEventListener('mouseup', onEnd);
                    document.addEventListener('touchmove', onMove, { passive: false });
                    document.addEventListener('touchend', onEnd);
                };
                this.volumeControl.addEventListener('mousedown', startVolumeDrag);
                this.volumeControl.addEventListener('touchstart', startVolumeDrag, { passive: false });
                this.volumeControl.dataset.bound = "true";
             }
        }
        
        updateProgressFromEvent(e) {
             if(!this.progressContainer || !this.audio || !this.audio.duration) return;
             const rect = this.progressContainer.getBoundingClientRect();
             const clientX = e.touches ? e.touches[0].clientX : e.clientX;
             const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
             this.audio.currentTime = pos * this.audio.duration;
             if(this.progressBar) this.progressBar.style.width = `${pos * 100}%`;
             if(this.currentTimeEl) this.currentTimeEl.textContent = this.formatTime(this.audio.currentTime);
        }

        updateVolumeFromEvent(e) {
            if(!this.volumeControl || !this.audio) return;
            const rect = this.volumeControl.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            this.audio.volume = pos;
            if(this.volumeBar) this.volumeBar.style.width = `${pos * 100}%`;
        }
        
        bindPlaylistEvents() {
            const playlistItems = document.querySelectorAll('.playlist-item');
            playlistItems.forEach(item => {
                item.addEventListener('click', (e) => {
                   if (e.target.closest('.playlist-drag-handle')) return;
                   const index = parseInt(item.dataset.index);
                   if(!isNaN(index)) {
                       this.playBrowseSong(index);
                   }
                });
            });
            this.bindPlaylistDrag();

            // 歌单列表条目点击 - switch playlist
            const playlistEntries = document.querySelectorAll('.playlist-entry-item');
            playlistEntries.forEach(entry => {
                if (!entry.dataset.bound) {
                    entry.addEventListener('click', async () => {
                        const playlistId = entry.dataset.playlistId;
                        if (!playlistId) return;

                        const songs = this.playlistSongs[playlistId];
                        if (songs && songs.length > 0) {
                            // 只浏览：换展示列表并打开播放列表，当前歌曲继续播、不切歌
                            this.browseList = songs;
                            this.browsePlaylistId = playlistId;
                            this.playlistCounts[playlistId] = songs.length;
                            this.highlightPlaylistEntry(playlistId);
                            this.renderPlaylistList();
                            this.switchView('playlist');
                            this.applyPlaylistSearch();
                            // 切换歌单后台刷新该歌单（全部音乐则逐个刷）
                            if (playlistId === 'all') this.startDynamicRefresh(true);
                            else this.refreshPlaylistDynamic(playlistId);
                        } else {
                            console.warn(`No static data for playlist ${playlistId}`);
                        }
                    });
                    entry.dataset.bound = 'true';
                }
            });
        }

        bindPlaylistSearchEvents() {
            if (this.playlistSearchInput && !this.playlistSearchInput.dataset.bound) {
                this.playlistSearchInput.addEventListener('input', () => {
                    this.playlistSearchQuery = this.playlistSearchInput.value || '';
                    this.applyPlaylistSearch();
                });
                this.playlistSearchInput.dataset.bound = 'true';
            }
        }

        normalizeSearchText(value) {
            return (value || '').toString().trim().toLowerCase().replace(/\s+/g, ' ');
        }

        fuzzyMatchText(source, query) {
            const normalizedSource = this.normalizeSearchText(source);
            const normalizedQuery = this.normalizeSearchText(query);

            if (!normalizedQuery) return true;
            if (normalizedSource.includes(normalizedQuery)) return true;

            let sourceIndex = 0;
            for (const character of normalizedQuery) {
                sourceIndex = normalizedSource.indexOf(character, sourceIndex);
                if (sourceIndex === -1) return false;
                sourceIndex += 1;
            }

            return true;
        }

        matchesPlaylistQuery(item, query) {
            if (!query) return true;
            const keywords = this.normalizeSearchText(query).split(' ').filter(Boolean);
            const target = [item.dataset.search || '', item.querySelector('h3')?.textContent || '', item.querySelector('p')?.textContent || '', ''].join(' ');

            return keywords.every(keyword => this.fuzzyMatchText(target, keyword));
        }

        applyPlaylistSearch() {
            const query = this.playlistSearchInput?.value ?? this.playlistSearchQuery ?? '';
            this.playlistSearchQuery = query;

            const items = document.querySelectorAll('.playlist-item');
            let visibleCount = 0;

            items.forEach(item => {
                const isMatch = this.matchesPlaylistQuery(item, query);
                item.classList.toggle('hidden', !isMatch);
                if (isMatch) visibleCount += 1;
            });

            if (this.playlistEmptyState) {
                this.playlistEmptyState.classList.toggle('hidden', visibleCount > 0);
            }

            // 搜索过滤时禁用拖拽排序
            document.getElementById('playlist-list')?.classList.toggle(
                'music-playlist-searching', !!this.normalizeSearchText(query));
            if (!this.normalizeSearchText(query)) {
                this.scrollActivePlaylistItemIntoView('auto');
            }
        }

        scrollActivePlaylistItemIntoView(behavior = 'smooth') {
            if (this.browseList !== this.playlist) return;
            const activeItem = this.playlistContainer?.querySelector('.playlist-item.active:not(.hidden)');
            if (!activeItem) return;

            requestAnimationFrame(() => {
                activeItem.scrollIntoView({ behavior, block: 'center', inline: 'nearest' });
            });
        }

        highlightPlaylistEntry(playlistId) {
            const entries = document.querySelectorAll('.playlist-entry-item');
            if (!entries.length) return;

            const activeColor = getComputedStyle(document.documentElement).getPropertyValue('--p').trim();

            entries.forEach(e => {
                const isTarget = e.dataset.playlistId === playlistId;
                if (isTarget) {
                    e.classList.add('playlist-active', 'border-0');
                    e.classList.remove('border', 'border-transparent', 'hover:bg-black/5', 'dark:hover:bg-white/5', 'hover:border-neu-border/50');
                    e.style.backgroundColor = `oklch(${activeColor} / 0.15)`;
                    e.style.color = '';
                    const svg = e.querySelector('svg');
                    const h3 = e.querySelector('h3');
                    const span = e.querySelector('span');
                    if (svg) { svg.style.color = `oklch(${activeColor})`; svg.classList.remove('text-neu-text-muted'); }
                    if (h3) { h3.style.color = `oklch(${activeColor})`; h3.classList.remove('text-neu-text'); }
                    if (span) {
                        span.style.color = `oklch(${activeColor})`;
                        span.classList.remove('text-neu-text-muted');
                        if (this.playlistCounts[playlistId]) {
                            span.textContent = `${this.playlistCounts[playlistId]}首`;
                        }
                    }
                } else {
                    e.classList.remove('playlist-active', 'border-0');
                    e.classList.add('border', 'border-transparent', 'hover:bg-black/5', 'dark:hover:bg-white/5', 'hover:border-neu-border/50');
                    e.style.backgroundColor = '';
                    e.style.color = '';
                    const svg = e.querySelector('svg');
                    const h3 = e.querySelector('h3');
                    const span = e.querySelector('span');
                    if (svg) { svg.style.color = ''; svg.classList.add('text-neu-text-muted'); }
                    if (h3) { h3.style.color = ''; h3.classList.add('text-neu-text'); }
                    if (span) { span.style.color = ''; span.classList.add('text-neu-text-muted'); }
                }
            });
            // Auto-scroll active entry into view
            const activeEntry = document.querySelector('.playlist-entry-item.playlist-active');
            if (activeEntry) {
                activeEntry.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }

        renderPlaylistList() {
            const playlistListEl = document.getElementById('playlist-list');
            if (!playlistListEl) return;
            const browsingQueue = this.browseList === this.playlist;
            playlistListEl.innerHTML = this.browseList.map((song, index) => `
                <li class="playlist-item group relative flex items-center gap-3 p-3 rounded-2xl hover:bg-black/5 dark:hover:bg-white/5 border border-transparent cursor-pointer ${browsingQueue && index === this.currentIndex ? 'active border-neu-accent bg-black/5 dark:bg-white/5' : ''}" data-index="${index}" data-drag-row data-search="${(song.title || '').replace(/"/g, '&quot;')} ${(song.artist || '').replace(/"/g, '&quot;')}">
                    <span class="font-mono text-neu-text-muted text-sm font-bold w-6 text-center group-hover:text-neu-accent">${String(index + 1).padStart(2, '0')}</span>
                    <div class="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-neu-border/50">
                        <img src="${song.cover || ''}" width="48" height="48" class="w-full h-full object-cover" alt="cover" loading="lazy" decoding="async" draggable="false"/>
                        <div class="absolute inset-0 bg-black/10 flex items-center justify-center opacity-0 group-[.active]:opacity-100 transition-opacity">
                            <div class="w-1.5 h-4 gap-0.5 flex items-end justify-center">
                                <div class="w-0.5 bg-white h-2 animate-pulse"></div>
                                <div class="w-0.5 bg-white h-3 animate-pulse delay-75"></div>
                                <div class="w-0.5 bg-white h-1 animate-pulse delay-150"></div>
                            </div>
                        </div>
                    </div>
                    <div class="flex-1 min-w-0 flex flex-col justify-center gap-1">
                        <h3 class="font-bold text-neu-text truncate text-sm leading-none">${song.title || 'Unknown'}</h3>
                        <p class="text-[11px] text-neu-text-muted truncate uppercase tracking-wider">${song.artist || ''}</p>
                    </div>
                    <button type="button" title="按住拖拽排序" aria-label="拖拽排序" class="playlist-drag-handle am-noselect flex h-11 w-11 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-xl text-neu-text-muted/50 transition-colors hover:bg-black/5 hover:text-neu-text active:cursor-grabbing dark:hover:bg-white/5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg>
                    </button>
                </li>
            `).join('');
            this.bindPlaylistEvents();
            this.applyPlaylistSearch();
        }


        /** 归一化 API 返回歌曲（与 scripts/fetch-music.mjs 一致）：
         *  QQ 只保留 songmid 拼 type=url 现取地址，绝不存带凭证的占位 url */
        normalizeFetchedSong(song, server) {
            const idOf = u => { try { return new URL(u).searchParams.get('id'); } catch { return null; } };
            const songId = idOf(song.lrc) || idOf(song.url);
            if (!songId || !song.title) return null;
            return {
                title: song.title,
                artist: song.author || '',
                cover: (song.pic || '').replace(/^http:\/\//, 'https://').replace(/\/\/p[1-4]\.music\.126\.net\//, '//p1.music.126.net/'),
                url: `${this.musicApi}?server=${server}&type=url&id=${songId}`,
                lrc: `${this.musicApi}?server=${server}&type=yrc&id=${songId}`,
            };
        }

        songKey(song) { return `${song.title}|${song.artist}`; }

        loadDynamicAdditions() {
            try {
                const raw = localStorage.getItem('ryuchan-music-dynamic-v1');
                const data = raw ? JSON.parse(raw) : null;
                if (!data || typeof data !== 'object') return {};
                for (const id of Object.keys(data)) {
                    if (!Array.isArray(data[id])) delete data[id];
                    else data[id] = data[id].filter(a => a && a.song && a.song.title);
                }
                return data;
            } catch { return {}; }
        }

        persistDynamicAdditions() {
            try { localStorage.setItem('ryuchan-music-dynamic-v1', JSON.stringify(this.dynamicAdditions)); }
            catch { /* localStorage 不可用时仅内存缓存 */ }
        }

        /** 把新增歌按 API 中的位置插入目标数组（已存在的跳过），返回插入数。
         *  网易云「我的喜欢」新歌在歌单顶部，追加到末尾用户根本看不到 */
        insertAdditions(target, additions) {
            if (!Array.isArray(target) || !additions?.length) return 0;
            const seen = new Set(target.map(s => this.songKey(s)));
            let added = 0;
            for (const { index, song } of [...additions].sort((a, b) => a.index - b.index)) {
                const key = this.songKey(song);
                if (seen.has(key)) continue;
                seen.add(key);
                target.splice(Math.max(0, Math.min(index, target.length)), 0, song);
                added += 1;
            }
            return added;
        }

        /** 把新歌增量追加进目标数组（全部音乐用，跨歌单去重），返回新增数 */
        appendNewSongs(target, fresh) {
            if (!Array.isArray(target)) return 0;
            const seen = new Set(target.map(s => this.songKey(s)));
            let added = 0;
            for (const song of fresh) {
                const key = this.songKey(song);
                if (!seen.has(key)) { seen.add(key); target.push(song); added += 1; }
            }
            return added;
        }

        allAdditionSongs() {
            const seen = new Set(); const songs = [];
            for (const additions of Object.values(this.dynamicAdditions)) {
                for (const { song } of additions) {
                    const key = this.songKey(song);
                    if (!seen.has(key)) { seen.add(key); songs.push(song); }
                }
            }
            return songs;
        }

        /** 初始播放队列（全部音乐）带上缓存的新增歌，首页迷你播放器也有 */
        applyAdditionsToAllQueue() {
            if (this.activePlaylistId === 'all') this.appendNewSongs(this.playlist, this.allAdditionSongs());
        }

        /** 全部音乐是各歌单的虚拟合并项（同 2025blog mergeAll）：按歌单顺序
         *  拼接、跨歌单 title|artist 去重重建，新歌落在所属歌单段内。
         *  之前只把新歌 append 到全部音乐末尾，计数涨了但列表顶部看不到，
         *  用户以为没同步。原地替换数组，浏览列表/播放队列引用不失效；
         *  队列重建时当前歌索引随移，不打断播放。返回全部音乐长度变化。 */
        rebuildAllSongs() {
            if (!Array.isArray(this.playlistSongs.all)) this.playlistSongs.all = [];
            const beforeLen = this.playlistSongs.all.length;
            const seen = new Set();
            const merged = [];
            for (const [id, songs] of Object.entries(this.playlistSongs)) {
                if (id === 'all' || !Array.isArray(songs)) continue;
                for (const song of songs) {
                    const key = this.songKey(song);
                    if (!seen.has(key)) { seen.add(key); merged.push(song); }
                }
            }
            const replace = (target) => { target.length = 0; target.push(...merged); };
            replace(this.playlistSongs.all);
            if (this.activePlaylistId === 'all' && this.playlist !== this.playlistSongs.all) {
                const before = this.playlist[this.currentIndex];
                replace(this.playlist);
                const idx = before ? this.playlist.findIndex(s => this.songKey(s) === this.songKey(before)) : -1;
                if (idx >= 0) this.currentIndex = idx;
            }
            if (this.browsePlaylistId === 'all' && this.browseList !== this.playlistSongs.all
                && this.browseList !== this.playlist) {
                replace(this.browseList);
            }
            return merged.length - beforeLen;
        }

        /** 静态快照重解析后把动态新增歌合并回去：各歌单按 API 位置插入、
         *  全部音乐追加、播放队列同步（插入点在当前歌之前时索引随移，不打断播放）。
         *  已进入静态快照的新增歌顺手从缓存里清掉。 */
        applyDynamicAdditions() {
            this.staticSongKeys = {};
            for (const [id, songs] of Object.entries(this.playlistSongs)) {
                if (Array.isArray(songs)) this.staticSongKeys[id] = new Set(songs.map(s => this.songKey(s)));
            }
            let pruned = false;
            for (const [id, additions] of Object.entries(this.dynamicAdditions)) {
                const staticKeys = this.staticSongKeys[id];
                if (staticKeys) {
                    const kept = additions.filter(a => !staticKeys.has(this.songKey(a.song)));
                    if (kept.length !== additions.length) { this.dynamicAdditions[id] = kept; pruned = true; }
                }
                if (!Array.isArray(this.playlistSongs[id])) this.playlistSongs[id] = [];
                this.insertAdditions(this.playlistSongs[id], this.dynamicAdditions[id]);
            }
            if (pruned) this.persistDynamicAdditions();
            // 有动态新增歌时按歌单段重建全部音乐（计数/列表/队列同步）；
            // 无新增时不动，保留用户对全部音乐的拖拽顺序
            if (this.allAdditionSongs().length) this.rebuildAllSongs();
            else if (!Array.isArray(this.playlistSongs.all)) this.playlistSongs.all = [];
            // 播放队列与歌单缓存不是同一数组时同步新增歌
            if (this.activePlaylistId !== 'all' && this.playlist !== this.playlistSongs[this.activePlaylistId]) {
                const before = this.playlist[this.currentIndex];
                this.insertAdditions(this.playlist, this.dynamicAdditions[this.activePlaylistId] || []);
                const idx = before ? this.playlist.findIndex(s => this.songKey(s) === this.songKey(before)) : -1;
                if (idx >= 0) this.currentIndex = idx;
            }
        }

        updatePlaylistCountDom(playlistId) {
            const count = this.playlistSongs[playlistId]?.length;
            if (count == null) return;
            this.playlistCounts[playlistId] = count;
            const entry = document.querySelector(`.playlist-entry-item[data-playlist-id="${playlistId}"] span`);
            if (entry) entry.textContent = `${count}首`;
        }

        /** 后台刷新单个歌单：fetch 后把快照外的新歌按 API 位置合并进该歌单、
         *  全部音乐、浏览列表与播放队列，并持久化到 localStorage。
         *  计数与列表同源（playlistSongs），不打断播放。失败保留快照+缓存。 */
        async refreshPlaylistDynamic(playlistId, force = false) {
            const pl = this.musicPlaylists.find(p => String(p.id) === String(playlistId));
            if (!pl) return 0;
            const now = Date.now();
            if (!force && now - (this.dynamicRefreshAt[playlistId] || 0) < 30000) return 0;
            this.dynamicRefreshAt[playlistId] = now;
            let fresh;
            try {
                const res = await fetch(`${this.musicApi}?server=${pl.server}&type=playlist&id=${pl.id}`,
                    { signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
                if (!res.ok) return 0;
                const data = await res.json();
                if (!Array.isArray(data)) return 0;
                fresh = data.map(s => this.normalizeFetchedSong(s, pl.server)).filter(Boolean);
            } catch { return 0; }
            if (!fresh.length) return 0;

            // 快照外的新歌（带 API 位置）即动态增量，持久化后切页/刷新立即恢复
            const staticKeys = this.staticSongKeys[playlistId] || new Set();
            const additions = fresh
                .map((song, index) => ({ index, song }))
                .filter(({ song }) => !staticKeys.has(this.songKey(song)));
            this.dynamicAdditions[playlistId] = additions;
            this.persistDynamicAdditions();

            if (!Array.isArray(this.playlistSongs[playlistId])) this.playlistSongs[playlistId] = [];
            const added = this.insertAdditions(this.playlistSongs[playlistId], additions);
            // 全部音乐随之重建：新歌进所属歌单段、跨歌单去重（已在其他歌单
            // 里的歌全部音乐不重复计数），浏览/队列在 rebuildAllSongs 内同步
            const addedAll = additions.length ? this.rebuildAllSongs() : 0;
            let browseChanged = this.browsePlaylistId === 'all' && addedAll !== 0;
            if (this.browsePlaylistId === playlistId && this.browseList !== this.playlistSongs[playlistId]) {
                browseChanged = this.insertAdditions(this.browseList, additions) > 0 || browseChanged;
            }
            if (this.activePlaylistId === playlistId && this.playlist !== this.playlistSongs[playlistId]) {
                const before = this.playlist[this.currentIndex];
                this.insertAdditions(this.playlist, additions);
                const idx = before ? this.playlist.findIndex(s => this.songKey(s) === this.songKey(before)) : -1;
                if (idx >= 0) this.currentIndex = idx;
            }
            this.updatePlaylistCountDom(playlistId);
            this.updatePlaylistCountDom('all');
            if (added > 0 || addedAll > 0 || browseChanged) {
                if (this.container && (this.browsePlaylistId === playlistId || this.browsePlaylistId === 'all')) {
                    const scrollEl = document.querySelector('.music-playlist-scroll');
                    const top = scrollEl?.scrollTop;
                    this.renderPlaylistList();
                    if (scrollEl && top != null) scrollEl.scrollTop = top;
                }
                window.dispatchEvent(new CustomEvent('ryuchan:music:playlistchange', { detail: { playlistId } }));
            }
            return added;
        }

        /** 音乐页打开后后台逐歌单刷新：单线程、间隔 1.5s 限速（同部署抓取）。
         *  每次进音乐页都可再跑（单歌单 30s 冷却防重复请求），切页回来不丢增量 */
        startDynamicRefresh(force = false) {
            if (this.dynamicRefreshRunning || !this.musicPlaylists.length) return;
            this.dynamicRefreshRunning = true;
            (async () => {
                try {
                    for (const pl of this.musicPlaylists) {
                        await this.refreshPlaylistDynamic(String(pl.id), force);
                        await new Promise(r => setTimeout(r, 1500));
                    }
                } finally { this.dynamicRefreshRunning = false; }
            })();
        }

        /** 点浏览列表里的具体歌曲：该歌单成为播放队列并播放这首 */
        playBrowseSong(index) {
            if (this.browseList !== this.playlist) {
                this.playlist = this.browseList;
                this.activePlaylistId = this.browsePlaylistId;
            }
            this.loadSong(index, true);
        }

        /**
         * 播放列表拖拽排序：右侧手柄 pointer 驱动，拖动中只用 transform
         * 移动被拖行与让位行（零重渲染），松手才提交顺序。长列表也跟手。
         * 搜索过滤时手柄隐藏，不会触发。
         */
        bindPlaylistDrag() {
            const listEl = document.getElementById('playlist-list');
            if (!listEl || listEl.dataset.dragBound) return;
            listEl.dataset.dragBound = 'true';
            const scrollEl = listEl.closest('.music-playlist-scroll') || listEl.parentElement;

            listEl.addEventListener('pointerdown', (e) => {
                const handle = e.target.closest('.playlist-drag-handle');
                if (!handle) return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                const row = handle.closest('[data-drag-row]');
                const rows = Array.from(listEl.querySelectorAll('[data-drag-row]'));
                const from = rows.indexOf(row);
                if (from < 0) return;
                e.preventDefault();

                const pitch = rows.length > 1 ? rows[1].offsetTop - rows[0].offsetTop : row.offsetHeight;
                const drag = {
                    from, to: from, startY: e.clientY, lastY: e.clientY,
                    scrollStart: scrollEl.scrollTop, pitch: pitch > 0 ? pitch : row.offsetHeight,
                    rows, raf: 0,
                };
                row.style.transition = 'none';
                row.style.zIndex = '20';
                row.style.boxShadow = '0 10px 28px rgba(0, 0, 0, 0.35)';
                row.style.willChange = 'transform';

                const applyDrag = (clientY) => {
                    const dy = clientY - drag.startY + (scrollEl.scrollTop - drag.scrollStart);
                    rows[drag.from].style.transform = `translate3d(0, ${dy}px, 0) scale(1.01)`;
                    const to = Math.max(0, Math.min(rows.length - 1, drag.from + Math.round(dy / drag.pitch)));
                    if (to === drag.to) return;
                    const prev = drag.to;
                    drag.to = to;
                    const lo = Math.min(drag.from, prev, to);
                    const hi = Math.max(drag.from, prev, to);
                    for (let i = lo; i <= hi; i++) {
                        if (i === drag.from) continue;
                        const shift = drag.from < i && i <= to ? -drag.pitch : to <= i && i < drag.from ? drag.pitch : 0;
                        rows[i].style.transition = 'transform 180ms ease';
                        rows[i].style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
                    }
                };
                const onMove = (ev) => { drag.lastY = ev.clientY; applyDrag(ev.clientY); };
                const endDrag = (commit) => {
                    cancelAnimationFrame(drag.raf);
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('pointercancel', onCancel);
                    const lo = Math.min(drag.from, drag.to);
                    const hi = Math.max(drag.from, drag.to);
                    for (let i = lo; i <= hi; i++) {
                        rows[i].style.transform = '';
                        rows[i].style.transition = '';
                        rows[i].style.zIndex = '';
                        rows[i].style.boxShadow = '';
                        rows[i].style.willChange = '';
                    }
                    if (commit && drag.to !== drag.from) this.reorderBrowseList(drag.from, drag.to);
                };
                const onUp = () => endDrag(true);
                const onCancel = () => endDrag(false);
                window.addEventListener('pointermove', onMove, { passive: true });
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onCancel);
                // 拖到列表边缘自动滚动，方便跨长距离
                const tick = () => {
                    const rect = scrollEl.getBoundingClientRect();
                    const edge = 56;
                    let delta = 0;
                    if (drag.lastY < rect.top + edge) delta = -Math.ceil((rect.top + edge - drag.lastY) / 4);
                    else if (drag.lastY > rect.bottom - edge) delta = Math.ceil((drag.lastY - (rect.bottom - edge)) / 4);
                    if (delta !== 0) {
                        scrollEl.scrollTop += delta;
                        applyDrag(drag.lastY);
                    }
                    drag.raf = requestAnimationFrame(tick);
                };
                drag.raf = requestAnimationFrame(tick);
            });
            listEl.addEventListener('dragstart', (e) => e.preventDefault());
        }

        /** 拖拽提交：浏览的正是播放队列时同步队列（当前歌曲索引随之调整），
         *  浏览其他歌单时只调整该歌单顺序，点歌后按新顺序成为队列 */
        reorderBrowseList(fromIndex, toIndex) {
            if (this.browseList === this.playlist) {
                this.reorderPlaylist(fromIndex, toIndex);
                return;
            }
            const [song] = this.browseList.splice(fromIndex, 1);
            this.browseList.splice(toIndex, 0, song);
            this.renderPlaylistList();
        }

        loadSong(index, autoPlay = true) {
            if(index < 0 || index >= this.playlist.length) return;

            this.currentIndex = index;
            const song = this.playlist[index];
            const token = (this.loadToken = (this.loadToken || 0) + 1);
            const shouldPlay = autoPlay || this.isPlaying;

            // 同一首已加载（QQ 解析后 audio.src 是真实地址，与 song.url 不同，
            // 用原始 url 记录比对）：不重置进度
            if (this.loadedSongUrl === song.url && this.audio.src) {
                if (shouldPlay) this.audio.play().catch(e => console.error(e));
            } else {
                this.loadedSongUrl = song.url;
                resolveSongUrl(song).then((url) => {
                    if (token !== this.loadToken) return; // 已切歌，丢弃过期结果
                    this.consecutiveFailures = 0;
                    if (this.audio.src !== url) this.audio.src = url;
                    if (shouldPlay) this.audio.play().catch(e => console.error(e));
                }).catch((e) => {
                    if (token !== this.loadToken) return;
                    console.error('歌曲地址解析失败', song.title, e);
                    this.loadedSongUrl = null;
                    // 解析失败跳下一首，连续失败达列表长度则停，避免死循环
                    this.consecutiveFailures = (this.consecutiveFailures || 0) + 1;
                    if (shouldPlay && this.consecutiveFailures < this.playlist.length) {
                        this.nextSong();
                    }
                });
            }
            
            this.updateUI();
            this.scrollActivePlaylistItemIntoView();
            window.dispatchEvent(new CustomEvent('ryuchan:music:songchange'));
            
             if('mediaSession' in navigator) {
                navigator.mediaSession.metadata = new MediaMetadata({
                    title: song.title || 'Unknown Title',
                    artist: song.artist || 'Unknown Artist',
                    artwork: [{ src: song.cover || '/favicon.svg', sizes: '512x512', type: 'image/png' }]
                });
            }
        }
        
        togglePlay() {
            if (this.audio.paused) {
                this.audio.play();
            } else {
                this.audio.pause();
            }
            window.dispatchEvent(new CustomEvent('ryuchan:music:playchange'));
        }
        
        prevSong() {
            // this.playlist 就是当前播放顺序（随机播放时已在 toggleShuffle 里打乱），
            // 所以上一首 = 列表中的前一首，不再二次随机，保证与实际列表一致
            let newIndex = this.currentIndex - 1;
            if (newIndex < 0) {
                newIndex = this.playlist.length - 1;
            }
            this.loadSong(newIndex, true);
        }
        
        nextSong(isAuto = false) {
            let newIndex;
            if (this.repeatMode === 'one' && isAuto) {
                newIndex = this.currentIndex;
            } else {
                // 同上：随机播放顺序已写入 this.playlist，按列表顺序取下一首
                newIndex = this.currentIndex + 1;
                if (newIndex >= this.playlist.length) {
                    if (this.repeatMode === 'off' && isAuto) {
                        // 自动播放到列表末尾且不循环时停止
                        this.isPlaying = false;
                        this.updateUI();
                        return;
                    }
                    newIndex = 0;
                }
            }
            this.loadSong(newIndex, true);
        }
        
        toggleShuffle() {
            // Toggle Shuffle
            this.isShuffle = !this.isShuffle;
            
            if (this.isShuffle) {
                const currentSong = this.playlist[this.currentIndex];
                const remaining = this.playlist.filter((_, index) => index !== this.currentIndex);
                for (let index = remaining.length - 1; index > 0; index -= 1) {
                    const randomIndex = Math.floor(Math.random() * (index + 1));
                    [remaining[index], remaining[randomIndex]] = [remaining[randomIndex], remaining[index]];
                }
                this.playlist = currentSong ? [currentSong, ...remaining] : remaining;
                this.currentIndex = 0;
                this.repeatMode = 'off';
            } else {
                // Shuffle OFF: Restore to default Sequence Loop
                this.repeatMode = 'all';
            }
            // 播放顺序已改变：重新渲染列表，保证列表项的 data-index 与 this.playlist 顺序一致，
            // 否则点击列表项会播到错误的歌曲
            this.renderPlaylistList();
            this.updateUI();
            window.dispatchEvent(new CustomEvent('ryuchan:music:controlchange'));
        }

        reorderPlaylist(fromIndex, toIndex) {
            if (fromIndex < 0 || toIndex < 0 || fromIndex >= this.playlist.length || toIndex >= this.playlist.length) return;
            const [song] = this.playlist.splice(fromIndex, 1);
            this.playlist.splice(toIndex, 0, song);
            if (this.currentIndex === fromIndex) {
                this.currentIndex = toIndex;
            } else if (fromIndex < this.currentIndex && toIndex >= this.currentIndex) {
                this.currentIndex -= 1;
            } else if (fromIndex > this.currentIndex && toIndex <= this.currentIndex) {
                this.currentIndex += 1;
            }
            // 播放顺序已改变：同上，重渲染列表以保持 data-index 与 this.playlist 一致
            this.renderPlaylistList();
            this.updateUI();
            window.dispatchEvent(new CustomEvent('ryuchan:music:controlchange'));
        }

        toggleRepeat() {
             if (this.isShuffle) {
                 // If dragging from Shuffle -> Turn off Shuffle, go to Sequence
                 this.isShuffle = false;
                 this.repeatMode = 'all'; 
             } else {
                 // Cycle Modes
                 if (this.repeatMode === 'all') {
                     this.repeatMode = 'one';
                 } else if (this.repeatMode === 'one') {
                     this.repeatMode = 'off';
                 } else {
                     this.repeatMode = 'all';
                 }
             }
             this.updateUI();
               window.dispatchEvent(new CustomEvent('ryuchan:music:controlchange'));
        }

        toggleMiniPlayer() {
             // Deprecated in favor of open/close hover
            if (!this.isMiniOpen) {
                this.openMiniPlayer();
            } else {
                this.closeMiniPlayer();
            }
        }

        closeMiniPlayer() {
            this.isMiniOpen = false;
            this.miniCard?.classList.add('opacity-0', 'scale-95', 'pointer-events-none');
            this.miniCard?.classList.remove('opacity-100', 'scale-100', 'pointer-events-auto');
            this.miniFab?.classList.remove('opacity-0', 'pointer-events-none', 'scale-0');
        }

        openMiniPlayer() {
            this.cancelCloseMiniPlayer();
            this.isMiniOpen = true;
            this.miniCard?.classList.remove('opacity-0', 'scale-95', 'pointer-events-none');
            this.miniCard?.classList.add('opacity-100', 'scale-100', 'pointer-events-auto');
            // Do NOT hide FAB completely on hover open, otherwise we can't click it!
            // But checking previous logic: hide if mini is open.
            // If user wants hover effect, FAB must remain visible to be hovered.
            // So we remove the "hide fab" logic.
            // this.miniFab?.classList.add('opacity-0', 'pointer-events-none', 'scale-0');
        }

        scheduleCloseMiniPlayer() {
            this.cancelCloseMiniPlayer();
            this.closeTimer = setTimeout(() => {
                this.closeMiniPlayer();
            }, 300);
        }

        cancelCloseMiniPlayer() {
            if (this.closeTimer) {
                clearTimeout(this.closeTimer);
                this.closeTimer = null;
            }
        }

        switchView(view) {
            if (view === 'playlist') {
                this.lyricsContainer?.classList.add('hidden');
                this.playlistContainer?.classList.remove('hidden');
                this.btnPlaylist?.classList.remove('text-neu-text-muted');
                this.btnPlaylist?.classList.add('bg-neu-btn-bg', 'text-neu-btn-text', 'shadow-sm');
                this.btnLyrics?.classList.add('text-neu-text-muted');
                this.btnLyrics?.classList.remove('bg-neu-btn-bg', 'text-neu-btn-text', 'shadow-sm');
                this.applyPlaylistSearch();
                this.scrollActivePlaylistItemIntoView();
            } else {
                this.lyricsContainer?.classList.remove('hidden');
                this.playlistContainer?.classList.add('hidden');
                this.btnLyrics?.classList.remove('text-neu-text-muted');
                this.btnLyrics?.classList.add('bg-neu-btn-bg', 'text-neu-btn-text', 'shadow-sm');
                this.btnPlaylist?.classList.add('text-neu-text-muted');
                this.btnPlaylist?.classList.remove('bg-neu-btn-bg', 'text-neu-btn-text', 'shadow-sm');
            }
        }
        
        updateUI() {
             const song = this.playlist[this.currentIndex];
             const coverSrc = song.cover || "";
             
             // --- Update Mini Player ---
             if (this.miniTitle) this.miniTitle.textContent = song.title || "Unknown Title";
             if (this.miniArtist) this.miniArtist.textContent = song.artist || "Unknown Artist";
             if (this.miniCover) this.miniCover.src = coverSrc;
             if (this.miniFabCover) this.miniFabCover.src = coverSrc;

             if (this.isPlaying) {
                 this.miniIconPlay?.classList.add('hidden');
                 this.miniIconPause?.classList.remove('hidden');
                 
                 this.miniFabIconPlay?.classList.add('hidden');
                 this.miniFabIconPause?.classList.remove('hidden');
                 
                 if (this.miniFabSpin) this.miniFabSpin.style.animationPlayState = 'running';
                  // Visualizer animation
                  if(this.visualizerBars) {
                      this.visualizerBars.forEach(bar => {
                          bar.classList.add('animate-pulse');
                          bar.style.height = Math.random() * 12 + 4 + 'px';
                      });
                  }
             } else {
                 this.miniIconPlay?.classList.remove('hidden');
                 this.miniIconPause?.classList.add('hidden');
                 
                 this.miniFabIconPlay?.classList.remove('hidden');
                 this.miniFabIconPause?.classList.add('hidden');

                 if (this.miniFabSpin) this.miniFabSpin.style.animationPlayState = 'paused';
                 if(this.visualizerBars) {
                      this.visualizerBars.forEach(bar => bar.classList.remove('animate-pulse'));
                  }
             }
             
             // --- Update Main Player (if exists) ---
            if (this.container) {
                // Text
                if(this.playerTitle) this.playerTitle.textContent = song.title || "Unknown Title";
                if(this.playerArtist) this.playerArtist.textContent = song.artist || "Unknown Artist";

                // Covers
                if(this.playerCover) this.playerCover.src = coverSrc;
                
                // Shuffle/Repeat State
                this.updateShuffleBtn();
                this.updateRepeatBtn();

                // Play/Pause State
                if (this.isPlaying) {
                    this.iconPlay?.classList.add('hidden');
                    this.iconPause?.classList.remove('hidden');
                    if (this.recordOuter) this.recordOuter.style.animationPlayState = 'running';
                    if (this.recordInner) this.recordInner.style.animationPlayState = 'running';
                    if (this.needle) this.needle.style.transform = 'rotate(30deg)';
                    if (this.statusDot) {
                        this.statusDot.classList.remove('bg-red-400');
                        this.statusDot.classList.add('bg-green-400');
                    }
                    if (this.statusText) this.statusText.textContent = '播放中';
                } else {
                    this.iconPlay?.classList.remove('hidden');
                    this.iconPause?.classList.add('hidden');
                    if (this.recordOuter) this.recordOuter.style.animationPlayState = 'paused';
                    if (this.recordInner) this.recordInner.style.animationPlayState = 'paused';
                    if (this.needle) this.needle.style.transform = 'rotate(0deg)';
                    if (this.statusDot) {
                        this.statusDot.classList.remove('bg-green-400');
                        this.statusDot.classList.add('bg-red-400');
                    }
                    if (this.statusText) this.statusText.textContent = '暂停';
                }
                
                // Update Active Playlist Item（浏览其他歌单时不高亮）
                const items = document.querySelectorAll('.playlist-item');
                items.forEach((item, idx) => {
                    if (this.browseList !== this.playlist) idx = -1;
                    const iconDiv = item.querySelector('.absolute.inset-0.bg-black\\/10'); 
                    const title = item.querySelector('h3');
                    
                    if(idx === this.currentIndex) {
                        item.classList.add('active', 'border-neu-accent', 'bg-black/5', 'dark:bg-white/5');
                        item.classList.remove('border-transparent');
                        if(iconDiv) iconDiv.classList.remove('opacity-0');
                        if(title) title.classList.add('text-neu-accent');
                    } else {
                        item.classList.remove('active', 'border-neu-accent', 'bg-black/5', 'dark:bg-white/5');
                        item.classList.add('border-transparent');
                        if(iconDiv) iconDiv.classList.add('opacity-0');
                        if(title) title.classList.remove('text-neu-accent');
                    }
                });
            }
        }
        
         updateShuffleBtn() {
            if (this.shuffleBtn) {
                if (this.isShuffle) {
                    this.shuffleBtn.style.color = 'oklch(var(--p))';
                    this.shuffleBtn.classList.remove('text-neu-text-muted');
                } else {
                    this.shuffleBtn.style.color = '';
                    this.shuffleBtn.classList.add('text-neu-text-muted');
                }
            }
        }
        
        updateRepeatBtn() {
             if (this.repeatBtn) {
                // Highlight if 'all' or 'one'
                if (this.repeatMode === 'all' || this.repeatMode === 'one') {
                     this.repeatBtn.style.color = 'oklch(var(--p))';
                     this.repeatBtn.classList.remove('text-neu-text-muted');
                } else {
                     this.repeatBtn.style.color = '';
                     this.repeatBtn.classList.add('text-neu-text-muted');
                }
                
                // Optional: We could try to show visual distinction for 'one'
                // But without icon changing support, highlighting is the primary request.
            }
        }

        updateProgress() {
            if(!this.audio) return;
            // Stop updating UI if user is dragging progress bar
            if(this.isDraggingProgress) return;
            
            const { currentTime, duration } = this.audio;
            // Only update if UI exists
            if(this.currentTimeEl) this.currentTimeEl.textContent = this.formatTime(currentTime);
            if(this.totalTimeEl && duration) this.totalTimeEl.textContent = this.formatTime(duration);
            
            if(this.progressBar && duration) {
                const percent = (currentTime / duration) * 100;
                this.progressBar.style.width = `${percent}%`;
            }

            
             // Visualizer animation
             if(this.isPlaying && this.visualizerBars) {
                  this.visualizerBars.forEach(bar => {
                      bar.style.height = (Math.random() * 8 + 4) + 'px';
                  });
              }
        }
        
        formatTime(seconds) {
            if (isNaN(seconds)) return "0:00";
            const min = Math.floor(seconds / 60);
            const sec = Math.floor(seconds % 60);
            return `${min}:${sec.toString().padStart(2, '0')}`;
        }
        
    }
    
    // Initialize Singleton
    if (!window.globalMusicPlayer) {
        window.globalMusicPlayer = new GlobalMusicPlayer();
    } else {
        // HMR Support: When file changes, we need to update the methods of the existing instance
        // or replace the instance while preserving state.
        const oldInstance = window.globalMusicPlayer;
        const newInstance = new GlobalMusicPlayer();
        
        // Preserve State
        newInstance.playlist = oldInstance.playlist;
        newInstance.currentIndex = oldInstance.currentIndex;
        newInstance.isPlaying = oldInstance.isPlaying;
        newInstance.isShuffle = oldInstance.isShuffle;
        newInstance.repeatMode = oldInstance.repeatMode;
        newInstance.browseList = oldInstance.browseList;
        newInstance.browsePlaylistId = oldInstance.browsePlaylistId;
        newInstance.audio = oldInstance.audio;
        newInstance.isMiniOpen = oldInstance.isMiniOpen;
        newInstance.playlistSongs = oldInstance.playlistSongs;
        newInstance.activePlaylistId = oldInstance.activePlaylistId;
        
        // cleanup old events/timers if necessary
        if(oldInstance.closeTimer) clearTimeout(oldInstance.closeTimer);
        
        // Replace
        window.globalMusicPlayer = newInstance;
        window.globalMusicPlayer.handlePageLoad();
    }
}

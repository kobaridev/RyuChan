// 全局音乐播放器（迷你播放器 + 音乐页全屏播放器共用单例）
// 由 GlobalAudio.astro 以初始歌单 JSON 调用 initGlobalAudio
export function initGlobalAudio(initialPlaylist) {
    class GlobalMusicPlayer {
        constructor() {
            // First time init: assume elements are present
            this.playlist = JSON.parse(initialPlaylist);
            this.currentIndex = 0;
            this.isPlaying = false;
            this.isShuffle = false;
            // 'all' = Loop All (Sequential), 'one' = Loop One, 'off' = No Loop (Stop at end)
            this.repeatMode = 'all'; 
            this.lyrics = [];
            this.lrcUrl = "";
            this.lastActiveIndex = -1;
            this.isMiniOpen = false;
            this.hasBoundDocumentClick = false;
            this.closeTimer = null;
            this.isDraggingProgress = false;
            this.isDraggingVolume = false;
            this.playlistCounts = {};
            this.playlistSongs = {};
            this.activePlaylistId = 'all';
            this.playlistSearchQuery = '';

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
                this.bgCover = document.getElementById('player-bg-cover');
                this.playerCover = document.getElementById('player-cover');
                
                this.bindUIEvents();
                // If we have lyrics loaded in memory, render them
                if (this.lyrics.length > 0 && this.lyricsContainer) {
                     this.renderLyrics();
                     this.syncLyrics(this.audio ? this.audio.currentTime : 0);
                } else if(this.lrcUrl) {
                    this.loadLyrics();
                }
                
                // Load static per-playlist songs from build-time data
                const playlistSongsAttr = this.container?.dataset?.playlistSongs;
                if (playlistSongsAttr) {
                    try { this.playlistSongs = JSON.parse(playlistSongsAttr); } catch(e) {}
                }

                this.updatePlaylistDurations();
                this.bindPlaylistEvents();
                this.bindPlaylistSearchEvents();
                this.applyPlaylistSearch();

                // Restore previously selected playlist highlight
                if (this.activePlaylistId) {
                    this.highlightPlaylistEntry(this.activePlaylistId);
                }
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
                item.addEventListener('click', () => {
                   const index = parseInt(item.dataset.index);
                   if(!isNaN(index)) {
                       this.loadSong(index, true);
                   }
                });
            });

            // 歌单列表条目点击 - switch playlist
            const playlistEntries = document.querySelectorAll('.playlist-entry-item');
            playlistEntries.forEach(entry => {
                if (!entry.dataset.bound) {
                    entry.addEventListener('click', async () => {
                        const playlistId = entry.dataset.playlistId;
                        if (!playlistId) return;

                        this.highlightPlaylistEntry(playlistId);

                        // Use build-time static playlist data (with durations)
                        const songs = this.playlistSongs[playlistId];
                        if (songs && songs.length > 0) {
                            this.playlist = songs;
                            this.playlistCounts[playlistId] = songs.length;
                            this.currentIndex = 0;
                            this.renderPlaylistList();
                            this.switchView('playlist');
                            this.loadSong(0, true);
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
            const target = [item.dataset.search || '', item.querySelector('h3')?.textContent || '', item.querySelector('p')?.textContent || '', item.querySelector('.playlist-duration')?.textContent || ''].join(' ');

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

            if (!this.normalizeSearchText(query)) {
                this.scrollActivePlaylistItemIntoView('auto');
            }
        }

        scrollActivePlaylistItemIntoView(behavior = 'smooth') {
            const activeItem = this.playlistContainer?.querySelector('.playlist-item.active:not(.hidden)');
            if (!activeItem) return;

            requestAnimationFrame(() => {
                activeItem.scrollIntoView({ behavior, block: 'center', inline: 'nearest' });
            });
        }

        highlightPlaylistEntry(playlistId) {
            this.activePlaylistId = playlistId;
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
            playlistListEl.innerHTML = this.playlist.map((song, index) => `
                <li class="playlist-item group flex items-center gap-3 p-3 rounded-2xl hover:bg-black/5 dark:hover:bg-white/5 border border-transparent transition-all cursor-pointer ${index === this.currentIndex ? 'active border-neu-accent bg-black/5 dark:bg-white/5' : ''}" data-index="${index}" data-search="${(song.title || '').replace(/"/g, '&quot;')} ${(song.artist || '').replace(/"/g, '&quot;')} ${(song.duration || '').replace(/"/g, '&quot;')}">
                    <span class="font-mono text-neu-text-muted text-sm font-bold w-6 text-center group-hover:text-neu-accent transition-colors">${String(index + 1).padStart(2, '0')}</span>
                    <div class="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-neu-border/50">
                        <img src="${song.cover || ''}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt="cover" loading="lazy"/>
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
                    <div class="text-xs font-mono text-neu-text-muted font-bold playlist-duration" data-song-index="${index}">${song.duration || '--:--'}</div>
                </li>
            `).join('');
            this.bindPlaylistEvents();
        }

        async updatePlaylistDurations() {
             const items = document.querySelectorAll('.playlist-item .playlist-duration');
             this.playlist.forEach((song, index) => {
                if (items[index] && song.duration) {
                    items[index].textContent = song.duration;
                }
             });
        }

        loadSong(index, autoPlay = true) {
            if(index < 0 || index >= this.playlist.length) return;
            
            this.currentIndex = index;
            const song = this.playlist[index];
            
            if (this.audio.src !== song.url && this.audio.src !== new URL(song.url, document.baseURI).href) {
                this.audio.src = song.url;
                this.lrcUrl = song.lrc || (song.url ? song.url.replace(/\.[^/.]+$/, ".lrc") : "");
                this.lyrics = []; // Clear lyrics
                this.hasLyrics = !!song.lrc; // 标记是否有歌词
            }

            if(autoPlay) {
                this.audio.play().catch(e => console.error(e));
            } else {
                 if (this.isPlaying) this.audio.play(); 
            }
            
            this.updateUI();
            this.loadLyrics();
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
                if(this.bgCover) this.bgCover.src = coverSrc;
                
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
                
                // Update Active Playlist Item
                const items = document.querySelectorAll('.playlist-item');
                items.forEach((item, idx) => {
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

            this.syncLyrics(currentTime);
            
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
        
        async loadLyrics() {
             try {
                const currentSong = this.playlist[this.currentIndex];
                
                if(!this.lrcUrl) {
                    // 如果没有生成lrcUrl，则认为是纯音乐
                    if(this.lyricsContainer) {
                        this.lyricsContainer.innerHTML = '<p class="text-neu-text-muted text-sm mt-20">纯音乐，请您欣赏</p>';
                    }
                    return;
                }
                
                // 尝试加载歌词（yrc 逐字格式统一换 lrc；签名过期时换免签接口）
                let lrcUrl = this.lrcUrl.replace("type=yrc", "type=lrc");
                let response = await fetch(lrcUrl).catch(() => null);
                if (!response || !response.ok) {
                    const m = lrcUrl.match(/server=(\w+).*?[?&]id=(\w+)/);
                    if (m) {
                        response = await fetch(`https://api.injahow.cn/meting/?server=${m[1]}&type=lrc&id=${m[2]}`).catch(() => null);
                    }
                }
                if (response && response.ok) {
                    const text = await response.text();
                    this.lyrics = this.parseLyrics(text);
                    // 如果解析后歌词为空，且没有显式设置lrc属性，则认为是纯音乐
                    if (this.lyrics.length === 0 && !currentSong.lrc) {
                        if(this.lyricsContainer) {
                            this.lyricsContainer.innerHTML = '<p class="text-neu-text-muted text-sm mt-20">纯音乐，请您欣赏</p>';
                        }
                        return;
                    }
                    this.renderLyrics();
                } else {
                    // 如果加载失败，且没有显式设置lrc属性，则认为是纯音乐
                    if (!currentSong.lrc) {
                        if(this.lyricsContainer) {
                            this.lyricsContainer.innerHTML = '<p class="text-neu-text-muted text-sm mt-20">纯音乐，请您欣赏</p>';
                        }
                    } else {
                        // 如果有显式设置lrc属性但加载失败，显示加载失败提示
                        if(this.lyricsContainer) this.lyricsContainer.innerHTML = '<p class="text-neu-text-muted text-sm mt-20">Lyrics fetch failed</p>';
                    }
                }
            } catch (e) {
                // console.error("Lyrics load failed", e);
                const currentSong = this.playlist[this.currentIndex];
                // 如果加载出错，且没有显式设置lrc属性，则认为是纯音乐
                if (!currentSong.lrc) {
                    if(this.lyricsContainer) {
                        this.lyricsContainer.innerHTML = '<p class="text-neu-text-muted text-sm mt-20">纯音乐，请您欣赏</p>';
                    }
                } else {
                    // 如果有显式设置lrc属性但加载出错，显示没有歌词提示
                    if(this.lyricsContainer) this.lyricsContainer.innerHTML = '<p class="text-neu-text-muted text-sm mt-20">No lyrics available</p>';
                }
            }
        }
        
        parseLyrics(lrcText) {
            const lines = lrcText.split('\n');
            const result = [];
            const timeReg = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/;

            const tempLines = [];

            for (const line of lines) {
                const cleanLine = line.trim();
                if (!cleanLine) continue;

                const match = timeReg.exec(cleanLine);
                if (match) {
                    const min = parseInt(match[1]);
                    const sec = parseInt(match[2]);
                    const ms = parseInt(match[3].padEnd(3, '0')); 
                    const time = min * 60 + sec + ms / 1000;
                    
                    let textInfo = cleanLine.replace(timeReg, '').trim();

                    // Attempt to parse word-level sync if present <mm:ss.xx>
                    // Ex: <00:01.00>word
                    const wordLevelReg = /<(\d{2}):(\d{2})\.(\d{2,3})>([^<]*)/g;
                    const words = [];
                    let wordMatch;
                    let hasWordLevel = false;

                    while ((wordMatch = wordLevelReg.exec(textInfo)) !== null) {
                        hasWordLevel = true;
                        const wMin = parseInt(wordMatch[1]);
                        const wSec = parseInt(wordMatch[2]);
                        const wMs = parseInt(wordMatch[3].padEnd(3, '0'));
                        const wTime = wMin * 60 + wSec + wMs / 1000;
                        const wText = wordMatch[4];
                        if (wText) { // Ignore empty words
                            words.push({ time: wTime, text: wText });
                        }
                    }

                    // Remove all <...> tags to get the pure text for standard rendering
                    let cleanText = textInfo.replace(/<\d{2}:\d{2}\.\d{2,3}>/g, '');

                    tempLines.push({
                        time,
                        text: cleanText,
                        words: hasWordLevel ? words : null,
                        original: cleanLine
                    });
                }
            }

            for (let i = 0; i < tempLines.length; i++) {
                const current = tempLines[i];
                result.push({
                    time: current.time,
                    text: current.text,
                    words: current.words
                });
            }

            return result;
        }

        renderLyrics() {
            if (!this.lyricsContainer) return;
            
            const html = this.lyrics.map((line, index) => {
                let lineHTML = '';
                
                if (line.words && line.words.length > 0) {
                     // Support word-by-word
                     let wordHtml = line.words.map((w) => {
                          return `<span class="lyric-word transition-colors duration-150 inline-block" data-time="${w.time}">${w.text}</span>`;
                     }).join('');
                     lineHTML += `<div>${wordHtml}</div>`;
                } else {
                     lineHTML += `<div>${line.text}</div>`;
                }

                return `<div class="lyric-line transition-all duration-300 py-2 leading-6 text-neu-text-muted hover:text-neu-text cursor-pointer text-sm font-medium tracking-wide text-center" data-time="${line.time}" data-index="${index}"><div class="lyric-line-inner">${lineHTML}</div></div>`;
            }).join('');
            
            this.lyricsContainer.innerHTML = `<div class="py-[50%] flex flex-col items-center w-full space-y-2">${html}</div>`; 
            
            const lines = this.lyricsContainer.querySelectorAll('.lyric-line');
            lines.forEach((lineElement) => {
                lineElement.addEventListener('click', () => {
                   const time = parseFloat(lineElement.getAttribute('data-time'));
                   if(this.audio) {
                       this.audio.currentTime = time;
                       if (this.audio.paused) this.togglePlay();
                   }
                });
            });
        }
        
        syncLyrics(currentTime) {
             if (!this.lyrics.length || !this.lyricsContainer) return;
            
            // Find current active line
            let activeIndex = -1;
            for (let i = 0; i < this.lyrics.length; i++) {
                if (currentTime >= this.lyrics[i].time) {
                    activeIndex = i;
                } else {
                    break;
                }
            }
            
            const lines = this.lyricsContainer.querySelectorAll('.lyric-line');

            if (activeIndex !== -1 && activeIndex !== this.lastActiveIndex) {
                 this.lastActiveIndex = activeIndex;

                lines.forEach((line, idx) => {
                    if (idx !== activeIndex) {
                         // Reset classes
                        line.className = 'lyric-line transition-all duration-150 py-2 leading-6 text-neu-text-muted hover:text-neu-text cursor-pointer text-sm font-medium tracking-wide text-center';
                         // Reset words in inactive lines
                         const words = line.querySelectorAll('.lyric-word');
                        words.forEach(w => w.classList.remove('text-neu-accent', 'lyric-word-active'));
                    }
                });
                
                const activeLine = lines[activeIndex];
                if (activeLine) {
                    activeLine.className = 'lyric-line transition-all duration-150 py-2 leading-6 cursor-pointer text-sm font-medium tracking-wide text-neu-text lyric-active text-center';
                    
                    // Manual scroll calculation
                    const containerHeight = this.lyricsContainer.clientHeight;
                    const lineTop = activeLine.offsetTop;
                    const lineHeight = activeLine.clientHeight;
                    
                    const scrollTarget = lineTop - (containerHeight / 2) + (lineHeight / 2);

                    this.lyricsContainer.scrollTo({
                        top: scrollTarget,
                        behavior: 'smooth'
                    });
                }
            }

            // Sync words within the active line
            if (activeIndex !== -1) {
                const activeLine = lines[activeIndex];
                if (activeLine) {
                    const words = activeLine.querySelectorAll('.lyric-word');
                    words.forEach(word => {
                        const wordTime = parseFloat(word.getAttribute('data-time'));
                        if (currentTime >= wordTime) {
                            word.classList.add('text-neu-accent', 'lyric-word-active');
                            word.classList.remove('text-neu-text');
                        } else {
                            word.classList.remove('text-neu-accent', 'lyric-word-active');
                            word.classList.add('text-neu-text');
                        }
                    });
                }
            }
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
        newInstance.lyrics = oldInstance.lyrics;
        newInstance.lrcUrl = oldInstance.lrcUrl;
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

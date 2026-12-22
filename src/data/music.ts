export interface MusicItem {
    title: string;
    artist: string;
    cover: string;
    url: string;
    lrc?: string;
}

/**
 * 歌曲数据为静态快照 './music.json'（含各歌单歌曲）以及配置中的自定义歌单。
 * 不再构建时抓取：更新歌单时手动替换 music.json 即可。
 */
import musicData from './music.json';

const raw: any = musicData;
const musicList: MusicItem[] = Array.isArray(raw) ? raw : (raw.songs || []);

export { musicList };

export const playlistCounts: Record<string, number> = Array.isArray(raw) ? {} : (raw.playlistCounts || {});

export const playlistSongs: Record<string, MusicItem[]> = Array.isArray(raw) ? {} : (raw.playlistSongs || {});

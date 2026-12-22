/**
 * 手动抓取音乐歌单静态快照到 src/data/music.json
 * 用法：pnpm fetch:music（不挂构建，歌单没更新就不跑）
 * 按 ryuchan.config.yaml 的 music.playlists 配置，从 music.api 逐个歌单慢速拉
 * （间隔 1.5s，避免触发 API 限速）；失败的歌单保留旧快照里的数据。
 * 内容与旧快照相同则不写文件（不产生 git diff）。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src', 'data', 'music.json')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const config = yaml.load(await readFile(join(ROOT, 'ryuchan.config.yaml'), 'utf8'))
const API = config.music?.api || 'https://music.kobari.de5.net/api'
const playlists = config.music?.playlists || []

let old = {}
let oldText = ''
try {
	oldText = await readFile(OUT, 'utf8')
	old = JSON.parse(oldText)
} catch {}

/** 把 API 返回的 pic/url/lrc 归一化：只留 server/type/id，lrc 改逐字 yrc，QQ 只存 songmid 不存带凭证的播放地址 */
function normalize(song, server) {
	const idOf = u => {
		try { return new URL(u).searchParams.get('id') } catch { return null }
	}
	const picId = idOf(song.pic) || song.pic?.match(/(\d+)\.jpg/)?.[1] || song.pic?.match(/M000([A-Za-z0-9]+)\.jpg/)?.[1]
	const songId = idOf(song.lrc) || idOf(song.url)
	return {
		title: song.title,
		artist: song.author,
		cover: picId ? `${API}?server=${server}&type=pic&id=${picId}` : (song.pic?.replace(/^http:\/\//, 'https://') ?? ''),
		url: songId ? `${API}?server=${server}&type=url&id=${songId}` : song.url,
		lrc: songId ? `${API}?server=${server}&type=yrc&id=${songId}` : song.lrc
	}
}

const playlistSongs = {}
const playlistCounts = {}
for (const pl of playlists) {
	if (pl.type === 'custom' || !pl.server) {
		playlistSongs[pl.id] = old.playlistSongs?.[pl.id] ?? []
		playlistCounts[pl.id] = playlistSongs[pl.id].length
		continue
	}
	try {
		const res = await fetch(`${API}?server=${pl.server}&type=playlist&id=${pl.id}`)
		if (!res.ok) throw new Error(String(res.status))
		const data = await res.json()
		if (!Array.isArray(data) || data.length === 0) throw new Error('空响应')
		playlistSongs[pl.id] = data.map(s => normalize(s, pl.server))
		console.log(`${pl.name}: ${playlistSongs[pl.id].length} 首`)
	} catch (e) {
		playlistSongs[pl.id] = old.playlistSongs?.[pl.id] ?? []
		console.warn(`${pl.name}: 抓取失败(${e.message})，保留旧快照 ${playlistSongs[pl.id].length} 首`)
	}
	playlistCounts[pl.id] = playlistSongs[pl.id].length
	await sleep(1500)
}

const songs = playlists.flatMap(pl => playlistSongs[pl.id] ?? [])
const next = { songs, playlistCounts, playlistSongs }
if (old._urlFingerprint) next._urlFingerprint = old._urlFingerprint
if (old._configFingerprint) next._configFingerprint = old._configFingerprint

const nextText = JSON.stringify(next, null, 4) + '\n'
if (nextText === oldText) {
	console.log('歌单无更新，music.json 未改动')
} else {
	await writeFile(OUT, nextText)
	console.log(`已更新 src/data/music.json，共 ${songs.length} 首`)
}

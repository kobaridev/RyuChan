/**
 * 抓取音乐歌单静态快照到 src/data/music.json
 * 用法：pnpm fetch:music 手动跑；prebuild/prebuild:worker 挂构建，部署时自动抓。
 * 按 ryuchan.config.yaml 的 music.playlists 配置，从 music.api 逐个歌单慢速拉
 * （间隔 1.5s，避免触发 API 限速）；失败的歌单保留旧快照里的数据。
 * 内容与旧快照相同则不写文件（不产生 git diff）。
 * 任何失败都不阻断构建：保留旧快照并以 exit 0 结束，只在日志里警告。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src', 'data', 'music.json')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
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
		const songId = idOf(song.lrc) || idOf(song.url)
		return {
			title: song.title,
			artist: song.author,
			// pic 是网易/QQ 的 CDN 直链，必须原样保留：type=pic 的 id 是歌曲 id，
			// 把图片文件名当 id 拼会 500/404（曾导致全站没封面）
			// 网易封面 CDN 主机 p1-p4 随机返回，统一成 p1，避免每次抓取都误报更新
			cover: song.pic?.replace(/^http:\/\//, 'https://').replace(/\/\/p[1-4]\.music\.126\.net\//, '//p1.music.126.net/') ?? '',
			url: songId ? `${API}?server=${server}&type=url&id=${songId}` : song.url,
			lrc: songId ? `${API}?server=${server}&type=yrc&id=${songId}` : song.lrc
		}
	}

	console.log(`[fetch:music] 开始抓取 ${playlists.length} 个歌单（${API}）`)
	const playlistSongs = {}
	const playlistCounts = {}
	const updated = []
	for (const pl of playlists) {
		if (pl.type === 'custom' || !pl.server) {
			playlistSongs[pl.id] = old.playlistSongs?.[pl.id] ?? []
			playlistCounts[pl.id] = playlistSongs[pl.id].length
			continue
		}
		try {
			const res = await fetch(`${API}?server=${pl.server}&type=playlist&id=${pl.id}`, { signal: AbortSignal.timeout(15000) })
			if (!res.ok) throw new Error(String(res.status))
			const data = await res.json()
			if (!Array.isArray(data) || data.length === 0) throw new Error('空响应')
			playlistSongs[pl.id] = data.map(s => normalize(s, pl.server))
			const changed = JSON.stringify(playlistSongs[pl.id]) !== JSON.stringify(old.playlistSongs?.[pl.id] ?? [])
			if (changed) updated.push(pl.name)
			console.log(`[fetch:music] ${pl.name}: ${playlistSongs[pl.id].length} 首${changed ? '（有更新）' : ''}`)
		} catch (e) {
			playlistSongs[pl.id] = old.playlistSongs?.[pl.id] ?? []
			console.warn(`[fetch:music] ${pl.name}: 抓取失败(${e.message})，保留旧快照 ${playlistSongs[pl.id].length} 首`)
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
		console.log('[fetch:music] 歌单无更新，music.json 未改动')
	} else {
		await writeFile(OUT, nextText)
		console.log(`[fetch:music] 已更新 src/data/music.json（更新歌单：${updated.join('、') || '无'}），共 ${songs.length} 首`)
	}
}

try {
	await main()
} catch (e) {
	// 挂在 prebuild 上：抓取任何失败都不能阻断部署，保留旧快照继续构建
	console.warn(`[fetch:music] 抓取失败(${e.message})，保留旧快照，继续构建`)
}

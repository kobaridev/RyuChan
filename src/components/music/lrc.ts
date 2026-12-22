import type { LyricLine, LyricPlayerBase, LyricWord, OptimizeLyricOptions } from "@applemusic-like-lyrics/core";

/* AMLL LyricPlayer 共享配置（全屏与非全屏歌词 tab 同一套动画）：
 * 必须是模块级常量——amll-react 内部 effect 依赖这些 props 的引用，
 * 组件内每次渲染新建对象字面量会反复重建歌词布局，产生抖动。 */
export const LYRIC_OPTIMIZE_OPTIONS: OptimizeLyricOptions = {
  normalizeSpaces: true,
  resetLineTimestamps: true,
  cleanUnintentionalOverlaps: true,
  tryAdvanceStartTime: true,
};
export const LYRIC_POS_X_SPRING = { mass: 1, damping: 16, stiffness: 180, soft: false };
/* 上下动画加强：刚度↑位移更快、阻尼↓带过冲回弹，行切换的上下位移感更足 */
export const LYRIC_POS_Y_SPRING = { mass: 1, damping: 13, stiffness: 170, soft: false };
/* 缩放弹簧更弹：当前行放大/非当前行缩小的对比切换更明显 */
export const LYRIC_SCALE_SPRING = { mass: 1, damping: 10, stiffness: 160, soft: false };

/**
 * 点击歌词行 / seek 后直接定位到目标行，不走弹簧长距离滚动：
 * 只 setCurrentTime 时 AMLL 会用弹簧把歌词一行行滚过去，跨度大时要几秒才到位。
 * resetScroll 清掉用户手动滚动状态，calcLayout(sync, force) 绕过弹簧强制落位。
 * 正常播放逐行滚动不走这里，动画保持不变。
 */
export function snapLyricToTime(amll: LyricPlayerBase | undefined, ms: number) {
  if (!amll) return;
  const target = Math.max(0, Math.round(ms));
  amll.setCurrentTime(target, true);
  amll.resetScroll();
  void amll.calcLayout(true, true);
}

export interface AppleMusicSong {
  url: string;
  cover: string;
  title: string;
  artist: string;
  lrc?: string;
  album?: string;
}

export interface AppleMusicPlaylist {
  id: string;
  name: string;
  server?: 'netease' | 'tencent';
}

function normalizeSearchText(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function fuzzyMatchText(source: string, query: string): boolean {
  const normalizedSource = normalizeSearchText(source);
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  if (normalizedSource.includes(normalizedQuery)) return true;

  let sourceIndex = 0;
  for (const character of normalizedQuery.replace(/\s/g, "")) {
    sourceIndex = normalizedSource.indexOf(character, sourceIndex);
    if (sourceIndex === -1) return false;
    sourceIndex += 1;
  }
  return true;
}

/** 搜索歌曲标题或歌手，支持多关键词和字符顺序模糊匹配。 */
export function matchesSongQuery(song: AppleMusicSong, query: string): boolean {
  const keywords = normalizeSearchText(query).split(" ").filter(Boolean);
  if (keywords.length === 0) return true;
  const source = `${song.title} ${song.artist}`;
  return keywords.every((keyword) => fuzzyMatchText(source, keyword));
}

const timeTagRe = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const metaRe = /^\[(ar|ti|al|by|offset|re|ve|au|length):(.*)\]$/i;

/** 从歌曲信息推断歌词地址（优先使用显式 lrc 字段） */
export function lyricsUrlOf(song: AppleMusicSong): string {
  if (song.lrc) return song.lrc;
  if (song.url) return song.url.replace(/\.[^/.]+$/, ".lrc");
  return "";
}

/**
 * 将封面转换为可用于 canvas/WebGL 纹理的地址。
 * 网易云封面带 `Access-Control-Allow-Origin: *`，可直接使用；
 * 但 QQ 音乐封面（y.gtimg.cn）不带 CORS 头，浏览器禁止将其上传到 WebGL 纹理，
 * 导致动态背景渲不出画面（纯黑）。这类封面改走带 CORS 的 images.weserv.nl 代理。
 */
function hostOfUrl(url: string): string {
  try {
    return new URL(url, globalThis.location?.href ?? "http://localhost").hostname;
  } catch {
    return "";
  }
}

/** 将 QQ 音乐封面 URL 的尺寸 token 放大（T002R300x300 → T003R800x800） */
export function highResCoverOf(url: string, size = 800): string {
  if (!url || !/(^|\.)y\.gtimg\.cn$/i.test(hostOfUrl(url))) return url;
  return url.replace(/(T\d{3}R)\d+x\d+(?=[^/]*$)/i, `$1${size}x${size}`);
}

export function coverForTexture(url: string): string {
  if (!url) return url;
  if (/(^|\.)y\.gtimg\.cn$/i.test(hostOfUrl(url))) {
    return `https://images.weserv.nl/?url=${encodeURIComponent(url)}`;
  }
  return url;
}

function padTime(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

/** 将一行歌词转换为单 token，触发 AMLL 的"整行高亮"（非逐字）渲染模式 */
function lineWords(text: string, startTime: number, endTime: number): LyricWord[] {
  const word = text.trim();
  if (!word) return [];
  return [{ startTime, endTime, word }];
}

const chineseRe = /[㐀-䶿一-鿿豈-﫿]/;

/**
 * 拆行尾的译文括号组：从行尾反向做括号配平，取最后一个完整括号组，
 * 内容含中文才认定为 API 合并的译文。这样原文自带的括号和声
 * （如「Ooo, don't you know (Don't you know?) (噢 难道你不知道吗 (不知道吗))」）
 * 保留在原文里，译文内部的嵌套括号也不会把拆分截断。
 * 整行括号（原文为空）不拆。
 */
function splitTrailingTranslation(
  text: string,
): { text: string; translatedLyric: string } | null {
  const trimmed = text.trimEnd();
  const close = trimmed.at(-1);
  if (close !== ")" && close !== "）") return null;
  const open = close === ")" ? "(" : "（";

  let depth = 0;
  for (let i = trimmed.length - 1; i >= 0; i--) {
    if (trimmed[i] === close) depth++;
    else if (trimmed[i] === open && --depth === 0) {
      const original = trimmed.slice(0, i).trim();
      const translatedLyric = trimmed.slice(i + 1, -1).trim();
      // API 合并格式是「原文 (译文)」，要求括号前有空白与原文分隔
      if (!original || !/\s$/.test(trimmed.slice(0, i))) return null;
      if (!translatedLyric || !chineseRe.test(translatedLyric)) return null;
      return { text: original, translatedLyric };
    }
  }
  return null;
}

/**
 * 将标准 LRC 文本解析为 AMLL 播放器所需的 LyricLine[]
 *
 * 每行歌词只包含唯一的 token（整行文本），因此 AMLL 会启用"非逐字"模式：
 * 正在播放的行整体高亮（变亮 + 变清晰），其他行淡化，配合 blur/scale 弹簧动画，
 * 呈现 Apple Music 原生整行歌词的效果（不逐字扫描）。
 */
export function parseLrcToLines(
  lrcText: string,
  songDurationMs = Number.NaN,
): LyricLine[] {
  let offsetMs = 0;
  const entries: { time: number; text: string }[] = [];

  for (const line of lrcText.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean) continue;

    const meta = metaRe.exec(clean);
    if (meta) {
      const key = meta[1].toLowerCase();
      if (key === "offset") {
        offsetMs = Number.parseInt(meta[2], 10) || 0;
      }
      continue;
    }

    const times: number[] = [];
    timeTagRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = timeTagRe.exec(clean)) !== null) {
      const min = Number.parseInt(match[1], 10);
      const sec = Number.parseInt(match[2], 10);
      let ms = 0;
      if (match[3]) {
        ms =
          match[3].length === 2
            ? Number.parseInt(match[3], 10) * 10
            : match[3].length === 1
              ? Number.parseInt(match[3], 10) * 100
              : Number.parseInt(match[3], 10);
      }
      times.push(min * 60_000 + sec * 1000 + ms);
    }

    if (times.length === 0) continue;
    const text = clean.replace(timeTagRe, "").trim();
    for (const t of times) entries.push({ time: t, text });
  }

  entries.sort((a, b) => a.time - b.time);

  // API 普通 lrc 把译文合并成行尾「原文 (译文)」。整首多数行都带行尾括号
  // 才认定是译文合并格式并拆到 translatedLyric（原文大字、译文小字单独一行）；
  // 偶发括号多为原文和声/注释，保持原样。整行括号（如 (Can you...)）不拆。
  const parenCount = entries.filter((e) => splitTrailingTranslation(e.text)).length;
  const mergedTranslation =
    parenCount >= 3 && parenCount >= entries.length * 0.3;

  const hasDuration = Number.isFinite(songDurationMs) && songDurationMs > 0;
  const result: LyricLine[] = [];

  for (let i = 0; i < entries.length; i++) {
    const { time } = entries[i];
    let text = entries[i].text;
    let translatedLyric = "";
    if (mergedTranslation) {
      const split = splitTrailingTranslation(text);
      if (split) {
        text = split.text;
        translatedLyric = split.translatedLyric;
      }
    }
    const startTime = Math.max(0, time + offsetMs);
    const nextTime = i < entries.length - 1 ? entries[i + 1].time : startTime + 5000;
    let endTime = hasDuration ? Math.min(nextTime, songDurationMs) : nextTime;
    endTime = Math.max(endTime, startTime + 100);

    const words = lineWords(text, startTime, endTime);
    if (words.length === 0) continue;

    result.push({
      words,
      translatedLyric,
      romanLyric: "",
      startTime,
      endTime,
      isBG: false,
      isDuet: false,
    });
  }

  return result;
}


const wordLineRe = /^\[(\d+),(\d+)\](.*)$/;
// 网易云 yrc: (start,dur,0)词；QQ qrc: 词(start,dur)
const yrcWordRe = /\((\d+),(\d+),\d+\)([^()]*)/g;
const qrcWordRe = /([^()]*?)\((\d+),(\d+)\)/g;

/** 是否逐字歌词文本（yrc/qrc） */
export function isWordLyric(text: string): boolean {
  return /^\[\d+,\d+\]/m.test(text) && /\(\d+,\d+(?:,\d+)?\)/.test(text);
}

/**
 * 解析逐字歌词（网易云 yrc / QQ qrc）为 AMLL LyricLine[]，每词带起止时间，
 * 触发 AMLL 逐字高亮。文本中附带的普通 lrc 行视为译文，按时间对齐到行。
 */
export function parseWordLyricToLines(text: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const translations: { time: number; text: string }[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // 网易云 yrc 的 JSON 制作人员行：{"t":0,"c":[{"tx":"作词: "},...]}
    if (line.startsWith("{")) {
      try {
        const credit = JSON.parse(line) as { t?: number; c?: { tx?: string }[] };
        const creditText = (credit.c ?? []).map((c) => c.tx ?? "").join("").trim();
        if (creditText && typeof credit.t === "number") {
          lines.push({
            words: [{ startTime: credit.t, endTime: credit.t + 1000, word: creditText }],
            translatedLyric: "",
            romanLyric: "",
            startTime: credit.t,
            endTime: credit.t + 1000,
            isBG: false,
            isDuet: false,
          });
        }
      } catch { /* 忽略无法解析的行 */ }
      continue;
    }

    const wordLine = wordLineRe.exec(line);
    if (wordLine) {
      const startTime = Number(wordLine[1]);
      const endTime = startTime + Number(wordLine[2]);
      const body = wordLine[3];
      const words: LyricWord[] = [];
      if (/^\(\d+,\d+,\d+\)/.test(body)) {
        yrcWordRe.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = yrcWordRe.exec(body)) !== null) {
          if (!m[3]) continue;
          const ws = Number(m[1]);
          words.push({ startTime: ws, endTime: ws + Number(m[2]), word: m[3] });
        }
      } else {
        qrcWordRe.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = qrcWordRe.exec(body)) !== null) {
          if (!m[1]) continue;
          const ws = Number(m[2]);
          words.push({ startTime: ws, endTime: ws + Number(m[3]), word: m[1] });
        }
      }
      if (words.length > 0) {
        lines.push({
          words,
          translatedLyric: "",
          romanLyric: "",
          startTime,
          endTime: Math.max(endTime, words[words.length - 1].endTime),
          isBG: false,
          isDuet: false,
        });
      }
      continue;
    }

    // 附带的译文 lrc 行
    const timeMatch = /^\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\](.*)$/.exec(line);
    if (timeMatch && timeMatch[4].trim()) {
      const ms = timeMatch[3]
        ? Number(timeMatch[3].padEnd(3, "0"))
        : 0;
      translations.push({
        time: Number(timeMatch[1]) * 60_000 + Number(timeMatch[2]) * 1000 + ms,
        text: timeMatch[4].trim(),
      });
    }
  }

  lines.sort((a, b) => a.startTime - b.startTime);
  // 制作人员行结束时间对齐下一行开始，避免与正文重叠
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].endTime > lines[i + 1].startTime) lines[i].endTime = lines[i + 1].startTime;
    if (lines[i].words.length === 1) lines[i].words[0].endTime = lines[i].endTime;
  }
  for (const trans of translations) {
    let best: LyricLine | null = null;
    let bestDiff = 1000;
    for (const line of lines) {
      const diff = Math.abs(line.startTime - trans.time);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = line;
      }
    }
    if (best && !best.translatedLyric) best.translatedLyric = trans.text;
  }
  return lines;
}

/** 拉取并解析一首歌的歌词：优先逐字（type=yrc），无逐字回退整行 lrc；无歌词返回 null */
export async function fetchLyricLines(
  song: AppleMusicSong,
  signal?: AbortSignal,
): Promise<LyricLine[] | null> {
  const url = lyricsUrlOf(song);
  if (!url) return null;

  const tryFetch = async (target: string): Promise<string | null> => {
    try {
      const res = await fetch(target, { signal });
      return res.ok ? await res.text() : null;
    } catch {
      return null;
    }
  };

  // Meting 歌词地址把 type=lrc 换成 type=yrc 即逐字歌词（无逐字时 API 回退 lrc）
  const wordUrl = url.replace("type=lrc", "type=yrc");
  if (wordUrl !== url) {
    const wordText = await tryFetch(wordUrl);
    if (wordText && isWordLyric(wordText)) {
      const lines = parseWordLyricToLines(wordText);
      if (lines.length > 0) return lines;
    }
    if (wordText) {
      const lines = parseLrcToLines(wordText);
      if (lines.length > 0) return lines;
    }
  }

  const text = await tryFetch(url);
  if (!text) return null;
  // 静态快照里网易歌词地址已是 type=yrc，直接按逐字解析
  if (isWordLyric(text)) {
    const lines = parseWordLyricToLines(text);
    if (lines.length > 0) return lines;
  }
  const lines = parseLrcToLines(text);
  return lines.length > 0 ? lines : null;
}

export { padTime };
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { LyricPlayer, type LyricPlayerRef } from "@applemusic-like-lyrics/react";
import type { LyricLine } from "@applemusic-like-lyrics/core";
import "@applemusic-like-lyrics/core/style.css";
import {
  LYRIC_OPTIMIZE_OPTIONS,
  LYRIC_POS_X_SPRING,
  LYRIC_POS_Y_SPRING,
  LYRIC_SCALE_SPRING,
  fetchLyricLines,
  snapLyricToTime,
  type AppleMusicSong,
} from "./lrc";

/* 非全屏歌词 tab：与全屏同一套 AMLL 动画（弹簧/模糊/缩放/逐字填充），
 * 只适配面板尺寸与主题色：高亮用 daisyUI 主题色 --p（各主题自动适配），
 * AMLL 逐字填充是单色 + mask alpha（已唱 1 / 未唱 .2）。
 * style 必须是模块级常量，原因见 lrc.ts 共享配置注释。 */
const LYRIC_TAB_STYLE = {
  "--amll-lp-color": "oklch(var(--p))",
  "--amll-lp-font-size": "clamp(19px, min(2.4vw, 4.2vh), 29px)",
  "--amll-lp-hover-bg-color": "transparent",
} as CSSProperties;

interface EngineLike {
  playlist: AppleMusicSong[];
  currentIndex: number;
  audio: HTMLAudioElement;
  togglePlay: () => void;
}

function getEngine(): EngineLike | undefined {
  return (window as unknown as { globalMusicPlayer?: EngineLike }).globalMusicPlayer;
}

/**
 * 非全屏歌词 tab（Astro island）：直接用全屏同款 AMLL LyricPlayer，
 * 逐字高亮、译文小字一行、点击行直接定位、手动滚动暂停跟随都由 AMLL 负责。
 * 歌曲变化跟随全局引擎的 ryuchan:music:songchange 事件。
 */
export default function LyricTab() {
  const lyricPlayerRef = useRef<LyricPlayerRef>(null);
  const lastSentTimeRef = useRef(-1);
  const songKeyRef = useRef("");
  const reqRef = useRef<AbortController | null>(null);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  const [playing, setPlaying] = useState(false);

  const loadForCurrent = useCallback(() => {
    const eng = getEngine();
    const song = eng?.playlist[eng.currentIndex];
    if (!song) return;
    const key = song.url || song.lrc || `${song.title}-${song.artist}`;
    if (key === songKeyRef.current) return;
    songKeyRef.current = key;
    reqRef.current?.abort();
    const controller = new AbortController();
    reqRef.current = controller;
    setLyrics([]);
    setState("loading");
    lastSentTimeRef.current = -1;
    void fetchLyricLines(song, controller.signal).then((lines) => {
      if (controller.signal.aborted) return;
      if (lines && lines.length > 0) {
        setLyrics(lines);
        setState("ready");
      } else {
        setLyrics([]);
        setState("none");
      }
    });
  }, []);

  useEffect(() => {
    loadForCurrent();
    const onSongChange = () => loadForCurrent();
    window.addEventListener("ryuchan:music:songchange", onSongChange);
    return () => {
      window.removeEventListener("ryuchan:music:songchange", onSongChange);
      reqRef.current?.abort();
    };
  }, [loadForCurrent]);

  // 逐帧推进 AMLL 歌词动画（与全屏一致：仅毫秒变化时写入）
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const eng = getEngine();
      if (!eng?.audio) return;
      const nowPlaying = !eng.audio.paused;
      setPlaying((prev) => (prev === nowPlaying ? prev : nowPlaying));
      const amll = lyricPlayerRef.current?.lyricPlayer;
      if (!amll) return;
      const ms = Math.round(Math.max(0, eng.audio.currentTime) * 1000);
      if (ms !== lastSentTimeRef.current) {
        lastSentTimeRef.current = ms;
        amll.setCurrentTime(ms);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleLineClick = useCallback(
    (e: { line: { getLine: () => { startTime: number } } }) => {
      const startTime = e.line.getLine().startTime;
      const eng = getEngine();
      if (!eng?.audio || !Number.isFinite(startTime)) return;
      eng.audio.currentTime = Math.max(0, startTime / 1000);
      if (eng.audio.paused) eng.togglePlay();
      /* 点击歌词直接定位：不等 rAF 逐帧喂时间走弹簧长距离滚动，立即落到目标行 */
      snapLyricToTime(lyricPlayerRef.current?.lyricPlayer, startTime);
      lastSentTimeRef.current = Math.max(0, Math.round(startTime));
    },
    [],
  );

  if (state !== "ready") {
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <p className={`text-neu-text-muted text-sm ${state === "loading" ? "animate-pulse" : ""}`}>
          {state === "loading" ? "正在加载歌词…" : "纯音乐，请您欣赏"}
        </p>
      </div>
    );
  }

  return (
    <div className="lyric-tab-amll mask-image-lyrics absolute inset-0 select-none">
      <LyricPlayer
        ref={lyricPlayerRef}
        lyricLines={lyrics}
        playing={playing}
        alignAnchor="center"
        alignPosition={0.42}
        wordFadeWidth={0.6}
        enableSpring
        enableBlur
        enableScale
        linePosYSpringParams={LYRIC_POS_Y_SPRING}
        linePosXSpringParams={LYRIC_POS_X_SPRING}
        lineScaleSpringParams={LYRIC_SCALE_SPRING}
        onLyricLineClick={handleLineClick}
        optimizeOptions={LYRIC_OPTIMIZE_OPTIONS}
        className="h-full w-full px-6"
        style={LYRIC_TAB_STYLE}
      />
    </div>
  );
}

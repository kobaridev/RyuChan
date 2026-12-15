// 评论系统配置类型
export interface GiscusConfig {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
  mapping?: string;
  lang?: string;
  inputPosition?: string;
  reactionsEnabled?: string;
  emitMetadata?: string;
  loading?: string;
}

export interface WalineConfig {
  serverURL: string;
  lang?: string;
  emoji?: string[];
  meta?: string[];
  requiredMeta?: string[];
  reaction?: boolean;
  pageview?: boolean;
}

export interface TwikooConfig {
  envId: string;
  lang?: string;
}

export interface CommentsConfig {
  enable: boolean;
  type: 'giscus' | 'waline' | 'twikoo' | 'none';
  giscus?: GiscusConfig;
  waline?: WalineConfig;
  twikoo?: TwikooConfig;
}
export interface SubMenuItem {
  id: string;
  text: string;
  href: string;
  svg: string;
  target: string;
}

export interface MenuItem {
  id: string;
  text: string;
  href: string;
  svg: string;
  target: string;
  subItems?: SubMenuItem[];
}

export interface PageConfig {
  title: string;
  subtitle: string;
  typewriterTexts?: string[]; // 新增打字机文本配置  
}

export interface SocialIcon {
  href: string;
  ariaLabel: string;
  title: string;
  svg: string;
}

export interface BlogConfig {
  pageSize: number;
}

export interface TmdbConfig {
  apiKey: string;
  listId: string;
}

export interface BilibiliConfig {
  uid: string;
}

export interface GithubConfig {
  owner: string;
  repo: string;
  branch: string;
  appId: string;
  encryptKey: string;
}

export interface SiteConfig {
  tab: string;
  title: string;
  title_type?: 'text' | 'image';
  titleType?: 'text' | 'image';
  description: string;
  language: string;
  favicon: string;
  theme: {
    light: string;
    dark: string;
    code: string;
  };
  date_format: string;
  blog: BlogConfig;
  menu: MenuItem[];
  banner?: {
    images: string[];
    height: string;
    enableRandom?: boolean;
    randomUrl?: string;
    randomCount?: number;
  };
  pages?: {
    [key: string]: PageConfig;
  };
  icp?: string;
  icp_link?: string;
}

export interface UserConfig {
  name: string;
  description?: string;
  site: string;
  avatar: string;
  title_image?: string;
  titleImage?: string;
  sidebar: {
    social: SocialIcon[];
  };
  footer: {
    social: SocialIcon[];
  };
  qr_wechat?: string;
  qr_alipay?: string;
}

export interface TranslationLabel {
  noTag: string;
  tagCard: string;
  tagPage: string;
  totalTags: string;
  noCategory: string;
  categoryCard: string;
  categoryPage: string;
  totalCategories: string;
  noPosts: string;
  archivePage: string;
  totalPosts: string;
  link: string;
  prevPage: string;
  nextPage: string;
  wordCount: string;
  readTime: string;
  share: string;
  shareCard: string;
  close: string;
  learnMore: string;
  allTags: string;
  allCategories: string;
  post: string;
  posts: string;
  tagDescription: string;
  categoryDescription: string;
  tagsPageDescription: string;
  categoriesPageDescription: string;
  archivesPageDescription: string;
  backToBlog: string;
}

export interface LanguageTranslation {
  label: TranslationLabel;
}

export interface Translations {
  [language: string]: LanguageTranslation;
}

export interface AnimeConfig {
  bilibili?: BilibiliConfig;
  tmdb?: TmdbConfig;
}

export interface PlaylistEntry {
  id: string;
  name: string;
  /** 音乐平台来源：netease（网易云）/ tencent（QQ音乐）等 */
  server?: 'netease' | 'tencent' | string;
  /** 歌单类型：id（在线平台歌单）/ custom（自定义 JSON） */
  type?: 'id' | 'custom' | string;
}

export interface WeatherConfig {
  /** 是否显示侧边栏天气组件 */
  enable?: boolean;
  /** 默认城市名（仅展示） */
  city?: string;
  latitude?: number;
  longitude?: number;
}

export interface MusicConfig {
  /** Meting 音乐 API 基址，例如 https://meting.sdcom.top/api（不要带 ?server= 参数） */
  api?: string;
  playlists?: PlaylistEntry[];
}

import type { UmamiConfig } from "../config";
export interface Config {
  site: SiteConfig;
  user: UserConfig;
  umami?: UmamiConfig;
  comments?: CommentsConfig;
  anime?: AnimeConfig;
  github?: GithubConfig;
  music?: MusicConfig;
  weather?: WeatherConfig;
}
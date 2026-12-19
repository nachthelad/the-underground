export interface SiteConfig {
  readonly gameTitle: string;
  readonly version: string;
  readonly playUrl: string;
  readonly githubRepoUrl: string;
  readonly windowsDownloadUrl: string;
  readonly liveUrl: string;
  readonly authorName: string;
  readonly authorUrl: string;
  readonly storageLangKey: string;
  readonly heroVideo: {
    readonly mp4: string;
    readonly webm: string;
    readonly poster: string;
    readonly fallbackBg: string;
  };
}

export const SITE_CONFIG: SiteConfig = {
  gameTitle: 'The Underground',
  version: '0.2.1',
  playUrl: './play',
  githubRepoUrl: 'https://github.com/nachthelad/the-underground',
  windowsDownloadUrl:
    'https://github.com/nachthelad/the-underground/releases/latest',
  liveUrl: 'https://the-underground.nachthelad.com.ar/',
  authorName: 'nachthelad.com.ar',
  authorUrl: 'https://nachthelad.com.ar',
  storageLangKey: 'the_underground_site_lang',
  heroVideo: {
    mp4: './site/video/hero-reel.mp4',
    webm: './site/video/hero-reel.webm',
    poster: './site/video/hero-poster.webp',
    fallbackBg: './assets/ui/title_bg.png',
  },
};

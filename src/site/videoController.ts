import { t, type Locale, type TranslationKey } from './i18n.ts';

interface ManagedVideo {
  readonly video: HTMLVideoElement;
  readonly toggleBtn: HTMLButtonElement | null;
  readonly pauseKey: TranslationKey;
  readonly playKey: TranslationKey;
  userPaused: boolean;
  inView: boolean;
}

export class SiteVideoController {
  private readonly items: ManagedVideo[] = [];
  private readonly reducedMotion: boolean;
  private observer: IntersectionObserver | null = null;
  private locale: Locale;

  constructor(root: ParentNode, initialLocale: Locale) {
    this.locale = initialLocale;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const videos = root.querySelectorAll<HTMLVideoElement>('video[data-loop-video]');
    videos.forEach((video) => {
      const id = video.dataset.videoId ?? '';
      const toggleBtn = id
        ? root.querySelector<HTMLButtonElement>(`button[data-video-toggle="${id}"]`)
        : null;
      const isHero = id === 'hero';
      const item: ManagedVideo = {
        video,
        toggleBtn,
        pauseKey: isHero ? 'hero.pauseReel' : 'descent.videoTogglePause',
        playKey: isHero ? 'hero.playReel' : 'descent.videoTogglePlay',
        userPaused: this.reducedMotion,
        inView: isHero,
      };
      this.items.push(item);

      video.addEventListener('loadeddata', () => {
        video.classList.add('is-ready');
        if (toggleBtn) toggleBtn.hidden = false;
        this.syncPlayback(item);
      });

      video.addEventListener('canplay', () => {
        video.classList.add('is-ready');
        if (toggleBtn) toggleBtn.hidden = false;
      });

      video.addEventListener('error', () => {
        video.classList.remove('is-ready');
        if (toggleBtn) toggleBtn.hidden = true;
      });

      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
          item.userPaused = !item.userPaused;
          this.syncPlayback(item);
        });
      }

      this.updateButtonLabel(item);
    });

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const match = this.items.find((i) => i.video === entry.target);
            if (!match) continue;
            match.inView = entry.isIntersecting;
            this.syncPlayback(match);
          }
        },
        { threshold: 0.25 }
      );

      for (const item of this.items) {
        this.observer.observe(item.video);
      }
    }
  }

  public setLocale(locale: Locale): void {
    this.locale = locale;
    for (const item of this.items) {
      this.updateButtonLabel(item);
    }
  }

  private syncPlayback(item: ManagedVideo): void {
    const shouldPlay = item.inView && !item.userPaused;
    if (shouldPlay) {
      const playPromise = item.video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay blocked or media unavailable — fallback artwork remains visible
        });
      }
    } else if (!item.video.paused) {
      item.video.pause();
    }
    this.updateButtonLabel(item);
  }

  private updateButtonLabel(item: ManagedVideo): void {
    if (!item.toggleBtn) return;
    const isPaused = item.userPaused;
    item.toggleBtn.setAttribute('aria-pressed', String(isPaused));
    item.toggleBtn.textContent = t(
      this.locale,
      isPaused ? item.playKey : item.pauseKey
    );
  }

  public destroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}

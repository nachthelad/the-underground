import type { GalleryShot } from './data.ts';
import { t, type Locale } from './i18n.ts';

export class GalleryLightbox {
  private readonly overlay: HTMLElement;
  private readonly imgEl: HTMLImageElement;
  private readonly captionEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;

  private readonly shots: readonly GalleryShot[];
  private locale: Locale;
  private activeIndex = 0;
  private opener: HTMLElement | null = null;

  constructor(
    overlay: HTMLElement,
    shots: readonly GalleryShot[],
    initialLocale: Locale
  ) {
    this.overlay = overlay;
    this.shots = shots;
    this.locale = initialLocale;

    const img = overlay.querySelector<HTMLImageElement>('[data-lightbox-img]');
    const caption = overlay.querySelector<HTMLElement>('[data-lightbox-caption]');
    const counter = overlay.querySelector<HTMLElement>('[data-lightbox-counter]');
    const closeBtn = overlay.querySelector<HTMLButtonElement>('[data-lightbox-close]');
    const prevBtn = overlay.querySelector<HTMLButtonElement>('[data-lightbox-prev]');
    const nextBtn = overlay.querySelector<HTMLButtonElement>('[data-lightbox-next]');

    if (!img || !caption || !counter || !closeBtn || !prevBtn || !nextBtn) {
      throw new Error('GalleryLightbox: missing required DOM elements');
    }

    this.imgEl = img;
    this.captionEl = caption;
    this.counterEl = counter;
    this.closeBtn = closeBtn;
    this.prevBtn = prevBtn;
    this.nextBtn = nextBtn;

    this.imgEl.addEventListener('error', () => {
      const shot = this.shots[this.activeIndex];
      if (!shot) return;
      if (this.imgEl.dataset.fallbackApplied === 'true') return;
      this.imgEl.dataset.fallbackApplied = 'true';
      this.imgEl.src = shot.fallbackSrc;
    });

    this.closeBtn.addEventListener('click', () => this.close());
    this.prevBtn.addEventListener('click', () => this.step(-1));
    this.nextBtn.addEventListener('click', () => this.step(1));

    this.overlay.addEventListener('click', (event) => {
      if (event.target === this.overlay) {
        this.close();
      }
    });

    window.addEventListener('keydown', (event) => {
      if (this.overlay.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.step(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.step(1);
      }
    });
  }

  public setLocale(locale: Locale): void {
    this.locale = locale;
    this.closeBtn.setAttribute('aria-label', t(locale, 'gallery.close'));
    this.prevBtn.setAttribute('aria-label', t(locale, 'gallery.prev'));
    this.nextBtn.setAttribute('aria-label', t(locale, 'gallery.next'));
    if (!this.overlay.hidden) {
      this.renderActiveShot();
    }
  }

  public open(index: number, opener?: HTMLElement | null): void {
    this.activeIndex = ((index % this.shots.length) + this.shots.length) % this.shots.length;
    this.opener = opener ?? null;
    this.overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    this.renderActiveShot();
    this.closeBtn.focus();
  }

  public close(): void {
    if (this.overlay.hidden) return;
    this.overlay.hidden = true;
    document.body.style.overflow = '';
    this.opener?.focus();
    this.opener = null;
  }

  private step(delta: number): void {
    this.activeIndex =
      ((this.activeIndex + delta) % this.shots.length + this.shots.length) %
      this.shots.length;
    this.renderActiveShot();
  }

  private renderActiveShot(): void {
    const shot = this.shots[this.activeIndex];
    if (!shot) return;
    const caption = t(this.locale, shot.captionKey);
    this.imgEl.dataset.fallbackApplied = 'false';
    this.imgEl.src = shot.src;
    this.imgEl.alt = caption;
    this.captionEl.textContent = caption;
    this.counterEl.textContent = `${shot.sectorCode} · ${this.activeIndex + 1} / ${this.shots.length}`;
  }
}

import { SITE_CONFIG } from './config.ts';
import {
  ARSENAL_ITEMS,
  CONTROL_TABS,
  GALLERY_SHOTS,
  OPERATIVES,
  SECTORS,
  WEAPON_KEYS,
  type ControlTabId,
  type OperativeInfo,
  type SectorInfo,
  type WeaponKey,
} from './data.ts';
import {
  persistLocale,
  t,
  type Locale,
  type TranslationKey,
} from './i18n.ts';
import { GalleryLightbox } from './lightbox.ts';
import { SiteVideoController } from './videoController.ts';

type SpritePose = 'idle' | 'run' | 'shoot';

const WEAPON_SHORT_LABELS: Readonly<Record<WeaponKey, string>> = {
  pistol: 'PISTOL',
  shotgun: 'SHOTGUN',
  rocket: 'ROCKET',
  laser: 'LASER',
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setI18n(node: HTMLElement, key: TranslationKey): HTMLElement {
  node.dataset.i18n = key;
  return node;
}

function buildHeader(locale: Locale): HTMLElement {
  const header = el('header', 'site-header');
  const inner = el('div', 'container nav-inner');

  const brand = el('a', 'brand-link');
  brand.href = '#top';
  const emblem = el('img', 'brand-emblem pixelated');
  emblem.src = './assets/ui/app_emblem.png';
  emblem.alt = '';
  emblem.width = 32;
  emblem.height = 32;
  const wordmark = el('span', 'brand-wordmark', 'THE UNDERGROUND');
  brand.append(emblem, wordmark);

  const nav = el('nav', 'nav-links');
  nav.setAttribute('aria-label', 'Primary');
  const navEntries: readonly [string, TranslationKey][] = [
    ['#missions', 'nav.missions'],
    ['#operatives', 'nav.operatives'],
    ['#arsenal', 'nav.arsenal'],
    ['#gallery', 'nav.gallery'],
    ['#download', 'nav.download'],
  ];
  for (const [href, key] of navEntries) {
    const link = el('a');
    link.href = href;
    setI18n(link, key);
    link.textContent = t(locale, key);
    nav.append(link);
  }

  const actions = el('div', 'nav-actions');
  const langGroup = el('div', 'lang-switch');
  langGroup.setAttribute('role', 'group');
  langGroup.dataset.i18nAria = 'nav.langLabel';
  langGroup.setAttribute('aria-label', t(locale, 'nav.langLabel'));

  for (const code of ['es', 'en'] as const) {
    const btn = el('button', 'lang-btn', code.toUpperCase());
    btn.type = 'button';
    btn.dataset.langBtn = code;
    btn.setAttribute('aria-pressed', String(locale === code));
    langGroup.append(btn);
  }

  const playLink = el('a', 'btn btn-primary btn-compact');
  playLink.href = SITE_CONFIG.playUrl;
  setI18n(playLink, 'nav.play');
  playLink.textContent = t(locale, 'nav.play');

  actions.append(langGroup, playLink);
  inner.append(brand, nav, actions);
  header.append(inner);
  return header;
}

function buildHero(locale: Locale): HTMLElement {
  const section = el('section', 'hero');
  section.id = 'top';

  const backdrop = el('div', 'hero-backdrop');
  backdrop.style.backgroundImage = `url('${SITE_CONFIG.heroVideo.fallbackBg}')`;

  const video = el('video', 'hero-video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.poster = SITE_CONFIG.heroVideo.poster;
  video.dataset.loopVideo = 'true';
  video.dataset.videoId = 'hero';

  const srcWebm = el('source');
  srcWebm.src = SITE_CONFIG.heroVideo.webm;
  srcWebm.type = 'video/webm';
  const srcMp4 = el('source');
  srcMp4.src = SITE_CONFIG.heroVideo.mp4;
  srcMp4.type = 'video/mp4';
  video.append(srcWebm, srcMp4);

  backdrop.append(video);
  const scrim = el('div', 'hero-scrim');

  const content = el('div', 'container hero-content');
  const copy = el('div', 'hero-copy');

  const eyebrow = el('p', 'eyebrow', t(locale, 'hero.eyebrow'));
  setI18n(eyebrow, 'hero.eyebrow');

  const h1 = el('h1', 'display-title hero-title', t(locale, 'hero.title'));
  setI18n(h1, 'hero.title');

  const subtitle = el('p', 'hero-subtitle', t(locale, 'hero.subtitle'));
  setI18n(subtitle, 'hero.subtitle');

  const ctaRow = el('div', 'hero-cta-row');

  const playCta = el('a', 'btn btn-primary hero-cta-btn');
  playCta.href = SITE_CONFIG.playUrl;
  playCta.dataset.ctaPlay = 'hero';
  const playMain = el('span', 'cta-main', t(locale, 'hero.ctaPlay'));
  setI18n(playMain, 'hero.ctaPlay');
  const playSub = el('span', 'cta-sub', t(locale, 'hero.ctaPlaySub'));
  setI18n(playSub, 'hero.ctaPlaySub');
  playCta.append(playMain, playSub);

  const winCta = el('a', 'btn btn-secondary hero-cta-btn');
  winCta.href = SITE_CONFIG.windowsDownloadUrl;
  winCta.target = '_blank';
  winCta.rel = 'noopener noreferrer';
  winCta.dataset.ctaWindows = 'hero';
  const winMain = el('span', 'cta-main', t(locale, 'hero.ctaWindows'));
  setI18n(winMain, 'hero.ctaWindows');
  const winSub = el('span', 'cta-sub', t(locale, 'hero.ctaWindowsSub'));
  setI18n(winSub, 'hero.ctaWindowsSub');
  winCta.append(winMain, winSub);

  ctaRow.append(playCta, winCta);
  copy.append(eyebrow, h1, subtitle, ctaRow);
  content.append(copy);

  const reelToggle = el('button', 'hero-reel-toggle', t(locale, 'hero.pauseReel'));
  reelToggle.type = 'button';
  reelToggle.hidden = true;
  reelToggle.dataset.videoToggle = 'hero';

  const specBar = el('div', 'hero-spec-bar');
  const specContainer = el('div', 'container');
  const specList = el('ul', 'hero-spec-list');
  const specKeys: readonly TranslationKey[] = [
    'hero.specRes',
    'hero.specStages',
    'hero.specPlatforms',
    'hero.specInput',
  ];
  for (const key of specKeys) {
    const li = el('li');
    li.append(el('span', 'spec-dot'));
    const label = el('span', undefined, t(locale, key));
    setI18n(label, key);
    li.append(label);
    specList.append(li);
  }
  specContainer.append(specList);
  specBar.append(specContainer);

  section.append(backdrop, scrim, content, reelToggle, specBar);
  return section;
}

function buildBossVisual(sector: SectorInfo): HTMLElement {
  const box = el('div', 'boss-visual-box');
  const { bossSprite } = sector;
  if (bossSprite.frames > 1) {
    const sheet = el('div', 'boss-sprite-sheet');
    sheet.setAttribute('role', 'img');
    sheet.setAttribute('aria-label', sector.id);
    sheet.style.aspectRatio = `${bossSprite.width} / ${bossSprite.height}`;
    sheet.style.backgroundImage = `url('${bossSprite.src}')`;
    sheet.style.backgroundSize = `${bossSprite.frames * 100}% 100%`;
    const previewFrames = bossSprite.previewFrames ?? 4;
    const endPct = (previewFrames / (bossSprite.frames - 1)) * 100;
    sheet.style.setProperty('--boss-preview-end', `${endPct.toFixed(4)}%`);
    box.append(sheet);
  } else {
    const img = el('img', 'boss-sprite-img pixelated');
    img.src = bossSprite.src;
    img.alt = '';
    img.width = bossSprite.width;
    img.height = bossSprite.height;
    img.loading = 'lazy';
    box.append(img);
  }
  return box;
}

function buildSectorBand(
  sector: SectorInfo,
  index: number,
  locale: Locale
): HTMLElement {
  const band = el('article', index % 2 === 1 ? 'sector-band is-reversed' : 'sector-band');
  band.dataset.biome = sector.id;

  const container = el('div', 'container sector-layout reveal');

  // Media column (15s looping stage clip + registration bar)
  const mediaCol = el('div', 'sector-media-col');
  const monitor = el('div', 'stage-monitor');

  const bar = el('div', 'stage-monitor-bar');
  const codeSpan = el('span', undefined, t(locale, sector.codeKey));
  setI18n(codeSpan, sector.codeKey);
  const depthSpan = el('span', 'stage-depth');
  const depthWord = el('span', undefined, t(locale, 'descent.depthLabel'));
  setI18n(depthWord, 'descent.depthLabel');
  depthSpan.append(depthWord, document.createTextNode(` ${sector.depth}`));
  bar.append(codeSpan, depthSpan);

  const videoWrap = el('div', 'stage-video-wrap');
  videoWrap.style.backgroundImage = `url('${sector.fallbackBg}')`;

  const video = el('video', 'stage-video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.poster = sector.poster;
  video.dataset.loopVideo = 'true';
  video.dataset.videoId = `sector-${sector.id}`;

  const sWebm = el('source');
  sWebm.src = sector.videoWebm;
  sWebm.type = 'video/webm';
  const sMp4 = el('source');
  sMp4.src = sector.videoMp4;
  sMp4.type = 'video/mp4';
  video.append(sWebm, sMp4);

  const toggleBtn = el(
    'button',
    'video-control-btn',
    t(locale, 'descent.videoTogglePause')
  );
  toggleBtn.type = 'button';
  toggleBtn.hidden = true;
  toggleBtn.dataset.videoToggle = `sector-${sector.id}`;

  videoWrap.append(video, toggleBtn);
  monitor.append(bar, videoWrap);
  mediaCol.append(monitor);

  // Copy column
  const copyCol = el('div', 'sector-copy-col');

  const headerRow = el('div', 'sector-header-row');
  headerRow.append(el('span', 'sector-numeral', sector.number));

  const titles = el('div', 'sector-titles');
  const kicker = el('span', 'sector-kicker', t(locale, sector.subKey));
  setI18n(kicker, sector.subKey);
  const name = el('h3', 'sector-name', t(locale, sector.nameKey));
  setI18n(name, sector.nameKey);
  titles.append(kicker, name);
  headerRow.append(titles);

  const desc = el('p', 'sector-desc', t(locale, sector.descKey));
  setI18n(desc, sector.descKey);

  const tags = el('ul', 'sector-tags');
  for (const tagKey of sector.tagKeys) {
    const li = el('li', 'sector-tag', t(locale, tagKey));
    setI18n(li, tagKey);
    tags.append(li);
  }

  // Boss dossier strip
  const bossStrip = el('div', 'boss-strip');
  const bossVisual = buildBossVisual(sector);
  const bossInfo = el('div', 'boss-info');
  const bossMeta = el('div', 'boss-meta-row');
  const bossLabel = el('span', 'boss-label', t(locale, 'descent.bossLabel'));
  setI18n(bossLabel, 'descent.bossLabel');
  bossMeta.append(bossLabel);

  const bossName = el('p', 'boss-name', t(locale, sector.bossNameKey));
  setI18n(bossName, sector.bossNameKey);
  const bossNote = el('p', 'boss-note', t(locale, sector.bossNoteKey));
  setI18n(bossNote, sector.bossNoteKey);

  bossInfo.append(bossMeta, bossName, bossNote);
  bossStrip.append(bossVisual, bossInfo);

  copyCol.append(headerRow, desc, tags, bossStrip);
  container.append(mediaCol, copyCol);
  band.append(container);
  return band;
}

function buildDescentSection(locale: Locale): HTMLElement {
  const wrapper = el('section');
  wrapper.id = 'missions';

  const intro = el('div', 'descent-intro');
  const introGrid = el('div', 'container descent-intro-grid reveal');
  const introCopy = el('div', 'descent-intro-copy');
  const eyebrow = el('p', 'eyebrow', t(locale, 'descent.eyebrow'));
  setI18n(eyebrow, 'descent.eyebrow');
  const heading = el('h2', 'section-heading', t(locale, 'descent.title'));
  setI18n(heading, 'descent.title');
  introCopy.append(eyebrow, heading);

  const lead = el('p', 'section-lead', t(locale, 'descent.lead'));
  setI18n(lead, 'descent.lead');

  introGrid.append(introCopy, lead);
  intro.append(introGrid);
  wrapper.append(intro);

  SECTORS.forEach((sector, index) => {
    wrapper.append(buildSectorBand(sector, index, locale));
  });

  // Compact Sector 05+ upcoming teaser strip
  const upcoming = el('div', 'sector-upcoming-band');
  const upInner = el('div', 'container sector-upcoming-inner reveal');

  const upHead = el('div', 'sector-upcoming-head');
  const upNum = el('span', 'sector-upcoming-num', '05+');
  const upTitles = el('div', 'sector-titles');
  const upKicker = el('span', 'sector-kicker', t(locale, 'descent.upcoming.depth'));
  setI18n(upKicker, 'descent.upcoming.depth');
  const upTitle = el('h3', 'sector-name', t(locale, 'descent.upcoming.title'));
  setI18n(upTitle, 'descent.upcoming.title');
  upTitles.append(upKicker, upTitle);
  upHead.append(upNum, upTitles);

  const upBody = el('div', 'sector-upcoming-body');
  const upDesc = el('p', 'sector-desc', t(locale, 'descent.upcoming.desc'));
  setI18n(upDesc, 'descent.upcoming.desc');
  const upTags = el('ul', 'sector-tags');
  for (const tagKey of [
    'descent.upcoming.tag1',
    'descent.upcoming.tag2',
    'descent.upcoming.tag3',
  ] as const) {
    const li = el('li', 'sector-tag', t(locale, tagKey));
    setI18n(li, tagKey);
    upTags.append(li);
  }
  upBody.append(upDesc, upTags);

  upInner.append(upHead, upBody);
  upcoming.append(upInner);
  wrapper.append(upcoming);

  return wrapper;
}

interface OperativeController {
  setLocale: (locale: Locale) => void;
}

function buildOperativesSection(initialLocale: Locale): {
  section: HTMLElement;
  controller: OperativeController;
} {
  let locale = initialLocale;
  let activeOp: OperativeInfo = OPERATIVES[0];
  let activeWeapon: WeaponKey = 'pistol';
  let activePose: SpritePose = 'run';

  const section = el('section', 'operatives-section');
  section.id = 'operatives';
  const container = el('div', 'container');

  const header = el('div', 'section-header reveal');
  const eyebrow = el('p', 'eyebrow', t(locale, 'operatives.eyebrow'));
  setI18n(eyebrow, 'operatives.eyebrow');
  const heading = el('h2', 'section-heading', t(locale, 'operatives.title'));
  setI18n(heading, 'operatives.title');
  const lead = el('p', 'section-lead', t(locale, 'operatives.lead'));
  setI18n(lead, 'operatives.lead');
  header.append(eyebrow, heading, lead);

  const shell = el('div', 'dossier-shell reveal');
  const tabList = el('div', 'dossier-roster-list');
  tabList.setAttribute('role', 'tablist');

  const tabButtons: HTMLButtonElement[] = [];

  for (const op of OPERATIVES) {
    const btn = el('button', 'operative-tab');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.dataset.operativeTab = op.id;
    btn.setAttribute('aria-selected', String(op.id === activeOp.id));
    if (!op.unlocked) {
      btn.disabled = true;
    }

    const thumb = el('div', 'op-thumb');
    if (op.portraitSrc) {
      const img = el('img', 'pixelated');
      img.src = op.portraitSrc;
      img.alt = '';
      img.width = 48;
      img.height = 48;
      thumb.append(img);
    } else {
      thumb.textContent = '??';
    }

    const meta = el('div', 'op-tab-meta');
    meta.append(
      el('span', 'op-tab-name', op.name),
      el('span', 'op-tab-code', op.codename)
    );

    btn.append(thumb, meta);
    tabButtons.push(btn);
    tabList.append(btn);
  }

  const detail = el('div', 'dossier-detail');
  detail.setAttribute('role', 'tabpanel');

  const bioCol = el('div', 'dossier-bio-col');
  const idRow = el('div', 'dossier-id-row');
  const portraitImg = el('img', 'dossier-portrait pixelated');
  portraitImg.width = 72;
  portraitImg.height = 72;
  const idMeta = el('div');
  const nameEl = el('h3', 'dossier-name');
  const codeEl = el('p', 'dossier-codename');
  idMeta.append(nameEl, codeEl);
  idRow.append(portraitImg, idMeta);

  const bioEl = el('p', 'dossier-bio');
  const statsList = el('div', 'stat-list');

  bioCol.append(idRow, bioEl, statsList);

  // Live animated sprite panel
  const stagePanel = el('div', 'sprite-stage-panel');
  const stageBox = el('div', 'sprite-stage-box');
  const spriteActor = el('div', 'sprite-actor');
  spriteActor.dataset.pose = activePose;
  stageBox.append(spriteActor);

  const weaponRow = el('div', 'preview-controls-row');
  const weaponLabel = el('span', 'preview-label', t(locale, 'operatives.poseLabel'));
  setI18n(weaponLabel, 'operatives.poseLabel');
  const weaponChips = el('div', 'chip-group');
  const weaponBtns: HTMLButtonElement[] = [];

  for (const wKey of WEAPON_KEYS) {
    const wBtn = el('button', 'chip-btn', WEAPON_SHORT_LABELS[wKey]);
    wBtn.type = 'button';
    wBtn.dataset.weaponPreview = wKey;
    wBtn.setAttribute('aria-pressed', String(wKey === activeWeapon));
    weaponBtns.push(wBtn);
    weaponChips.append(wBtn);
  }
  weaponRow.append(weaponLabel, weaponChips);

  const poseRow = el('div', 'preview-controls-row');
  const poseChips = el('div', 'chip-group');
  const poseDefs: readonly [SpritePose, TranslationKey][] = [
    ['idle', 'operatives.poseIdle'],
    ['run', 'operatives.poseRun'],
    ['shoot', 'operatives.poseShoot'],
  ];
  const poseBtns: HTMLButtonElement[] = [];
  for (const [pose, labelKey] of poseDefs) {
    const pBtn = el('button', 'chip-btn', t(locale, labelKey));
    pBtn.type = 'button';
    pBtn.dataset.posePreview = pose;
    setI18n(pBtn, labelKey);
    pBtn.setAttribute('aria-pressed', String(pose === activePose));
    poseBtns.push(pBtn);
    poseChips.append(pBtn);
  }
  poseRow.append(poseChips);

  stagePanel.append(stageBox, weaponRow, poseRow);
  detail.append(bioCol, stagePanel);
  shell.append(tabList, detail);
  container.append(header, shell);
  section.append(container);

  const renderDetail = (): void => {
    nameEl.textContent = activeOp.name;
    codeEl.textContent = activeOp.codename;
    if (activeOp.portraitSrc) {
      portraitImg.src = activeOp.portraitSrc;
      portraitImg.alt = activeOp.name;
    }
    bioEl.textContent = activeOp.bioKey ? t(locale, activeOp.bioKey) : '';

    statsList.replaceChildren();
    if (activeOp.stats) {
      const statDefs: readonly [TranslationKey, number][] = [
        ['operatives.statFire', activeOp.stats.firepower],
        ['operatives.statSpeed', activeOp.stats.speed],
        ['operatives.statArmor', activeOp.stats.armor],
      ];
      for (const [labelKey, value] of statDefs) {
        const row = el('div', 'stat-row');
        row.append(el('span', 'stat-label', t(locale, labelKey)));
        const segs = el('div', 'stat-segments');
        for (let i = 1; i <= 5; i += 1) {
          segs.append(el('span', i <= value ? 'stat-seg is-filled' : 'stat-seg'));
        }
        row.append(segs, el('span', 'stat-val', `${value}/5`));
        statsList.append(row);
      }
    }

    const sheet = activeOp.weaponSheets?.[activeWeapon];
    if (sheet) {
      spriteActor.style.backgroundImage = `url('${sheet}')`;
    }
    spriteActor.dataset.pose = activePose;
    spriteActor.setAttribute(
      'aria-label',
      `${activeOp.name} — ${WEAPON_SHORT_LABELS[activeWeapon]}`
    );

    for (const btn of tabButtons) {
      btn.setAttribute('aria-selected', String(btn.dataset.operativeTab === activeOp.id));
    }
    for (const btn of weaponBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.weaponPreview === activeWeapon));
    }
    for (const btn of poseBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.posePreview === activePose));
    }
  };

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const found = OPERATIVES.find(
        (o) => o.id === btn.dataset.operativeTab && o.unlocked
      );
      if (!found) return;
      activeOp = found;
      renderDetail();
    });
  }

  for (const btn of weaponBtns) {
    btn.addEventListener('click', () => {
      const w = btn.dataset.weaponPreview as WeaponKey | undefined;
      if (!w) return;
      activeWeapon = w;
      renderDetail();
    });
  }

  for (const btn of poseBtns) {
    btn.addEventListener('click', () => {
      const p = btn.dataset.posePreview as SpritePose | undefined;
      if (!p) return;
      activePose = p;
      renderDetail();
    });
  }

  renderDetail();

  return {
    section,
    controller: {
      setLocale(nextLocale: Locale) {
        locale = nextLocale;
        renderDetail();
      },
    },
  };
}

interface ControlsController {
  setLocale: (locale: Locale) => void;
}

function buildManualSection(initialLocale: Locale): {
  section: HTMLElement;
  controller: ControlsController;
} {
  let locale = initialLocale;
  let activeTab: ControlTabId = 'keyboard';

  const section = el('section', 'manual-section');
  section.id = 'arsenal';
  const container = el('div', 'container');

  const header = el('div', 'section-header reveal');
  const eyebrow = el('p', 'eyebrow', t(locale, 'manual.eyebrow'));
  setI18n(eyebrow, 'manual.eyebrow');
  const heading = el('h2', 'section-heading', t(locale, 'manual.title'));
  setI18n(heading, 'manual.title');
  const lead = el('p', 'section-lead', t(locale, 'manual.lead'));
  setI18n(lead, 'manual.lead');
  header.append(eyebrow, heading, lead);

  const grid = el('div', 'manual-grid reveal');

  // Left: Arsenal Ledger
  const arsenalCol = el('div');
  const arsenalH = el('h3', 'manual-subhead', t(locale, 'manual.arsenalHeading'));
  setI18n(arsenalH, 'manual.arsenalHeading');
  const ledger = el('ul', 'arsenal-ledger');

  for (const item of ARSENAL_ITEMS) {
    const row = el('li', 'arsenal-row');
    const well = el('div', 'arsenal-icon-well');

    if (item.frameCount && item.frameCount > 1) {
      const scale = item.iconHeight <= 24 ? 1.4 : 0.85;
      const w = Math.round(item.iconWidth * scale);
      const h = Math.round(item.iconHeight * scale);
      const frameIdx = item.frameIndex ?? 0;
      const sprite = el('div', 'arsenal-sprite');
      sprite.style.width = `${w}px`;
      sprite.style.height = `${h}px`;
      sprite.style.backgroundImage = `url('${item.iconSrc}')`;
      sprite.style.backgroundSize = `${w * item.frameCount}px ${h}px`;
      sprite.style.backgroundPosition = `-${frameIdx * w}px 0px`;
      well.append(sprite);
    } else {
      const img = el('img', 'pixelated');
      img.src = item.iconSrc;
      img.alt = '';
      img.width = item.iconWidth * 2;
      img.height = item.iconHeight * 2;
      well.append(img);
    }

    const textCol = el('div', 'arsenal-text');
    const titleRow = el('div', 'arsenal-title-row');
    const nameEl = el('span', 'arsenal-name', t(locale, item.nameKey));
    setI18n(nameEl, item.nameKey);
    const tagEl = el('span', 'arsenal-tag', t(locale, item.tagKey));
    setI18n(tagEl, item.tagKey);
    titleRow.append(nameEl, tagEl);

    const descEl = el('p', 'arsenal-desc', t(locale, item.descKey));
    setI18n(descEl, item.descKey);

    textCol.append(titleRow, descEl);
    row.append(well, textCol);
    ledger.append(row);
  }
  arsenalCol.append(arsenalH, ledger);

  // Right: Controls Switcher
  const controlsCol = el('div');
  const controlsH = el('h3', 'manual-subhead', t(locale, 'manual.controlsHeading'));
  setI18n(controlsH, 'manual.controlsHeading');
  const controlsNote = el(
    'p',
    'controls-lead-note',
    t(locale, 'manual.controlsLead')
  );
  setI18n(controlsNote, 'manual.controlsLead');

  const panel = el('div', 'controls-panel');
  const tablist = el('div', 'controls-tablist');
  tablist.setAttribute('role', 'tablist');

  const tabBtns: HTMLButtonElement[] = [];
  for (const tab of CONTROL_TABS) {
    const btn = el('button', 'controls-tab', t(locale, tab.labelKey));
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.dataset.controlTab = tab.id;
    setI18n(btn, tab.labelKey);
    btn.setAttribute('aria-selected', String(tab.id === activeTab));
    tabBtns.push(btn);
    tablist.append(btn);
  }

  const rowsList = el('ul', 'controls-rows');
  rowsList.setAttribute('role', 'tabpanel');

  const renderRows = (): void => {
    const tab = CONTROL_TABS.find((c) => c.id === activeTab) ?? CONTROL_TABS[0];
    rowsList.replaceChildren();
    for (const row of tab.rows) {
      const li = el('li', 'control-item');
      li.append(
        el('span', 'control-key', t(locale, row.keyLabel)),
        el('span', 'control-desc', t(locale, row.descKey))
      );
      rowsList.append(li);
    }
    for (const btn of tabBtns) {
      btn.setAttribute('aria-selected', String(btn.dataset.controlTab === activeTab));
    }
  };

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.controlTab as ControlTabId | undefined;
      if (!next) return;
      activeTab = next;
      renderRows();
    });
  }

  renderRows();
  panel.append(tablist, rowsList);
  controlsCol.append(controlsH, controlsNote, panel);

  grid.append(arsenalCol, controlsCol);
  container.append(header, grid);
  section.append(container);

  return {
    section,
    controller: {
      setLocale(nextLocale: Locale) {
        locale = nextLocale;
        renderRows();
      },
    },
  };
}

function buildGallerySection(
  locale: Locale,
  onSelectShot: (index: number, trigger: HTMLElement) => void
): HTMLElement {
  const section = el('section', 'gallery-section');
  section.id = 'gallery';
  const container = el('div', 'container');

  const header = el('div', 'section-header reveal');
  const eyebrow = el('p', 'eyebrow', t(locale, 'gallery.eyebrow'));
  setI18n(eyebrow, 'gallery.eyebrow');
  const heading = el('h2', 'section-heading', t(locale, 'gallery.title'));
  setI18n(heading, 'gallery.title');
  const lead = el('p', 'section-lead', t(locale, 'gallery.lead'));
  setI18n(lead, 'gallery.lead');
  header.append(eyebrow, heading, lead);

  const grid = el('div', 'gallery-grid reveal');
  GALLERY_SHOTS.forEach((shot, index) => {
    const card = el(
      'button',
      shot.featured ? 'gallery-card is-featured' : 'gallery-card'
    );
    card.type = 'button';
    card.dataset.galleryIndex = String(index);

    const imgWrap = el('div', 'gallery-img-wrap');
    const img = el('img', 'gallery-img pixelated');
    img.src = shot.src;
    img.alt = t(locale, shot.captionKey);
    img.dataset.i18nAlt = shot.captionKey;
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied === 'true') return;
      img.dataset.fallbackApplied = 'true';
      img.src = shot.fallbackSrc;
    });
    imgWrap.append(img);

    const meta = el('div', 'gallery-meta');
    meta.append(el('span', 'gallery-code', shot.sectorCode));
    const hint = el('span', 'gallery-hint', t(locale, 'gallery.zoomHint'));
    setI18n(hint, 'gallery.zoomHint');
    meta.append(hint);

    card.append(imgWrap, meta);
    card.addEventListener('click', () => onSelectShot(index, card));
    grid.append(card);
  });

  container.append(header, grid);
  section.append(container);
  return section;
}

function buildDownloadHub(locale: Locale): HTMLElement {
  const section = el('section', 'download-section');
  section.id = 'download';
  const container = el('div', 'container');

  const header = el('div', 'section-header reveal');
  const eyebrow = el('p', 'eyebrow', t(locale, 'download.eyebrow'));
  setI18n(eyebrow, 'download.eyebrow');
  const heading = el('h2', 'section-heading', t(locale, 'download.title'));
  setI18n(heading, 'download.title');
  const lead = el('p', 'section-lead', t(locale, 'download.lead'));
  setI18n(lead, 'download.lead');
  header.append(eyebrow, heading, lead);

  const strip = el('div', 'hub-strip reveal');

  // Column 1: Browser play (Primary)
  const webCol = el('div', 'hub-column is-primary');
  const webTop = el('div', 'hub-top');
  const webBadge = el('span', 'hub-badge', t(locale, 'hub.web.badge'));
  setI18n(webBadge, 'hub.web.badge');
  const webTitle = el('h3', 'hub-title', t(locale, 'hub.web.title'));
  setI18n(webTitle, 'hub.web.title');
  const webDesc = el('p', 'hub-desc', t(locale, 'hub.web.desc'));
  setI18n(webDesc, 'hub.web.desc');
  webTop.append(webBadge, webTitle, webDesc);

  const webBottom = el('div', 'hub-bottom');
  const webCta = el('a', 'btn btn-primary');
  webCta.href = SITE_CONFIG.playUrl;
  setI18n(webCta, 'hub.web.cta');
  webCta.textContent = t(locale, 'hub.web.cta');
  const webMeta = el('span', 'hub-meta', t(locale, 'hub.web.meta'));
  setI18n(webMeta, 'hub.web.meta');
  webBottom.append(webCta, webMeta);
  webCol.append(webTop, webBottom);

  // Column 2: Windows Installer (GitHub Releases)
  const winCol = el('div', 'hub-column');
  const winTop = el('div', 'hub-top');
  const winBadge = el('span', 'hub-badge', t(locale, 'hub.win.badge'));
  setI18n(winBadge, 'hub.win.badge');
  const winTitle = el('h3', 'hub-title', t(locale, 'hub.win.title'));
  setI18n(winTitle, 'hub.win.title');
  const winDesc = el('p', 'hub-desc', t(locale, 'hub.win.desc'));
  setI18n(winDesc, 'hub.win.desc');
  const winNote = el('p', 'hub-note', t(locale, 'hub.win.smartscreen'));
  setI18n(winNote, 'hub.win.smartscreen');
  winTop.append(winBadge, winTitle, winDesc, winNote);

  const winBottom = el('div', 'hub-bottom');
  const winCta = el('a', 'btn btn-secondary');
  winCta.href = SITE_CONFIG.windowsDownloadUrl;
  winCta.target = '_blank';
  winCta.rel = 'noopener noreferrer';
  winCta.dataset.ctaWindows = 'hub';
  setI18n(winCta, 'hub.win.cta');
  winCta.textContent = t(locale, 'hub.win.cta');
  const winMeta = el('span', 'hub-meta', t(locale, 'hub.win.meta'));
  setI18n(winMeta, 'hub.win.meta');
  winBottom.append(winCta, winMeta);
  winCol.append(winTop, winBottom);

  // Column 3: Mobile Offline PWA
  const pwaCol = el('div', 'hub-column');
  const pwaTop = el('div', 'hub-top');
  const pwaBadge = el('span', 'hub-badge', t(locale, 'hub.pwa.badge'));
  setI18n(pwaBadge, 'hub.pwa.badge');
  const pwaTitle = el('h3', 'hub-title', t(locale, 'hub.pwa.title'));
  setI18n(pwaTitle, 'hub.pwa.title');
  const pwaDesc = el('p', 'hub-desc', t(locale, 'hub.pwa.desc'));
  setI18n(pwaDesc, 'hub.pwa.desc');
  pwaTop.append(pwaBadge, pwaTitle, pwaDesc);

  const pwaBottom = el('div', 'hub-bottom');
  const pwaCta = el('a', 'btn btn-secondary');
  pwaCta.href = SITE_CONFIG.playUrl;
  setI18n(pwaCta, 'hub.pwa.cta');
  pwaCta.textContent = t(locale, 'hub.pwa.cta');
  const pwaMeta = el('span', 'hub-meta', t(locale, 'hub.pwa.meta'));
  setI18n(pwaMeta, 'hub.pwa.meta');
  pwaBottom.append(pwaCta, pwaMeta);
  pwaCol.append(pwaTop, pwaBottom);

  strip.append(webCol, winCol, pwaCol);
  container.append(header, strip);
  section.append(container);
  return section;
}

function buildFooter(locale: Locale): HTMLElement {
  const footer = el('footer', 'site-footer');
  const inner = el('div', 'container footer-inner');

  const brand = el('div', 'footer-brand');
  const titleRow = el('div', 'footer-title-row');
  titleRow.append(
    el('span', 'brand-wordmark', 'THE UNDERGROUND'),
    el('span', 'footer-version', `v${SITE_CONFIG.version}`)
  );
  const note = el('p', 'footer-note');
  const devLabel = el('span', undefined, t(locale, 'footer.developedBy'));
  setI18n(devLabel, 'footer.developedBy');
  const authorLink = el('a', 'footer-author-link', SITE_CONFIG.authorName);
  authorLink.href = SITE_CONFIG.authorUrl;
  authorLink.target = '_blank';
  authorLink.rel = 'noopener noreferrer';
  note.append(devLabel, document.createTextNode(' '), authorLink);
  brand.append(titleRow, note);

  const links = el('div', 'footer-links');

  const playLink = el('a', undefined, t(locale, 'footer.play'));
  playLink.href = SITE_CONFIG.playUrl;
  setI18n(playLink, 'footer.play');

  const relLink = el('a', undefined, t(locale, 'footer.releases'));
  relLink.href = SITE_CONFIG.windowsDownloadUrl;
  relLink.target = '_blank';
  relLink.rel = 'noopener noreferrer';
  setI18n(relLink, 'footer.releases');

  const repoLink = el('a', undefined, t(locale, 'footer.repo'));
  repoLink.href = SITE_CONFIG.githubRepoUrl;
  repoLink.target = '_blank';
  repoLink.rel = 'noopener noreferrer';
  setI18n(repoLink, 'footer.repo');

  links.append(playLink, relLink, repoLink);
  inner.append(brand, links);
  footer.append(inner);
  return footer;
}

function buildLightboxOverlay(locale: Locale): HTMLElement {
  const overlay = el('div', 'lightbox');
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.dataset.lightbox = 'true';

  const dialog = el('div', 'lightbox-dialog');
  const bar = el('div', 'lightbox-bar');
  const counter = el('span', 'lightbox-counter');
  counter.dataset.lightboxCounter = 'true';

  const controls = el('div', 'lightbox-controls');
  const prevBtn = el('button', 'lightbox-btn', '←');
  prevBtn.type = 'button';
  prevBtn.dataset.lightboxPrev = 'true';
  prevBtn.setAttribute('aria-label', t(locale, 'gallery.prev'));

  const nextBtn = el('button', 'lightbox-btn', '→');
  nextBtn.type = 'button';
  nextBtn.dataset.lightboxNext = 'true';
  nextBtn.setAttribute('aria-label', t(locale, 'gallery.next'));

  const closeBtn = el('button', 'lightbox-btn', 'ESC ✕');
  closeBtn.type = 'button';
  closeBtn.dataset.lightboxClose = 'true';
  closeBtn.setAttribute('aria-label', t(locale, 'gallery.close'));

  controls.append(prevBtn, nextBtn, closeBtn);
  bar.append(counter, controls);

  const stage = el('div', 'lightbox-stage');
  const img = el('img', 'lightbox-img pixelated');
  img.dataset.lightboxImg = 'true';
  stage.append(img);

  const caption = el('p', 'lightbox-caption');
  caption.dataset.lightboxCaption = 'true';

  dialog.append(bar, stage, caption);
  overlay.append(dialog);
  return overlay;
}

export function mountSite(root: HTMLElement, initialLocale: Locale): void {
  let currentLocale = initialLocale;

  const skipLink = el('a', 'skip-link', t(currentLocale, 'skip.content'));
  skipLink.href = '#main-content';
  setI18n(skipLink, 'skip.content');

  const header = buildHeader(currentLocale);
  const main = el('main');
  main.id = 'main-content';

  const hero = buildHero(currentLocale);
  const descent = buildDescentSection(currentLocale);
  const operatives = buildOperativesSection(currentLocale);
  const manual = buildManualSection(currentLocale);

  const lightboxOverlay = buildLightboxOverlay(currentLocale);
  const lightbox = new GalleryLightbox(
    lightboxOverlay,
    GALLERY_SHOTS,
    currentLocale
  );

  const gallery = buildGallerySection(currentLocale, (index, trigger) => {
    lightbox.open(index, trigger);
  });
  const downloadHub = buildDownloadHub(currentLocale);
  const footer = buildFooter(currentLocale);

  main.append(hero, descent, operatives.section, manual.section, gallery, downloadHub);
  root.replaceChildren(skipLink, header, main, footer, lightboxOverlay);

  const videoController = new SiteVideoController(root, currentLocale);

  const applyLocale = (nextLocale: Locale): void => {
    currentLocale = nextLocale;
    persistLocale(nextLocale);
    document.documentElement.lang = nextLocale;
    document.title = t(nextLocale, 'meta.title');
    const metaDesc = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]'
    );
    if (metaDesc) {
      metaDesc.content = t(nextLocale, 'meta.description');
    }

    root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((node) => {
      const key = node.dataset.i18n as TranslationKey | undefined;
      if (key) node.textContent = t(nextLocale, key);
    });

    root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((node) => {
      const key = node.dataset.i18nAria as TranslationKey | undefined;
      if (key) node.setAttribute('aria-label', t(nextLocale, key));
    });

    root.querySelectorAll<HTMLImageElement>('[data-i18n-alt]').forEach((img) => {
      const key = img.dataset.i18nAlt as TranslationKey | undefined;
      if (key) img.alt = t(nextLocale, key);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-lang-btn]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.langBtn === nextLocale));
    });

    operatives.controller.setLocale(nextLocale);
    manual.controller.setLocale(nextLocale);
    lightbox.setLocale(nextLocale);
    videoController.setLocale(nextLocale);
  };

  root.querySelectorAll<HTMLButtonElement>('[data-lang-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.langBtn as Locale | undefined;
      if (code && code !== currentLocale) {
        applyLocale(code);
      }
    });
  });

  // Sync metadata immediately on mount
  applyLocale(currentLocale);

  // Subtle scroll reveals (transform + opacity only)
  const revealNodes = root.querySelectorAll<HTMLElement>('.reveal');
  if (typeof IntersectionObserver !== 'undefined') {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    revealNodes.forEach((node) => revealObserver.observe(node));
  } else {
    revealNodes.forEach((node) => node.classList.add('is-visible'));
  }
}

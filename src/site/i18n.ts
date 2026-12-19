import { SITE_CONFIG } from './config.ts';

export type Locale = 'es' | 'en';

export const SUPPORTED_LOCALES: readonly Locale[] = ['es', 'en'] as const;

export const TRANSLATIONS = {
  es: {
    'meta.title': 'The Underground — Arcade Run & Gun 16-Bit',
    'meta.description':
      'Run-and-gun 16-bit inspirado en Metal Slug. 4 sectores jugables hoy y más niveles en desarrollo, jefes mecánicos, ranking online y versión para navegador, celular y Windows.',
    'skip.content': 'Saltar al contenido',

    'nav.missions': 'Sectores',
    'nav.operatives': 'Operativos',
    'nav.arsenal': 'Arsenal',
    'nav.gallery': 'Capturas',
    'nav.download': 'Descargar',
    'nav.play': 'Jugar ahora',
    'nav.langLabel': 'Cambiar idioma',

    'hero.eyebrow': 'NEO GEO 16-BIT RUN & GUN · ARCHIVO DE OPERACIÓN',
    'hero.title': 'THE UNDERGROUND',
    'hero.subtitle':
      'Descendé desde el pozo minero hasta una ciudad sumergida a puro plomo, granadas y reflejo arcade. 4 sectores jugables hoy y más niveles en camino.',
    'hero.ctaPlay': 'Jugar online',
    'hero.ctaPlaySub': 'Gratis en el navegador · Sin registro',
    'hero.ctaWindows': 'Descargar para Windows',
    'hero.ctaWindowsSub': 'Instalador para PC · Gratis',
    'hero.pauseReel': 'Pausar video',
    'hero.playReel': 'Reproducir video',
    'hero.specRes': '480×270 NATIVO',
    'hero.specStages': '4 SECTORES + PRÓXIMOS NIVELES',
    'hero.specPlatforms': 'WEB · CELULAR · WINDOWS',
    'hero.specInput': 'TECLADO · GAMEPAD · TÁCTIL',

    'descent.eyebrow': 'CAMPAÑA ARCADE // EL DESCENSO',
    'descent.title': 'EL DESCENSO NO TERMINA ACÁ.',
    'descent.lead':
      'Por ahora podés jugar 4 sectores completos con sus jefes, y la campaña sigue creciendo con nuevos niveles más largos y difíciles.',
    'descent.upcoming.code': 'SECTOR 05+',
    'descent.upcoming.depth': 'PROFUNDIDAD CLASIFICADA',
    'descent.upcoming.title': 'PRÓXIMOS SECTORES EN DESARROLLO',
    'descent.upcoming.desc':
      'La Ciudad Sumergida no es el final. Ya estamos preparando nuevos sectores más largos y exigentes, junto a más opciones para conseguir vidas y continues.',
    'descent.upcoming.tag1': 'Nuevos sectores en camino',
    'descent.upcoming.tag2': 'Desafío de alta dificultad',
    'descent.upcoming.tag3': 'Más vidas y continues',
    'descent.bossLabel': 'AMENAZA DE SECTOR',
    'descent.weakPoint': 'Punto débil x2',
    'descent.depthLabel': 'PROFUNDIDAD',
    'descent.videoTogglePause': 'Pausar clip',
    'descent.videoTogglePlay': 'Reproducir clip',

    'sector.mine.code': 'SECTOR 01',
    'sector.mine.name': 'Sector Subterráneo',
    'sector.mine.sub': 'LA MINA',
    'sector.mine.desc':
      'Galerías industriales y plataformas suspendidas. Reventá válvulas de presión para escaldar tropas y soltá ganchos de grúa sobre blindados enemigos.',
    'sector.mine.tag1': 'Válvulas y grúas interactivas',
    'sector.mine.tag2': 'MechWalker aturdible (x2)',
    'sector.mine.tag3': '5 alijos → 1UP extra',
    'sector.mine.bossName': 'TERRA-DREADNOUGHT MK-IV',
    'sector.mine.bossNote':
      'Cuando pierda las placas frontales, descargá fuego directo al reactor expuesto.',

    'sector.foundry.code': 'SECTOR 02',
    'sector.foundry.name': 'Núcleo Fundido',
    'sector.foundry.sub': 'LA FUNDICIÓN',
    'sector.foundry.desc':
      'Pasarelas sobre magma activo, crisoles basculantes y tropa térmica. Cada salto exige lectura limpia entre ráfagas y chorros de escoria.',
    'sector.foundry.tag1': 'Plataformas sobre lava',
    'sector.foundry.tag2': 'Crisoles y válvulas criogénicas',
    'sector.foundry.tag3': 'Escudos direccionales',
    'sector.foundry.bossName': 'MAGMA-CRUSHER "VULCAN-02"',
    'sector.foundry.bossNote':
      'Esquivá su garra hidráulica articulada y castigá el núcleo entre barridos.',

    'sector.convoy.code': 'SECTOR 03',
    'sector.convoy.name': 'El Convoy',
    'sector.convoy.sub': 'TREN BLINDADO',
    'sector.convoy.desc':
      'A toda velocidad en una vagoneta minera junto a un tren blindado. Saltá a vagones marcados para rescatar aliados mientras esquivás bombardeos jetpack.',
    'sector.convoy.tag1': 'Combate sobre rieles dinámicos',
    'sector.convoy.tag2': 'Abordaje opcional y rescates',
    'sector.convoy.tag3': 'Tropa aérea con jetpack',
    'sector.convoy.bossName': 'LOCOMOTORA BLINDADA',
    'sector.convoy.bossNote':
      'Atacá la caldera cuando se abra el blindaje; podés derrotarla desde tu vagoneta o a bordo.',

    'sector.abyss.code': 'SECTOR 04',
    'sector.abyss.name': 'Ciudad Sumergida',
    'sector.abyss.sub': 'FOSA ABISAL',
    'sector.abyss.desc':
      'Esclusa, Central, Acuario y Bombeo bajo mareas vivas. Buceá por debajo del fuego cruzado, aprovechá el nivel del agua y convertí granadas en pulsos sonar.',
    'sector.abyss.tag1': 'Mareas dinámicas y nado',
    'sector.abyss.tag2': 'Pulso Sonar limpia-balas',
    'sector.abyss.tag3': '4 dínamos → 1UP extra',
    'sector.abyss.bossName': 'LEVIATHAN',
    'sector.abyss.bossNote':
      'En la Fosa Abisal, dispará dentro de sus fauces abiertas para daño doble.',

    'operatives.eyebrow': 'SELECCIÓN DE OPERATIVO',
    'operatives.title': 'DOS VETERANOS. TODO EL PLOMO.',
    'operatives.lead':
      'Dos estilos de juego distintos, animaciones completas para cada arma, disparo en 4 direcciones y combate cuerpo a cuerpo.',
    'operatives.statFire': 'Potencia',
    'operatives.statSpeed': 'Velocidad',
    'operatives.statArmor': 'Blindaje',
    'operatives.poseLabel': 'Vista en acción con:',
    'operatives.poseIdle': 'Guardia',
    'operatives.poseRun': 'Carrera',
    'operatives.poseShoot': 'Disparo',
    'operatives.classified': 'ARCHIVO CLASIFICADO',
    'operatives.classifiedDesc': 'Slot reservado para próximos operativos de la campaña.',

    'op.nacho.bio':
      'Especialista en asalto frontal. Aguanta mejor el castigo en combate cerrado y limpia barricadas sin perder el ritmo.',
    'op.ken.bio':
      'Especialista táctico de máxima movilidad. Ideal para esquivar patrones de jefe, cruzar vagones y explotar puntos débiles.',

    'manual.eyebrow': 'MANUAL DE CAMPO // ARSENAL Y MANDOS',
    'manual.title': 'EQUIPAMIENTO ESTÁNDAR',
    'manual.lead':
      'Las armas recogidas y su munición se conservan al reaparecer. Rescatá prisioneros y rompé cajas para mantener el arsenal cargado.',
    'manual.arsenalHeading': 'Armamento y combate',
    'manual.controlsHeading': 'Esquemas de control',
    'manual.controlsLead':
      'Pensado para sentirse instantáneo tanto con teclado, joystick plug-and-play o pantalla táctil en el celular.',

    'weapon.pistol.name': 'Pistola Táctica',
    'weapon.pistol.tag': 'INFINITA',
    'weapon.pistol.desc': 'Arma reglamentaria rápida y precisa en 4 direcciones. Nunca te deja a pie.',
    'weapon.shotgun.name': 'Escopeta [S]',
    'weapon.shotgun.tag': '5 PERDIGONES',
    'weapon.shotgun.desc': 'Abanico devastador a corta distancia; limpia escuadras y cajas de un solo tiro.',
    'weapon.rocket.name': 'Lanzacohetes [R]',
    'weapon.rocket.tag': 'EXPLOSIVO',
    'weapon.rocket.desc': 'Proyectil con aceleración y daño en área; perfora formaciones con escudo frontal.',
    'weapon.laser.name': 'Rifle Láser [L]',
    'weapon.laser.tag': 'PERFORANTE',
    'weapon.laser.desc': 'Haz continuo de alta velocidad que atraviesa escudos y múltiples enemigos en línea.',
    'weapon.grenade.name': 'Granada / Sonar',
    'weapon.grenade.tag': 'ARCO · PULSO',
    'weapon.grenade.desc': 'Parábola explosiva en superficie; bajo el agua se adapta a un pulso sonar que borra balas.',
    'weapon.melee.name': 'Corte Cuerpo a Cuerpo',
    'weapon.melee.tag': '+150 BONUS',
    'weapon.melee.desc': 'Automático al disparar a quemarropa: ignora escudos y suma bonificación arcade.',

    'controls.tab.keyboard': 'Teclado y Mouse',
    'controls.tab.gamepad': 'Gamepad / Joystick',
    'controls.tab.mobile': 'Móvil (3 modos)',

    'controls.kb.move.k': 'A / D · ← / →',
    'controls.kb.move.v': 'Moverse y apuntar lateral',
    'controls.kb.aim.k': 'W / ↑ · S / ↓',
    'controls.kb.aim.v': 'Apuntar arriba, agacharse o disparar abajo en el aire',
    'controls.kb.jump.k': 'Espacio / K',
    'controls.kb.jump.v': 'Saltar (S + Espacio o doble S baja plataformas)',
    'controls.kb.fire.k': 'J / Clic izq.',
    'controls.kb.fire.v': 'Disparar (o ataque cuerpo a cuerpo de cerca)',
    'controls.kb.bomb.k': 'L',
    'controls.kb.bomb.v': 'Lanzar granada / Pulso Sonar bajo el agua',
    'controls.kb.util.k': 'P / Esc · M',
    'controls.kb.util.v': 'Pausa · Silenciar audio',

    'controls.gp.move.k': 'Stick Izq. / D-Pad',
    'controls.gp.move.v': 'Movimiento en 8 direcciones, nado y navegación de menús',
    'controls.gp.jump.k': 'Botón Sur (A / ✕)',
    'controls.gp.jump.v': 'Saltar, bajar pasarelas con Abajo y nadar hacia arriba',
    'controls.gp.fire.k': 'Oeste (X / □) · RT',
    'controls.gp.fire.v': 'Disparar / Cuerpo a cuerpo',
    'controls.gp.bomb.k': 'Este (B / ○) · RB',
    'controls.gp.bomb.v': 'Granada / Pulso Sonar',
    'controls.gp.start.k': 'Start / Options',
    'controls.gp.start.v': 'Pausar o confirmar en pantallas arcade',
    'controls.gp.note.k': 'Plug & Play',
    'controls.gp.note.v': 'Funciona directo en navegador y en la app de escritorio Windows',

    'controls.mb.stick.k': 'Mitad izquierda',
    'controls.mb.stick.v': 'Stick flotante de 8 direcciones (aparece donde apoyás el pulgar)',
    'controls.mb.scheme1.k': 'Botón + Toque',
    'controls.mb.scheme1.v': 'Predeterminado: botón JUMP regulable + tocar derecha para disparar',
    'controls.mb.scheme2.k': 'Gestos',
    'controls.mb.scheme2.v': 'Tocar para disparar, deslizar hacia arriba para saltar o nadar',
    'controls.mb.scheme3.k': 'Clásico',
    'controls.mb.scheme3.v': 'Botones dedicados JUMP y FIRE estilo arcade en la esquina derecha',
    'controls.mb.bomb.k': 'Botón BOMB',
    'controls.mb.bomb.v': 'Granada en superficie y Pulso Sonar al sumergirse',
    'controls.mb.practice.k': 'Modo Práctica',
    'controls.mb.practice.v': 'Probá los 3 esquemas en el Sector 1 sin perder vidas ni afectar récords',

    'gallery.eyebrow': 'REGISTRO VISUAL',
    'gallery.title': 'CAPTURAS EN PIXEL PURO',
    'gallery.lead': 'Tocá cualquier imagen para abrirla a escala nítida.',
    'gallery.zoomHint': 'Ampliar',
    'gallery.close': 'Cerrar visor',
    'gallery.prev': 'Captura anterior',
    'gallery.next': 'Captura siguiente',

    'shot.01.caption': 'Pantalla principal — Menú arcade, ranking online y acceso rápido',
    'shot.02.caption': 'Selección de operativo — Nacho Cheese y Ken Burgees',
    'shot.03.caption': 'Sector 01: La Mina — Combate entre válvulas, cajas y grúas',
    'shot.04.caption': 'Jefe Sector 01 — Terra-Dreadnought MK-IV en fase de brecha',
    'shot.05.caption': 'Jefe Sector 02 — Magma-Crusher "Vulcan-02" en el Núcleo Fundido',
    'shot.06.caption': 'Sector 03: El Convoy — Persecución en vagoneta junto al tren blindado',
    'shot.07.caption': 'Sector 04: Ciudad Sumergida — Nado táctico con marea alta',
    'shot.08.caption': 'Jefe Sector 04 — Leviathan en la Fosa Abisal',

    'download.eyebrow': 'DESPLIEGUE INMEDIATO',
    'download.title': 'ELEGÍ CÓMO BAJAR AL SUBSUELO',
    'download.lead':
      'Jugalo ahora mismo desde el navegador, descargá el instalador para Windows o llevalo en tu celular.',

    'hub.web.badge': 'INSTANTÁNEO',
    'hub.web.title': 'Jugar Online',
    'hub.web.desc':
      'Abre directo en pantalla completa en tu navegador, con ranking global online, guardado de récords y sonido arcade clásico.',
    'hub.web.cta': 'Iniciar partida ahora',
    'hub.web.meta': 'Chrome · Firefox · Edge · Safari',

    'hub.win.badge': 'WINDOWS',
    'hub.win.title': 'Instalador Windows',
    'hub.win.desc':
      'Versión instalable para PC con acceso directo en el escritorio, pantalla completa (F11 / Alt+Enter) y soporte nativo de joystick.',
    'hub.win.cta': 'Descargar para Windows',
    'hub.win.meta': 'Windows 10/11 · v0.2.1 · GitHub Releases',
    'hub.win.smartscreen':
      'Si Windows avisa "editor desconocido": Más información → Ejecutar de todas formas.',

    'hub.pwa.badge': 'CELULAR',
    'hub.pwa.title': 'Descargar en el celular',
    'hub.pwa.desc':
      'Jugá desde el teléfono con controles táctiles a pantalla completa y guardalo en tu pantalla de inicio para jugar incluso sin conexión.',
    'hub.pwa.cta': 'Abrir en el celular',
    'hub.pwa.meta': 'Android · iOS · Pantalla completa',

    'footer.developedBy': 'Desarrollado por',
    'footer.repo': 'Ver código en GitHub',
    'footer.releases': 'Releases',
    'footer.play': 'Jugar',
  },
  en: {
    'meta.title': 'The Underground — 16-Bit Arcade Run & Gun',
    'meta.description':
      '16-bit Metal Slug–inspired run-and-gun. 4 playable sectors today with deeper stages in development, mechanical bosses, online leaderboard, and browser, mobile, and Windows builds.',
    'skip.content': 'Skip to content',

    'nav.missions': 'Sectors',
    'nav.operatives': 'Operatives',
    'nav.arsenal': 'Arsenal',
    'nav.gallery': 'Screens',
    'nav.download': 'Download',
    'nav.play': 'Play now',
    'nav.langLabel': 'Switch language',

    'hero.eyebrow': 'NEO GEO 16-BIT RUN & GUN · FIELD DOSSIER',
    'hero.title': 'THE UNDERGROUND',
    'hero.subtitle':
      'Fight from the mining shaft to a flooded abyssal city with heavy firepower, grenades, and pure arcade reflexes. 4 playable sectors today, with deeper stages on the way.',
    'hero.ctaPlay': 'Play online',
    'hero.ctaPlaySub': 'Free in browser · No signup',
    'hero.ctaWindows': 'Download for Windows',
    'hero.ctaWindowsSub': 'PC installer · Free',
    'hero.pauseReel': 'Pause video',
    'hero.playReel': 'Play video',
    'hero.specRes': '480×270 NATIVE',
    'hero.specStages': '4 SECTORS + MORE COMING',
    'hero.specPlatforms': 'WEB · MOBILE · WINDOWS',
    'hero.specInput': 'KEYBOARD · GAMEPAD · TOUCH',

    'descent.eyebrow': 'ARCADE CAMPAIGN // THE DESCENT',
    'descent.title': 'THE DESCENT KEEPS GOING.',
    'descent.lead':
      'Four complete sectors and bosses are playable right now — and the campaign keeps expanding with longer, tougher stages deeper underground.',
    'descent.upcoming.code': 'SECTOR 05+',
    'descent.upcoming.depth': 'DEPTH CLASSIFIED',
    'descent.upcoming.title': 'DEEPER SECTORS IN DEVELOPMENT',
    'descent.upcoming.desc':
      'The flooded city is not the end. Longer, harder sectors beyond the abyss are in the works, along with new ways to earn extra lives and continues.',
    'descent.upcoming.tag1': 'New sectors on the way',
    'descent.upcoming.tag2': 'Higher endgame difficulty',
    'descent.upcoming.tag3': 'More lives & continues',
    'descent.bossLabel': 'SECTOR THREAT',
    'descent.weakPoint': '2x Weak Point',
    'descent.depthLabel': 'DEPTH',
    'descent.videoTogglePause': 'Pause clip',
    'descent.videoTogglePlay': 'Play clip',

    'sector.mine.code': 'SECTOR 01',
    'sector.mine.name': 'Subterranean Sector',
    'sector.mine.sub': 'THE MINE',
    'sector.mine.desc':
      'Industrial shafts and suspended catwalks. Shoot pressure valves to scald enemy squads and snap crane hooks to drop steel decks onto heavy armor.',
    'sector.mine.tag1': 'Interactive valves & cranes',
    'sector.mine.tag2': 'Stunnable MechWalker (2x)',
    'sector.mine.tag3': '5 caches → Extra 1UP',
    'sector.mine.bossName': 'TERRA-DREADNOUGHT MK-IV',
    'sector.mine.bossNote':
      'Once its front armor breaches, pour concentrated fire straight into the glowing reactor.',

    'sector.foundry.code': 'SECTOR 02',
    'sector.foundry.name': 'Molten Core',
    'sector.foundry.sub': 'THE FOUNDRY',
    'sector.foundry.desc':
      'Volcanic catwalks over active magma, tipping slag crucibles, and thermal troopers. Every jump demands sharp timing between heat surges.',
    'sector.foundry.tag1': 'Volcanic platforms & magma',
    'sector.foundry.tag2': 'Slag crucibles & cryo valves',
    'sector.foundry.tag3': 'Directional riot shields',
    'sector.foundry.bossName': 'MAGMA-CRUSHER "VULCAN-02"',
    'sector.foundry.bossNote':
      'Dodge its articulated hydraulic pincer claw and punish the core between sweeps.',

    'sector.convoy.code': 'SECTOR 03',
    'sector.convoy.name': 'El Convoy',
    'sector.convoy.sub': 'ARMORED TRAIN',
    'sector.convoy.desc':
      'Full throttle on a gold mine cart beside an armored war train. Leap onto marked cars to rescue operatives while dodging jetpack bombardments.',
    'sector.convoy.tag1': 'High-speed rail combat',
    'sector.convoy.tag2': 'Optional boarding & rescues',
    'sector.convoy.tag3': 'Jetpack strike squads',
    'sector.convoy.bossName': 'ARMORED LOCOMOTIVE',
    'sector.convoy.bossNote':
      'Strike the boiler when its blast shutters open — win from your mine cart or on board.',

    'sector.abyss.code': 'SECTOR 04',
    'sector.abyss.name': 'Ciudad Sumergida',
    'sector.abyss.sub': 'ABYSSAL TRENCH',
    'sector.abyss.desc':
      'Esclusa, Central, Acuario, and Bombeo under living tides. Dive beneath crossfire, ride high water to upper decks, and trigger bullet-clearing sonar pulses.',
    'sector.abyss.tag1': 'Dynamic tides & swimming',
    'sector.abyss.tag2': 'Bullet-clearing Sonar Pulse',
    'sector.abyss.tag3': '4 dynamos → Extra 1UP',
    'sector.abyss.bossName': 'LEVIATHAN',
    'sector.abyss.bossNote':
      'Inside the Abyssal Trench, fire directly into its open jaws for double damage.',

    'operatives.eyebrow': 'OPERATIVE ROSTER',
    'operatives.title': 'TWO VETERANS. ALL FIREPOWER.',
    'operatives.lead':
      'Two distinct playstyles, full animations for every weapon, 4-directional aiming, and close-quarters melee.',
    'operatives.statFire': 'Firepower',
    'operatives.statSpeed': 'Speed',
    'operatives.statArmor': 'Armor',
    'operatives.poseLabel': 'Live sprite preview:',
    'operatives.poseIdle': 'Idle',
    'operatives.poseRun': 'Run',
    'operatives.poseShoot': 'Shoot',
    'operatives.classified': 'CLASSIFIED FILE',
    'operatives.classifiedDesc': 'Slot reserved for upcoming campaign operatives.',

    'op.nacho.bio':
      'Front-line heavy assault specialist. Absorbs pressure in tight corridors and tears through barricades without breaking stride.',
    'op.ken.bio':
      'High-mobility tech specialist. Built for weaving through boss curtains, boarding moving train cars, and punishing weak points.',

    'manual.eyebrow': 'FIELD MANUAL // ARSENAL & CONTROLS',
    'manual.title': 'STANDARD ISSUE GEAR',
    'manual.lead':
      'Picked-up weapons and remaining ammo carry across respawns. Rescue prisoners and smash crates to keep heavy ordnance flowing.',
    'manual.arsenalHeading': 'Weapons & combat',
    'manual.controlsHeading': 'Control schemes',
    'manual.controlsLead':
      'Tuned for crisp response on keyboard, plug-and-play gamepads, and mobile touchscreens alike.',

    'weapon.pistol.name': 'Tactical Pistol',
    'weapon.pistol.tag': 'INFINITE',
    'weapon.pistol.desc': 'Fast, reliable 4-directional sidearm. Always ready when heavy ammo runs dry.',
    'weapon.shotgun.name': 'Shotgun [S]',
    'weapon.shotgun.tag': '5-PELLET SPREAD',
    'weapon.shotgun.desc': 'Devastating close-range blast that shreds squads and supply crates in one pull.',
    'weapon.rocket.name': 'Rocket Launcher [R]',
    'weapon.rocket.tag': 'SPLASH DAMAGE',
    'weapon.rocket.desc': 'Accelerating smoke-trail warheads that punch straight past frontal riot shields.',
    'weapon.laser.name': 'Laser Gun [L]',
    'weapon.laser.tag': 'PIERCING BEAM',
    'weapon.laser.desc': 'High-velocity piercing beam that slices through shields and lined-up targets.',
    'weapon.grenade.name': 'Grenade / Sonar',
    'weapon.grenade.tag': 'ARC · PULSE',
    'weapon.grenade.desc': 'Parabolic blast on land; converts underwater into a bullet-clearing sonar pulse.',
    'weapon.melee.name': 'Close-Quarters Slash',
    'weapon.melee.tag': '+150 BONUS',
    'weapon.melee.desc': 'Triggers automatically at point-blank range — bypasses shields for bonus points.',

    'controls.tab.keyboard': 'Keyboard & Mouse',
    'controls.tab.gamepad': 'Gamepad',
    'controls.tab.mobile': 'Mobile (3 modes)',

    'controls.kb.move.k': 'A / D · ← / →',
    'controls.kb.move.v': 'Move & aim horizontally',
    'controls.kb.aim.k': 'W / ↑ · S / ↓',
    'controls.kb.aim.v': 'Aim up, crouch, or fire straight down mid-air',
    'controls.kb.jump.k': 'Space / K',
    'controls.kb.jump.v': 'Jump (S + Space or double-tap S drops through catwalks)',
    'controls.kb.fire.k': 'J / Left Click',
    'controls.kb.fire.v': 'Shoot (or close-range melee slash)',
    'controls.kb.bomb.k': 'L',
    'controls.kb.bomb.v': 'Throw grenade / Underwater Sonar Pulse',
    'controls.kb.util.k': 'P / Esc · M',
    'controls.kb.util.v': 'Pause · Mute audio',

    'controls.gp.move.k': 'Left Stick / D-Pad',
    'controls.gp.move.v': '8-way movement, swimming, and menu navigation',
    'controls.gp.jump.k': 'South (A / ✕)',
    'controls.gp.jump.v': 'Jump, drop through platforms with Down, and swim up',
    'controls.gp.fire.k': 'West (X / □) · RT',
    'controls.gp.fire.v': 'Fire weapon / Close-quarters slash',
    'controls.gp.bomb.k': 'East (B / ○) · RB',
    'controls.gp.bomb.v': 'Grenade / Sonar Pulse',
    'controls.gp.start.k': 'Start / Options',
    'controls.gp.start.v': 'Pause or confirm on arcade menus',
    'controls.gp.note.k': 'Plug & Play',
    'controls.gp.note.v': 'Works natively in both web browsers and the Windows desktop app',

    'controls.mb.stick.k': 'Left half',
    'controls.mb.stick.v': 'Floating 8-way thumbstick spawns wherever your thumb lands',
    'controls.mb.scheme1.k': 'Button + Tap',
    'controls.mb.scheme1.v': 'Default: hold-to-jump button + tap/hold right half to fire',
    'controls.mb.scheme2.k': 'Gestures',
    'controls.mb.scheme2.v': 'Tap right half to shoot, swipe up to jump or swim',
    'controls.mb.scheme3.k': 'Classic',
    'controls.mb.scheme3.v': 'Dedicated arcade JUMP and FIRE buttons in bottom-right',
    'controls.mb.bomb.k': 'BOMB button',
    'controls.mb.bomb.v': 'Throws grenades on land and fires Sonar Pulse underwater',
    'controls.mb.practice.k': 'Practice Mode',
    'controls.mb.practice.v': 'Test all 3 schemes on Stage 1 without losing lives or touching scores',

    'gallery.eyebrow': 'VISUAL ARCHIVE',
    'gallery.title': 'CRISP PIXEL-PERFECT SCREENS',
    'gallery.lead': 'Click any frame to inspect it at full sharp scale.',
    'gallery.zoomHint': 'Inspect',
    'gallery.close': 'Close viewer',
    'gallery.prev': 'Previous screenshot',
    'gallery.next': 'Next screenshot',

    'shot.01.caption': 'Title screen — Arcade menu, online ranking & quick launch',
    'shot.02.caption': 'Operative select — Nacho Cheese & Ken Burgees',
    'shot.03.caption': 'Sector 01: The Mine — Steam valves, crates & overhead cranes',
    'shot.04.caption': 'Sector 01 Boss — Terra-Dreadnought MK-IV breached reactor phase',
    'shot.05.caption': 'Sector 02 Boss — Magma-Crusher "Vulcan-02" in the Molten Core',
    'shot.06.caption': 'Sector 03: El Convoy — Mine cart firefight alongside the armored train',
    'shot.07.caption': 'Sector 04: Ciudad Sumergida — Tactical swimming under high tide',
    'shot.08.caption': 'Sector 04 Boss — Leviathan in the Abyssal Trench',

    'download.eyebrow': 'READY TO DEPLOY',
    'download.title': 'CHOOSE HOW YOU DROP IN',
    'download.lead':
      'Play immediately in your browser, grab the Windows installer, or take it on your phone.',

    'hub.web.badge': 'INSTANT',
    'hub.web.title': 'Play Online',
    'hub.web.desc':
      'Launches straight into fullscreen in your browser with global online leaderboards, local high scores, and classic arcade sound.',
    'hub.web.cta': 'Launch game now',
    'hub.web.meta': 'Chrome · Firefox · Edge · Safari',

    'hub.win.badge': 'WINDOWS',
    'hub.win.title': 'Windows Installer',
    'hub.win.desc':
      'Standalone PC version with desktop shortcut, true fullscreen (F11 / Alt+Enter), and plug-and-play gamepad support.',
    'hub.win.cta': 'Download for Windows',
    'hub.win.meta': 'Windows 10/11 · v0.2.1 · GitHub Releases',
    'hub.win.smartscreen':
      'If Windows shows "unknown publisher": click More info → Run anyway.',

    'hub.pwa.badge': 'MOBILE',
    'hub.pwa.title': 'Download on mobile',
    'hub.pwa.desc':
      'Play on your phone with fullscreen touch controls and add it to your home screen to play even offline.',
    'hub.pwa.cta': 'Open on mobile',
    'hub.pwa.meta': 'Android · iOS · Fullscreen',

    'footer.developedBy': 'Developed by',
    'footer.repo': 'View source on GitHub',
    'footer.releases': 'Releases',
    'footer.play': 'Play',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.es;

export function t(locale: Locale, key: TranslationKey): string {
  return TRANSLATIONS[locale][key];
}

export function detectInitialLocale(
  storedValue?: string | null,
  navigatorLang?: string | null
): Locale {
  if (storedValue === 'es' || storedValue === 'en') {
    return storedValue;
  }
  if (navigatorLang && navigatorLang.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'es';
}

export function loadStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(SITE_CONFIG.storageLangKey);
    return detectInitialLocale(stored, null);
  } catch {
    return 'es';
  }
}

export function persistLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(SITE_CONFIG.storageLangKey, locale);
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

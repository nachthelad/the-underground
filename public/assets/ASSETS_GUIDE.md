# The Underground — Guía de Assets Reales (`public/assets/`)

Todos los archivos listados abajo son **opcionales**. Si un archivo todavía no existe en `public/assets/`, `BootScene` detecta la ausencia sin errores y genera automáticamente su placeholder procedural bajo la misma clave (`key`). En cuanto guardes un PNG válido en su ruta exacta y recargues el juego, el asset real reemplaza al placeholder de forma automática.

> **Resolución lógica del juego:** `480 × 270` px (pixel art, `pixelArt: true`, sin antialiasing).  
> **Formato recomendado:** PNG con canal alfa (fondo transparente para sprites, FX, jefes y capas parallax `mid`).

---

## 1. Tabla Maestra de Assets Esperados

### UI y Pantallas

| Clave (`ASSET_KEYS`) | Ruta relativa en `public/` | Dimensiones (px) | Notas |
| --- | --- | --- | --- |
| `ui_portrait` | `assets/ui/portrait_1p.png` | `48 × 48` | Retrato del protagonista en el HUD superior (se muestra escalado a `24 × 24` px). |
| `bg_title` | `assets/ui/title_bg.png` | `480 × 270` | Ilustración de fondo para `TitleScene`. Si falta, usa el parallax animado del Stage 1. |
| `bg_victory` | `assets/ui/victory_bg.png` | `480 × 270` | Fondo de la pantalla `MISSION COMPLETE!` (`VictoryScene`). |
| `bg_epilogue` | `assets/ui/epilogue_bg.png` | `480 × 270` | Fondo de la pantalla final `THE MISSION IS OVER. END`. |

### Fondos Parallax (Tileables Horizontalmente)

| Clave (`ASSET_KEYS`) | Ruta relativa en `public/` | Dimensiones (px) | Parallax | Notas |
| --- | --- | --- | --- | --- |
| `s1_bg_far` | `assets/backgrounds/stage1_far.png` | `480 × 270` | `0.22×` | Capa lejana Stage 1 (túneles profundos). Debe conectar borde izquierdo con derecho sin corte. |
| `s1_bg_mid` | `assets/backgrounds/stage1_mid.png` | `480 × 270` | `0.55×` | Capa media Stage 1 (columnas, vigas, cañerías). **Fondo transparente** y tileable en X. |
| `s2_bg_far` | `assets/backgrounds/stage2_far.png` | `480 × 270` | `0.22×` | Capa lejana Stage 2 (caverna volcánica / cascadas de lava). Tileable en X. |
| `s2_bg_mid` | `assets/backgrounds/stage2_mid.png` | `480 × 270` | `0.55×` | Capa media Stage 2 (puentes grúa, cadenas, pilares de fundición). **Fondo transparente** y tileable en X. |

### Sprite Sheets Animados y Pickups

| Clave (`ASSET_KEYS`) | Ruta relativa en `public/` | Tamaño por frame (px) | Frames totales | Tamaño tira horizontal (px) | Dirección base | Hitbox jugable (px) |
| --- | --- | --- | --- | --- | --- | --- |
| `player_sheet` | `assets/sprites/player.png` | `64 × 64` | `16` | `1024 × 64` | Mirando **derecha** | `14 × 28` (pie) / `16 × 16` (agachado) |
| `trooper_sheet` | `assets/sprites/shield_trooper.png` | `64 × 64` | `8` | `512 × 64` | Mirando **derecha** | `20 × 28` |
| `drone_sheet` | `assets/sprites/spider_drone.png` | `48 × 48` | `6` | `288 × 48` | Centrado (simétrico) | `20 × 16` |
| `mech_sheet` | `assets/sprites/mech_walker.png` | `96 × 96` | `10` | `960 × 96` | Mirando **derecha** | `44 × 40` |
| `ally_sheet` | `assets/sprites/ally_npc.png` | `48 × 48` | `6` | `288 × 48` | Mirando **derecha** | `14 × 26` |
| `pickup_sheet` | `assets/sprites/pickups.png` | `24 × 24` | `4` | `96 × 24` | Frontal | `14 × 14` |
| `fx_explosion` | `assets/fx/explosion.png` | `64 × 64` | `8` | `512 × 64` | Centrado | N/A (FX visual) |

### Jefes (Base Hull)

| Clave (`ASSET_KEYS`) | Ruta relativa en `public/` | Dimensiones recomendadas (px) | Dirección base | Hitbox jugable (px) |
| --- | --- | --- | --- | --- |
| `boss1_body` | `assets/bosses/terra_dreadnought.png` | `136 × 116` | Mirando **izquierda** | `124 × 90` |
| `boss2_body` | `assets/bosses/vulcan_02.png` | `140 × 132` | Mirando **izquierda** | `112 × 118` |
| `boss2_claw` | `assets/bosses/vulcan_claw.png` | `44 × 30` | Mirando **izquierda** | Garra hidráulica articulada de Vulcan-02 |
| `boss2_arm` | `assets/bosses/vulcan_arm.png` | `32 × 12` | Tileable X | Brazo/pistón hidráulico de Vulcan-02 |
| `pickup_1up` | `assets/sprites/pickup_1up.png` | `24 × 24` | Frontal | Caja verde esmeralda de Vida Extra (`1UP`) soltada por cajas clave |

### Tiles de Entorno y Props Destructibles

| Clave (`ASSET_KEYS`) | Ruta relativa en `public/` | Dimensiones (px) | Tileable X | Notas |
| --- | --- | --- | --- | --- |
| `ground_tile` | `assets/tiles/stage1_ground.png` | `64 × 32` | Sí | Piso industrial Stage 1 con chapa antiderrapante, rayas diagonales desgastadas y paneles remachados. |
| `platform_tile` | `assets/tiles/stage1_platform.png` | `64 × 12` | Sí | Pasarela saltable Stage 1 con deck superior claro y celosía metálica oxidada (fondo transparente). |
| `ground_tile_volcanic` | `assets/tiles/stage2_ground.png` | `64 × 32` | Sí | Piso volcánico Stage 2 de basalto oscuro con fisuras de magma y rayas de peligro naranjas. |
| `platform_tile_volcanic` | `assets/tiles/stage2_platform.png` | `64 × 12` | Sí | Pasarela metálica Stage 2 con reflejo cálido de lava inferior (fondo transparente). |
| `lava_tile` | `assets/tiles/stage2_lava.png` | `64 × 32` | Sí | Superficie de lava fundida con scroll horizontal animado. |
| `crate` | `assets/tiles/crate.png` | `24 × 24` | No | Caja militar destructible de madera con vetas y esquineros metálicos remachados. |
| `crate_damaged` | `assets/tiles/crate_damaged.png` | `24 × 24` | No | Caja astillada y agrietada tras recibir daño. |

> **Nota sobre variantes/estados:** Cuando uses sprites reales, los **Thermal ShieldTroopers** (Stage 2) y la **Fase 2 Overdrive** de ambos jefes aplican automáticamente un tinte térmico/dañado sobre el sprite real sin revertir al placeholder.

---

## 2. Reglas de Alineación y Padding (Hitboxes)

Para que las colisiones y el contacto con el piso/plataformas sean exactos al instante:

1. **Personajes terrestres (`player_sheet`, `trooper_sheet`, `mech_sheet`, `ally_sheet`, `pickup_sheet`, `boss1_body`, `boss2_body`):**
   - Usan `origin(0.5, 1)` (anclados al **borde inferior central**).
   - **Centrá al personaje horizontalmente** dentro del frame y apoyá sus **pies/orugas en la última fila de píxeles inferior** del frame (`y = frameHeight`).
   - El espacio transparente sobrante a los costados y arriba no afecta la hitbox: `applyAnchoredHitbox()` la centra automáticamente respecto al tamaño real del frame.
2. **Enemigos aéreos y FX (`drone_sheet`, `fx_explosion`):**
   - Usan `origin(0.5, 0.5)`. Dibujá el núcleo centrado tanto en X como en Y dentro del frame.

---

## 3. Orden de Frames por Sprite Sheet

Phaser corta los sprite sheets en grilla de izquierda a derecha, de arriba hacia abajo. Podés entregarlos como **tira horizontal única** (recomendado) o en varias filas siempre que respeten exactamente el tamaño de frame y el índice lineal (`0, 1, 2, ...`).

> Si estás probando un PNG parcial con menos frames (por ejemplo solo `idle`), `BootScene` registrará únicamente las animaciones cuyos frames existan en la imagen, sin tirar errores.

### `assets/sprites/player.png` (`64 × 64`, 16 frames)

| Animación (`ANIM_KEYS`) | Frames | FPS | Loop | Descripción |
| --- | --- | --- | --- | --- |
| `player_idle` | `0 – 3` (4) | `6` | Sí | Respiración / postura de guardia mirando derecha |
| `player_run` | `4 – 9` (6) | `12` | Sí | Ciclo de carrera run & gun |
| `player_jump` | `10 – 11` (2) | `8` | No | Impulso ascendente / pose en el aire |
| `player_crouch` | `12 – 13` (2) | `6` | Sí | Agachado apuntando (pies apoyados en el fondo del frame) |
| `player_shoot` | `14 – 15` (2) | `14` | No | Retroceso de disparo / fogonazo en postura de pie |

### `assets/sprites/shield_trooper.png` (`64 × 64`, 8 frames)

| Animación (`ANIM_KEYS`) | Frames | FPS | Loop | Descripción |
| --- | --- | --- | --- | --- |
| `trooper_idle` | `0 – 1` (2) | `4` | Sí | En guardia detrás del escudo frontal |
| `trooper_walk` | `2 – 5` (4) | `8` | Sí | Marcha táctica con escudo al frente |
| `trooper_shoot` | `6 – 7` (2) | `10` | No | Asoma rifle y dispara ráfaga |

### `assets/sprites/spider_drone.png` (`48 × 48`, 6 frames)

| Animación (`ANIM_KEYS`) | Frames | FPS | Loop | Descripción |
| --- | --- | --- | --- | --- |
| `drone_hover` | `0 – 3` (4) | `10` | Sí | Vuelo estacionario / rotor girando |
| `drone_telegraph` | `4 – 5` (2) | `14` | Sí | Carga roja del sensor antes de disparar |

### `assets/sprites/mech_walker.png` (`96 × 96`, 10 frames)

| Animación (`ANIM_KEYS`) | Frames | FPS | Loop | Descripción |
| --- | --- | --- | --- | --- |
| `mech_idle` | `0 – 1` (2) | `4` | Sí | Postura pesada con vibración de motor |
| `mech_walk` | `2 – 5` (4) | `7` | Sí | Caminata cuadrúpeda pesada |
| `mech_telegraph` | `6 – 7` (2) | `12` | Sí | Aviso luminoso en cañones/visor previo a la ráfaga |
| `mech_shoot` | `8 – 9` (2) | `12` | No | Disparo de cañón pesado doble con retroceso |

### `assets/sprites/ally_npc.png` (`48 × 48`, 6 frames)

| Animación (`ANIM_KEYS`) | Frames | FPS | Loop | Descripción |
| --- | --- | --- | --- | --- |
| `ally_captive` | `0 – 1` (2) | `4` | Sí | Prisionero atado pidiendo ayuda |
| `ally_run` | `2 – 5` (4) | `10` | Sí | Rescatado escapando corriendo y saludando |

### `assets/sprites/pickups.png` (`24 × 24`, 4 frames estáticos)

| Frame | Contenido |
| --- | --- |
| `0` | Caja `[S]` — Shotgun |
| `1` | Caja `[R]` — Rocket Launcher |
| `2` | Caja `[L]` — Laser Gun |
| `3` | Caja `[B]` — Bombs / Granadas (+5) |

### `assets/fx/explosion.png` (`64 × 64`, hasta 8 frames en tira horizontal)

| Animación (`ANIM_KEYS`) | Frames | FPS | Loop | Descripción |
| --- | --- | --- | --- | --- |
| `fx_explosion_play` | `0 – 7` (2 a 8) | `18` | No | Destello inicial → bola de fuego → humo disipándose (se destruye al terminar) |

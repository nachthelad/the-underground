# The Underground — Roadmap de Próximas Mejoras

Ideas y features planificadas para futuras iteraciones (post-implementación de Nacho Cheese, 4 armas con spritesheets propios y animación `jump_up`).

---

## 1. Jugabilidad y combate (alto impacto inmediato)

- [x] **Ataque cuerpo a cuerpo automático (puñetazo)**: al disparar a muy corta distancia de infantería (`ShieldTrooper`) o cajas, ejecutar un golpe melee rápido que ignore escudos frontales y otorgue bonus de puntos.
- [ ] **Animaciones de combate faltantes y apuntado**:
  - `run_shoot` (correr disparando), `crouch_shoot` (agachado disparando), `hurt` / `death`.
  - Evaluar apuntado diagonal (8 direcciones) para mejorar el combate vertical.
- [ ] **Vehículo / Slug pilotable (Mining Rig / Drill Tank)**: sección dedicada en Stage 1 o Stage 2 con armadura propia (3 hits), cañón pesado y eyección antes de explotar.
- [ ] **Combo / Multiplicador de puntaje + Stage Clear Tally**: encadenar bajas o rescatar aliados sin recibir daño suma multiplicador; al completar cada nivel mostrar pantalla resumen tipo Neo Geo (aliados rescatados × bonus, precisión, tiempo restante).

## 2. Contenido (personajes, armas, niveles y enemigos)

- [ ] **2do personaje jugable (`slot_2` en `src/config/characters.ts`)**: aprovechar la arquitectura ya armada (`CharacterSelectScene` + `stats`) para sumar un personaje más ágil (mayor velocidad/salto o doble salto, menor armadura o distinta arma base).
- [x] **Stage 3 — El Convoy**. Abordajes, soldados con propulsores y combate contra la locomotora.
- [x] **Stage 4 — Ciudad Sumergida**. Cuatro zonas con mareas, natación, pulso sónico, dínamos y combate contra Leviathan y salida a la superficie.
- [x] **Stage 5 — Último Frente**. Salí del túnel, cruzá las trincheras y el puente bajo fuego de mortero y destruí los cuatro depósitos de combustible para ganar una vida. Las ametralladoras giran y fijan la mira antes de cada ráfaga. El blindado Bastión 05 avanza y dispara salvas de hasta tres proyectiles que atraviesan las plataformas.
- [ ] **Posible expansión — Ciudadela Orbital**. Prototipo conservado en la rama `codex/orbital-citadel` y en el [PR #14](https://github.com/nachthelad/the-underground/pull/14), fuera de la campaña principal.
- [ ] **Otras ideas de enemigos**
  - **Lanzagranadas en plataformas elevadas** (para explotar `aim_up` y `jump_up`).
  - **Enemigo kamikaze rápido** para variar el ritmo entre `ShieldTrooper` y `SpiderDrone`.
- [ ] **Nuevas armas**:
  - **Heavy Machine Gun (HMG)**: ráfaga rápida con ligera dispersión.
  - **Flamethrower**: corto alcance, daño continuo que atraviesa escudos.

## 3. Modos, controles y pulido arcade

- [ ] **Soporte nativo para Gamepad (Gamepad API)**: compatibilidad con joysticks Xbox / PlayStation / Switch en navegador.
- [ ] **Selector de dificultad (Easy / Arcade / Insane)** y **Boss Rush Mode** (desbloqueable al terminar la campaña, con tabla propia en `HighScoreManager`).
- [ ] **Co-op local 2P**: usando los slots de personajes (teclado compartido o gamepad).
- [ ] **"Juice" y feedback visual**:
  - Hitstop breve (20–40 ms) en impactos de Rocket/Shotgun y golpes finales de jefes.
  - Humo persistente en enemigos/jefes muy dañados.
  - Números flotantes de score y pickups (`+500`, `1UP!`, `HEAVY!`) usando `PixelFont`.

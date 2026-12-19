import Phaser from 'phaser';
import { GAME_CONFIG } from './config/constants';
import { BootScene } from './scenes/BootScene';
import { CharacterSelectScene } from './scenes/CharacterSelectScene';
import { ControlsScene } from './scenes/ControlsScene';
import { ConvoyScene } from './scenes/ConvoyScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { RankingScene } from './scenes/RankingScene';
import { SettingsScene } from './scenes/SettingsScene';
import { TitleScene } from './scenes/TitleScene';
import { VictoryScene } from './scenes/VictoryScene';
import { pwaInstallManager } from './pwa/installManager';
import { registerServiceWorker } from './pwa/registerSw';
import { rankingManager } from './systems/RankingManager';
import { soundManager } from './systems/SoundManager';
import { createSupabaseLeaderboardProviderFromEnv } from './systems/SupabaseLeaderboardProvider';
import { touchControls } from './ui/TouchControls';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_CONFIG.WIDTH,
  height: GAME_CONFIG.HEIGHT,
  backgroundColor: '#090b10',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  input: {
    activePointers: 4,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_CONFIG.WIDTH,
    height: GAME_CONFIG.HEIGHT,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: GAME_CONFIG.GRAVITY },
      debug: false,
    },
  },
  scene: [
    BootScene,
    TitleScene,
    SettingsScene,
    RankingScene,
    ControlsScene,
    CharacterSelectScene,
    GameScene,
    ConvoyScene,
    HudScene,
    VictoryScene,
  ],
};

pwaInstallManager.init();
const supabaseRankingProvider = createSupabaseLeaderboardProviderFromEnv(
  import.meta.env
);
if (supabaseRankingProvider) {
  rankingManager.setRemoteProvider(supabaseRankingProvider);
}
soundManager.bindAutoUnlock();
const game = new Phaser.Game(config);
touchControls.mount(game);
registerServiceWorker();

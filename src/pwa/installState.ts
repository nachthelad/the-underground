export type PwaInstallStatus =
  | 'installed'
  | 'prompt-ready'
  | 'ios-safari'
  | 'ios-other'
  | 'android-manual'
  | 'desktop-manual';

export type ManualInstallPlatform = Exclude<
  PwaInstallStatus,
  'installed' | 'prompt-ready'
>;

export interface InstallPlatformEnv {
  readonly userAgent: string;
  readonly maxTouchPoints: number;
}

export interface InstallStatusInput extends InstallPlatformEnv {
  readonly isStandalone: boolean;
  readonly installedEventFired: boolean;
  readonly hasDeferredPrompt: boolean;
}

export interface InstallGuideContent {
  readonly title: string;
  readonly warning: string | null;
  readonly steps: readonly [string, string, string];
  readonly dismissLabel: string;
}

export function shouldAutoPromptInstall(status: PwaInstallStatus): boolean {
  return status === 'ios-safari' || status === 'ios-other';
}

export function detectInstallPlatform(
  env: InstallPlatformEnv
): ManualInstallPlatform {
  const ua = env.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && env.maxTouchPoints > 1);

  if (isIosDevice) {
    const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
    return isOtherIosBrowser ? 'ios-other' : 'ios-safari';
  }

  if (/Android/i.test(ua)) {
    return 'android-manual';
  }

  return 'desktop-manual';
}

export function computeInstallStatus(
  input: InstallStatusInput
): PwaInstallStatus {
  if (input.isStandalone || input.installedEventFired) {
    return 'installed';
  }
  if (input.hasDeferredPrompt) {
    return 'prompt-ready';
  }
  return detectInstallPlatform({
    userAgent: input.userAgent,
    maxTouchPoints: input.maxTouchPoints,
  });
}

export function getInstallGuide(status: PwaInstallStatus): InstallGuideContent {
  switch (status) {
    case 'ios-safari':
      return {
        title: 'INSTALA LA APP EN IPHONE',
        warning: 'SIN INSTALARLA, IPHONE NO PERMITE PANTALLA COMPLETA',
        steps: [
          '1. TOCA COMPARTIR EN SAFARI (ABAJO)',
          '2. TOCA AGREGAR A PANTALLA DE INICIO',
          '3. ABRI THE UNDERGROUND EN FULLSCREEN',
        ],
        dismissLabel: 'SEGUIR SIN FULLSCREEN',
      };
    case 'ios-other':
      return {
        title: 'ABRIR EN SAFARI (IPHONE)',
        warning: 'SIN INSTALARLA, IPHONE NO PERMITE PANTALLA COMPLETA',
        steps: [
          '1. ABRI ESTE LINK EN SAFARI',
          '2. TOCA COMPARTIR -> AGREGAR A INICIO',
          '3. ABRILA DESDE INICIO EN FULLSCREEN',
        ],
        dismissLabel: 'SEGUIR SIN FULLSCREEN',
      };
    case 'android-manual':
      return {
        title: 'INSTALAR EN ANDROID',
        warning: null,
        steps: [
          '1. ABRI EL MENU DEL NAVEGADOR',
          '2. TOCA INSTALAR APLICACION',
          '3. JUGA OFFLINE EN PANTALLA FULL',
        ],
        dismissLabel: 'ENTENDIDO',
      };
    case 'installed':
      return {
        title: 'APP YA INSTALADA',
        warning: null,
        steps: [
          '1. YA ESTAS JUGANDO LA PWA',
          '2. FUNCIONA 100% OFFLINE',
          '3. SE ACTUALIZA AUTOMATICAMENTE',
        ],
        dismissLabel: 'ENTENDIDO',
      };
    case 'prompt-ready':
    case 'desktop-manual':
    default:
      return {
        title: 'INSTALAR APP (PWA)',
        warning: null,
        steps: [
          '1. TOCA EL ICONO INSTALAR ARRIBA',
          '2. O MENU -> INSTALAR APLICACION',
          '3. JUGA OFFLINE COMO APP NATIVA',
        ],
        dismissLabel: 'ENTENDIDO',
      };
  }
}

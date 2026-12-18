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
  readonly steps: readonly [string, string, string];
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
        title: 'INSTALAR EN IPHONE / IPAD',
        steps: [
          '1. TOCA COMPARTIR EN SAFARI',
          '2. TOCA AGREGAR A INICIO',
          '3. ABRI THE UNDERGROUND COMO APP',
        ],
      };
    case 'ios-other':
      return {
        title: 'ABRIR EN SAFARI (IOS)',
        steps: [
          '1. ABRI ESTA PAGINA EN SAFARI',
          '2. TOCA EL BOTON COMPARTIR',
          '3. ELEGIR AGREGAR A INICIO',
        ],
      };
    case 'android-manual':
      return {
        title: 'INSTALAR EN ANDROID',
        steps: [
          '1. ABRI EL MENU DEL NAVEGADOR',
          '2. TOCA INSTALAR APLICACION',
          '3. JUGA OFFLINE EN PANTALLA FULL',
        ],
      };
    case 'installed':
      return {
        title: 'APP YA INSTALADA',
        steps: [
          '1. YA ESTAS JUGANDO LA PWA',
          '2. FUNCIONA 100% OFFLINE',
          '3. SE ACTUALIZA AUTOMATICAMENTE',
        ],
      };
    case 'prompt-ready':
    case 'desktop-manual':
    default:
      return {
        title: 'INSTALAR APP (PWA)',
        steps: [
          '1. TOCA EL ICONO INSTALAR ARRIBA',
          '2. O MENU -> INSTALAR APLICACION',
          '3. JUGA OFFLINE COMO APP NATIVA',
        ],
      };
  }
}

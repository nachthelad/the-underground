export type ControlSchemeId = 'button-tap' | 'gestures' | 'classic';

export interface ControlSchemeFlags {
  readonly jumpButton: boolean;
  readonly fireButton: boolean;
  readonly rightZoneFire: boolean;
  readonly swipeJump: boolean;
}

export interface ControlSchemeDefinition {
  readonly id: ControlSchemeId;
  readonly label: string;
  readonly hint: string;
  readonly flags: ControlSchemeFlags;
}

export const CONTROL_SCHEME_IDS: readonly ControlSchemeId[] = [
  'button-tap',
  'gestures',
  'classic',
];

export const DEFAULT_CONTROL_SCHEME: ControlSchemeId = 'button-tap';

export const CONTROL_SCHEMES: Readonly<
  Record<ControlSchemeId, ControlSchemeDefinition>
> = {
  'button-tap': {
    id: 'button-tap',
    label: 'BOTON + TOQUE',
    hint: 'BOTON SALTAR + TOCAR DERECHA DISPARA',
    flags: {
      jumpButton: true,
      fireButton: false,
      rightZoneFire: true,
      swipeJump: false,
    },
  },
  gestures: {
    id: 'gestures',
    label: 'GESTOS',
    hint: 'TOCAR DISPARA + DESLIZAR ARRIBA SALTA',
    flags: {
      jumpButton: false,
      fireButton: false,
      rightZoneFire: true,
      swipeJump: true,
    },
  },
  classic: {
    id: 'classic',
    label: 'CLASICO',
    hint: 'BOTONES GRANDES SALTAR Y DISPARAR',
    flags: {
      jumpButton: true,
      fireButton: true,
      rightZoneFire: false,
      swipeJump: false,
    },
  },
};

export function isControlSchemeId(value: unknown): value is ControlSchemeId {
  return (
    value === 'button-tap' || value === 'gestures' || value === 'classic'
  );
}

export function normalizeControlSchemeId(value: unknown): ControlSchemeId {
  return isControlSchemeId(value) ? value : DEFAULT_CONTROL_SCHEME;
}

export function getControlSchemeConfig(
  id: ControlSchemeId
): ControlSchemeDefinition {
  return CONTROL_SCHEMES[id];
}

export function getNextControlSchemeId(
  current: ControlSchemeId
): ControlSchemeId {
  const index = CONTROL_SCHEME_IDS.indexOf(current);
  const nextIndex = index === -1 ? 0 : (index + 1) % CONTROL_SCHEME_IDS.length;
  return CONTROL_SCHEME_IDS[nextIndex];
}

import type { Lang } from '../game/i18n.ts';

interface PhotoBarProps {
  visible: boolean;
  lang: Lang;
  photoPaused: boolean;
  onTogglePause: () => void;
  onToggleCleanHud: () => void;
  onResetCam: () => void;
  onExit: () => void;
}

export function PhotoBar({
  visible,
  lang,
  photoPaused,
  onTogglePause,
  onToggleCleanHud,
  onResetCam,
  onExit,
}: PhotoBarProps) {
  if (!visible) return null;
  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);

  return (
    <div id="photoBar">
      <button
        type="button"
        id="btnPhotoPause"
        className={photoPaused ? 'paused' : 'live'}
        onClick={(e) => {
          onTogglePause();
          e.currentTarget.blur();
        }}
      >
        {photoPaused ? t('▶ Reanudar (Espacio)', '▶ Resume (Space)') : t('⏸ Pausar (Espacio)', '⏸ Pause (Space)')}
      </button>
      <button
        type="button"
        className="sec"
        onClick={(e) => {
          onToggleCleanHud();
          e.currentTarget.blur();
        }}
      >
        {t('👁️ Sin barra (V)', '👁️ Hide HUD (V)')}
      </button>
      <button
        type="button"
        className="sec"
        onClick={(e) => {
          onResetCam();
          e.currentTarget.blur();
        }}
      >
        {t('↺ Centrar', '↺ Reset Cam')}
      </button>
      <span className="pb-hint">
        {t(
          'WASD mover · E/Q altura · Ratón girar · Rueda zoom · Shift rápido',
          'WASD move · E/Q height · Mouse look · Wheel zoom · Shift fast'
        )}
      </span>
      <button
        type="button"
        className="exit"
        onClick={(e) => {
          onExit();
          e.currentTarget.blur();
        }}
      >
        {t('✕ Salir (P)', '✕ Exit (P)')}
      </button>
    </div>
  );
}

import { useRef, useState } from 'react';
import type { Lang } from '../game/i18n.ts';

interface MapPanelProps {
  visible: boolean;
  lang: Lang;
  mapRouteStateText: string;
  radioOrderTarget: string;
  onCommandDestination: (raw: string) => boolean;
  onCancelRoute: () => void;
  onClose: () => void;
}

export function MapPanel({
  visible,
  lang,
  mapRouteStateText,
  radioOrderTarget,
  onCommandDestination,
  onCancelRoute,
  onClose,
}: MapPanelProps) {
  const [coordInput, setCoordInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  if (!visible) return null;

  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);

  const submitInput = () => {
    if (onCommandDestination(coordInput)) {
      inputRef.current?.blur();
    }
  };

  const quickButtons = en
    ? ([
        { cmd: 'North Bridge', label: 'N-Bridge' },
        { cmd: 'Center Bridge', label: 'C-Bridge' },
        { cmd: 'South Bridge', label: 'S-Bridge' },
        { cmd: 'Base', label: 'Base' },
      ] as const)
    : ([
        { cmd: 'Puente Norte', label: 'P-Norte' },
        { cmd: 'Puente Central', label: 'P-Central' },
        { cmd: 'Puente Sur', label: 'P-Sur' },
        { cmd: 'Base', label: 'Base' },
      ] as const);

  return (
    <div id="mapPanel" className="front-dock">
      <div className="mp-row">
        <span className="mp-route">{mapRouteStateText}</span>
        <input
          ref={inputRef}
          id="mapCoordInput"
          type="text"
          value={coordInput}
          placeholder={t(`Destino (ej: ${radioOrderTarget}, A,4, Base)`, `Target (e.g. ${radioOrderTarget}, A,4, Base)`)}
          aria-label={t('Coordenada, puente o base de destino', 'Grid square, bridge or base destination')}
          onChange={(e) => setCoordInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              submitInput();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              e.currentTarget.blur();
            }
          }}
        />
        <button
          type="button"
          onClick={(e) => {
            submitInput();
            e.currentTarget.blur();
          }}
        >
          {t('Ir', 'Go')}
        </button>
        {quickButtons.map((pt) => (
          <button
            key={pt.cmd}
            type="button"
            className="sec"
            onClick={(e) => {
              onCommandDestination(pt.cmd);
              e.currentTarget.blur();
            }}
          >
            {pt.label}
          </button>
        ))}
        <button
          type="button"
          className="warn"
          onClick={(e) => {
            onCancelRoute();
            e.currentTarget.blur();
          }}
        >
          {t('Alto', 'Halt')}
        </button>
        <button
          type="button"
          onClick={(e) => {
            onClose();
            e.currentTarget.blur();
          }}
        >
          {t('Cerrar (M)', 'Close (M)')}
        </button>
      </div>
    </div>
  );
}

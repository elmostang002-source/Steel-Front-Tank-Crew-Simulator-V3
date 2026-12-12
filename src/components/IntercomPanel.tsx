import { useState } from 'react';
import type { Lang } from '../game/i18n.ts';
import type { IntercomAlert } from '../game/types.ts';

interface IntercomPanelProps {
  visible: boolean;
  lang: Lang;
  alerts: IntercomAlert[];
}

export function IntercomPanel({ visible, lang, alerts }: IntercomPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (!visible) return null;
  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);

  return (
    <aside className={`intercom-panel ${collapsed ? 'collapsed' : ''}`} aria-label={t('Intercomunicador táctico', 'Tactical intercom')}>
      <div className="intercom-head">
        <span>📻 INTERCOM</span>
        <button
          type="button"
          className="intercom-toggle"
          onClick={(e) => {
            setCollapsed((v) => !v);
            e.currentTarget.blur();
          }}
        >
          {collapsed ? `${t('Abrir', 'Open')} (${alerts.length})` : t('Ocultar', 'Hide')}
        </button>
      </div>
      {!collapsed && (
        <div className="intercom-body">
          {alerts.length === 0 ? (
            <div className="intercom-empty">{t('Canal despejado · Sin bajas ni avisos', 'Channel clear · No losses or alerts')}</div>
          ) : (
            alerts.map((alert) => (
              <div key={alert.id} className={`intercom-item ${alert.kind} ${alert.severity}`}>
                <div className="intercom-title">
                  <span className="intercom-icon">{alert.kind === 'loss' ? '✕' : '▲'}</span>
                  <span>{alert.title}</span>
                  {alert.sector && <span className="intercom-sector">{alert.sector}</span>}
                </div>
                <div className="intercom-detail">{alert.detail}</div>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}

import type { Lang } from '../game/i18n.ts';
import type { PostBattleSummary, TheaterId } from '../game/types.ts';

interface PostBattleOverlayProps {
  visible: boolean;
  lang: Lang;
  theater: TheaterId;
  summary: PostBattleSummary | null;
  onContinueNextMap: () => void;
  onOpenMenu: () => void;
}

export function PostBattleOverlay({
  visible,
  lang,
  theater,
  summary,
  onContinueNextMap,
  onOpenMenu,
}: PostBattleOverlayProps) {
  if (!visible || !summary) return null;

  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);
  const alliedLabel = theater === 'east' ? t('URSS', 'USSR') : t('ALI', 'ALL');
  const axisLabel = t('EJE', 'AXIS');
  const hasFallen = summary.fallenThisBattle.length > 0 || summary.totalFallen.length > 0;

  return (
    <aside
      className={`post-battle-panel outcome-${summary.outcome}`}
      role="dialog"
      aria-label={t('Resumen posterior a la batalla', 'Post-battle summary')}
    >
      <div className="pb-header">
        <span className="pb-map-tag">{summary.mapName}</span>
        <h2 className="pb-headline">{summary.headline}</h2>
        <p className="pb-narrative">{summary.narrative}</p>
      </div>

      <div className="pb-metrics">
        <div className="pb-metric">
          <span className="pb-mlabel">{t('SECTORES', 'SECTORS')}</span>
          <span className="pb-mval">{`${alliedLabel} ${summary.alliedSectors} – ${summary.axisSectors} ${axisLabel}`}</span>
        </div>
        <div className="pb-metric">
          <span className="pb-mlabel">{t('TUS BAJAS', 'YOUR KILLS')}</span>
          <span className="pb-mval">{summary.playerKills}</span>
        </div>
        <div className="pb-metric">
          <span className="pb-mlabel">{t('PELOTÓN', 'PLATOON')}</span>
          <span className="pb-mval">{summary.platoonKills}</span>
        </div>
      </div>

      <div className="pb-section">
        <div className="pb-section-title">
          {`${t('TRIPULACIÓN Y PELOTÓN EN PIE', 'CREW & PLATOON STANDING')} (${summary.survivedMembers.length}/5)`}
        </div>
        <div className="pb-roster">
          {summary.survivedMembers.map((m) => (
            <div key={m.id} className="pb-member alive">
              <div className="pb-member-main">
                <span className="pb-callsign">{m.callsign}</span>
                <span className="pb-name">{m.commanderName}</span>
              </div>
              <div className="pb-member-stats">
                <span>{`${m.kills} ${t('bajas', 'kills')}`}</span>
                <span>{`${t('Vínculo', 'Bond')} ${Math.round(m.bond)}%`}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {hasFallen && (
        <div className="pb-section pb-memorial">
          <div className="pb-section-title">
            {summary.fallenThisBattle.length > 0
              ? `${t('EN MEMORIA · CAÍDOS EN ESTA BATALLA', 'IN MEMORY · FALLEN IN THIS BATTLE')} (${summary.fallenThisBattle.length})`
              : `${t('EN MEMORIA DE LA OPERACIÓN', 'IN MEMORY · OPERATION MEMORIAL')} (${summary.totalFallen.length})`}
          </div>
          <div className="pb-roster">
            {(summary.fallenThisBattle.length > 0 ? summary.fallenThisBattle : summary.totalFallen).map((m) => (
              <div key={m.id} className="pb-member fallen">
                <div className="pb-member-main">
                  <span className="pb-callsign">{`✝ ${m.callsign}`}</span>
                  <span className="pb-name">{m.commanderName}</span>
                </div>
                <div className="pb-member-bio">{m.bio}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pb-actions">
        <button
          type="button"
          className="ctrl-btn pb-next-btn"
          onClick={onContinueNextMap}
        >
          {`${t('Siguiente mapa', 'Next map')}: ${summary.nextMapName} ▶`}
        </button>
        <button type="button" className="ctrl-btn" onClick={onOpenMenu}>
          {t('Menú principal', 'Main Menu')}
        </button>
      </div>
    </aside>
  );
}

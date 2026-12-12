import type { Lang } from '../game/i18n.ts';
import type { CampJobUi, JobKey, PlatoonMember, TankDeco } from '../game/types.ts';

interface CampOverlayProps {
  visible: boolean;
  lang: Lang;
  mapName: string;
  missionText: string;
  jobs: CampJobUi[];
  deco: TankDeco;
  platoonRoster: PlatoonMember[];
  onStartJob: (key: JobKey) => void;
  onChangeDeco: (patch: Partial<TankDeco>) => void;
  onLeaveCamp: () => void;
}

export function CampOverlay({
  visible,
  lang,
  mapName,
  missionText,
  jobs,
  deco,
  platoonRoster,
  onStartJob,
  onChangeDeco,
  onLeaveCamp,
}: CampOverlayProps) {
  if (!visible) return null;
  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);

  return (
    <div id="camp">
      <b>{`${t('Campamento', 'Base Camp')} · ${mapName}`}</b>
      <div id="mission" className="camp-mission">
        {missionText}
      </div>
      {platoonRoster.length > 0 && (
        <div className="camp-platoon-row" aria-label={t('Tu sección de 5 tanques', 'Your 5-tank section')}>
          {platoonRoster.map((m) => (
            <div key={m.id} className={`camp-mate ${m.alive ? 'alive' : 'fallen'}`}>
              <span className="cm-call">{m.alive ? m.callsign : `✝ ${m.callsign}`}</span>
              <span className="cm-name">{m.commanderName}</span>
              <span className="cm-bond">
                {m.alive ? `${t('Vínculo', 'Bond')} ${Math.round(m.bond)}%` : t('Caído', 'KIA')}
              </span>
            </div>
          ))}
        </div>
      )}
      <div id="jobs">
        {jobs.map((job) => (
          <button
            key={job.key}
            type="button"
            className="ctrl-btn"
            disabled={job.disabled}
            onClick={() => onStartJob(job.key)}
          >
            {job.name}
            <br />
            <small>{job.progressLabel}</small>
          </button>
        ))}
      </div>
      <div className="camp-deco-row">
        <span>
          <b>{t('Editor:', 'Custom:')}</b>{' '}
          <input
            id="campName"
            type="text"
            maxLength={14}
            placeholder={t('Nombre en el cañón', 'Name on barrel')}
            value={deco.name}
            onChange={(e) => onChangeDeco({ name: e.target.value.toUpperCase() })}
          />
        </span>
        <label>
          <input
            type="checkbox"
            checked={deco.logs}
            onChange={(e) => onChangeDeco({ logs: e.target.checked })}
          />{' '}
          {t('Troncos', 'Logs')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={deco.tracks}
            onChange={(e) => onChangeDeco({ tracks: e.target.checked })}
          />{' '}
          {t('Eslabones', 'Spare tracks')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={deco.wheels}
            onChange={(e) => onChangeDeco({ wheels: e.target.checked })}
          />{' '}
          {t('Rueda', 'Spare wheel')}
        </label>
      </div>
      <button type="button" className="ctrl-btn go" data-start="true" onClick={onLeaveCamp}>
        {t('Salir al combate ▶', 'Deploy to battle ▶')}
      </button>
    </div>
  );
}

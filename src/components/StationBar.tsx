import { STATION_INFO, STATION_ORDER } from '../game/constants.ts';
import { STATION_INFO_EN, type Lang } from '../game/i18n.ts';
import type { CrewMate, CrewStation, PlatoonMember } from '../game/types.ts';

interface StationBarProps {
  visible: boolean;
  lang: Lang;
  activeStation: CrewStation;
  crewRoster: CrewMate[];
  platoonRoster: PlatoonMember[];
  onSelectStation: (station: CrewStation) => void;
}

export function StationBar({
  visible,
  lang,
  activeStation,
  crewRoster,
  platoonRoster,
  onSelectStation,
}: StationBarProps) {
  if (!visible) return null;

  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);
  const stationDict = en ? STATION_INFO_EN : STATION_INFO;
  const info = stationDict[activeStation];
  const activeMate = crewRoster.find((c) => c.role === activeStation);

  return (
    <div className="station-hud" aria-label={t('Puestos de tripulación y pelotón', 'Crew stations and platoon')}>
      {platoonRoster.length > 0 && (
        <div className="platoon-strip" aria-label={t('Pelotón de 5 tanques', '5-tank platoon')}>
          {platoonRoster.map((member) => (
            <div
              key={member.id}
              className={`platoon-unit ${member.alive ? 'alive' : 'fallen'} ${member.isPlayer ? 'leader' : ''}`}
              title={`${member.callsign} · ${member.commanderName} — ${member.bio} (${t('Vínculo', 'Bond')} ${Math.round(member.bond)}%)`}
            >
              <span className="pu-mark">{member.alive ? (member.isPlayer ? '★' : '■') : '✝'}</span>
              <span className="pu-callsign">{member.callsign}</span>
              {member.alive ? (
                <span className="pu-kills">{member.kills > 0 ? `${member.kills}K` : `${Math.round(member.bond)}%`}</span>
              ) : (
                <span className="pu-kia">{t('CAÍDO', 'KIA')}</span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="station-bar">
        <span className="st-key" title={t('Pulsa Z para rotar de puesto', 'Press Z to cycle crew stations')}>
          Z
        </span>
        <div className="st-buttons" role="tablist" aria-label={t('Cambiar de tripulante', 'Switch crew station')}>
          {STATION_ORDER.map((st) => {
            const stInfo = stationDict[st];
            const mate = crewRoster.find((c) => c.role === st);
            const active = st === activeStation;
            return (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={active}
                className={`st-btn ${active ? 'active' : ''}`}
                title={`${stInfo.label}${mate ? ` · ${mate.name}` : ''} — ${stInfo.advantage}`}
                onClick={(e) => {
                  onSelectStation(st);
                  e.currentTarget.blur();
                }}
              >
                {stInfo.short}
              </button>
            );
          })}
        </div>
        <div className="st-detail">
          <span className="st-role">
            {info.label}
            {activeMate ? ` · ${activeMate.name}` : ''}
          </span>
          <span className="st-bonus">{info.advantage}</span>
        </div>
      </div>
    </div>
  );
}

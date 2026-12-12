import { useEffect, useRef, useState } from 'react';
import { CampOverlay } from './components/CampOverlay.tsx';
import { IntercomPanel } from './components/IntercomPanel.tsx';
import { MainMenu } from './components/MainMenu.tsx';
import { MapPanel } from './components/MapPanel.tsx';
import { OrdersPanel } from './components/OrdersPanel.tsx';
import { PhotoBar } from './components/PhotoBar.tsx';
import { PostBattleOverlay } from './components/PostBattleOverlay.tsx';
import { StationBar } from './components/StationBar.tsx';
import { H_CV, OPERATION_MAPS, W_CV, getFaction } from './game/constants.ts';
import { createGameEngine } from './game/engine.ts';
import { MAP_TEXT_EN, getLang, syncDocumentMeta } from './game/i18n.ts';
import type { GameController, GameSnapshot } from './game/types.ts';

const initLang = getLang();

const INITIAL_SNAPSHOT: GameSnapshot = {
  lang: initLang,
  phase: 'title',
  menuHidden: false,
  side: null,
  theater: 'east',
  mapId: 'kursk_steppe',
  mapName: initLang === 'en' ? MAP_TEXT_EN.kursk_steppe.name : OPERATION_MAPS.kursk_steppe.name,
  activeStation: 'commander',
  level: 1,
  mode: 'attack',
  infoText:
    initLang === 'en'
      ? 'Steel Front · Select front, map and tank in the menu'
      : 'Steel Front · Selecciona frente, mapa y carro en el menú',
  inCamp: false,
  campMissionText: '',
  campJobs: [],
  deco: { name: '', logs: true, tracks: true, wheels: true },
  ordersVisible: false,
  orderStateText: 'ALTO',
  hatchOpen: false,
  zoomView: false,
  binocularView: false,
  ammoType: 'AP',
  rangeSet: 0,
  freeCam: false,
  turretStabilized: true,
  battleMapVisible: false,
  groupUi: [],
  hqStatus: 'Manual',
  mapRouteStateText: 'PILOTO: MANUAL',
  radioOrderText: 'Escucha al radio operador HQ.',
  radioOrderTarget: 'Puente Central',
  timerText: '45:00',
  timeOfDay: 10.5,
  timeOfDayText: '10:30',
  nightFactor: 0,
  engineOff: false,
  bivouacActive: false,
  bivouacHint: '',
  alliedSectors: 15,
  axisSectors: 15,
  fuelPct: 100,
  opticsPct: 100,
  tracksPct: 100,
  damageCategory: 'none',
  damageNote: '',
  fieldRepairing: false,
  atBaseResupply: false,
  baseRepairPhase: 'none',
  respawnCountdownSec: 0,
  canBailOut: false,
  photoMode: false,
  photoPaused: true,
  photoCleanHud: false,
  photoBarVisible: false,
  intercomAlerts: [],
  intercomVisible: false,
  platoonRoster: [],
  crewRoster: [],
  postBattleSummary: null,
  meDead: false,
  over: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<GameController | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    syncDocumentMeta();
    const cv = canvasRef.current;
    if (!cv) return;
    const ctrl = createGameEngine(cv, setSnap);
    controllerRef.current = ctrl;
    return () => {
      controllerRef.current = null;
      ctrl.dispose();
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('photo-mode', snap.photoMode);
    if (!snap.menuHidden || snap.inCamp || snap.photoMode || snap.over) {
      setControlsOpen(false);
    }
  }, [snap.photoMode, snap.menuHidden, snap.inCamp, snap.over]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const ctrl = controllerRef.current;
  const en = snap.lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);
  const inBattleHud = snap.menuHidden && !snap.inCamp && !snap.photoMode && !snap.over;
  const alliedShort = snap.theater === 'east' ? (en ? 'USSR' : 'URSS') : en ? 'ALL' : 'ALI';
  const axisShort = en ? 'AXIS' : 'EJE';
  const repairLabel = snap.fieldRepairing
    ? t('🔧 Reparando...', '🔧 Repairing...')
    : snap.atBaseResupply
      ? t('🏠 En Base', '🏠 At Base')
      : snap.damageCategory === 'field'
        ? t('🔧 Reparar (U)', '🔧 Repair (U)')
        : snap.damageCategory === 'base'
          ? t('⚠ Ir a Base', '⚠ RTB Repair')
          : t('🔧 Reparar (U)', '🔧 Repair (U)');

  const todIcon = snap.nightFactor >= 0.65 ? '🌙' : snap.nightFactor > 0.12 ? '🌇' : '☀';

  return (
    <div className={`viewport-stage ${isFullscreen ? 'fs-active' : ''}`}>
      {!snap.photoMode && (
        <header className="top-hud">
          <span id="info">{snap.infoText}</span>
          {inBattleHud && (
            <div className="top-hud-battle-metrics" aria-label={t('Tiempo de batalla, hora del día y sectores', 'Battle timer, time of day and sectors')}>
              <span className="hud-clock">{`⏱ ${snap.timerText}`}</span>
              <span className="hud-clock" title={t('Ciclo día y noche', 'Day & night cycle')}>{`${todIcon} ${snap.timeOfDayText}`}</span>
              <span className="hud-sectors">{`${alliedShort} ${snap.alliedSectors} – ${snap.axisSectors} ${axisShort}`}</span>
            </div>
          )}
          <div className="top-hud-actions">
            {inBattleHud && (
              <>
                <button
                  type="button"
                  className="btn-hud"
                  title={t('Cambiar de puesto de tripulación (Z)', 'Switch crew station (Z)')}
                  onClick={(e) => {
                    ctrl?.cycleStation();
                    e.currentTarget.blur();
                  }}
                >
                  {t('👥 Puesto (Z)', '👥 Station (Z)')}
                </button>
                <button
                  type="button"
                  className={`btn-hud ${snap.engineOff ? 'active' : ''}`}
                  title={t('Apagar o encender el motor (O)', 'Start or stop engine (O)')}
                  onClick={(e) => {
                    ctrl?.toggleEngine();
                    e.currentTarget.blur();
                  }}
                >
                  {snap.engineOff ? t('🔇 Motor OFF (O)', '🔇 Engine OFF (O)') : t('⚙ Motor (O)', '⚙ Engine (O)')}
                </button>
                <button
                  type="button"
                  className={`btn-hud ${snap.bivouacActive ? 'active' : ''}`}
                  title={t('Acampar con aliados para recuperar combustible, munición y tripulación (V)', 'Camp with allies to restore fuel, ammo & crew (V)')}
                  onClick={(e) => {
                    ctrl?.toggleBivouac();
                    e.currentTarget.blur();
                  }}
                >
                  {snap.bivouacActive ? t('⛺ En Vivac (V)', '⛺ Bivouac ON (V)') : t('⛺ Vivac (V)', '⛺ Bivouac (V)')}
                </button>
                <button
                  type="button"
                  className={`btn-hud ${snap.fieldRepairing || snap.damageCategory !== 'none' ? 'active' : ''}`}
                  title={snap.damageNote || t('Reparación rápida en campaña (U)', 'Quick field repair (U)')}
                  onClick={(e) => {
                    ctrl?.triggerFieldRepair();
                    e.currentTarget.blur();
                  }}
                >
                  {repairLabel}
                </button>
                <button
                  type="button"
                  className={`btn-hud ${snap.battleMapVisible ? 'active' : ''}`}
                  onClick={(e) => {
                    ctrl?.toggleBattleMap();
                    e.currentTarget.blur();
                  }}
                >
                  {t('🗺️ Frente (M)', '🗺️ Front (M)')}
                </button>
                <button
                  type="button"
                  className={`btn-hud ${controlsOpen ? 'active' : ''}`}
                  onClick={(e) => {
                    setControlsOpen((v) => !v);
                    e.currentTarget.blur();
                  }}
                >
                  {t('⌨ Controles', '⌨ Controls')}
                </button>
                <button
                  type="button"
                  className="btn-hud"
                  onClick={(e) => {
                    ctrl?.togglePhotoMode();
                    e.currentTarget.blur();
                  }}
                >
                  {t('📷 Foto (P)', '📷 Photo (P)')}
                </button>
              </>
            )}
            <button
              type="button"
              className="btn-hud"
              title={t('Switch to English', 'Cambiar a Español')}
              onClick={(e) => {
                ctrl?.setLang(en ? 'es' : 'en');
                e.currentTarget.blur();
              }}
            >
              {en ? '🌐 EN' : '🌐 ES'}
            </button>
            <button
              type="button"
              className="btn-hud"
              onClick={(e) => {
                void toggleFullscreen();
                e.currentTarget.blur();
              }}
            >
              {isFullscreen ? t('🗗 Salir FS', '🗗 Exit FS') : t('⛶ Pantalla', '⛶ Fullscreen')}
            </button>
            <button
              type="button"
              className="btn-hud"
              onClick={(e) => {
                ctrl?.openMenu();
                e.currentTarget.blur();
              }}
            >
              {t('☰ Menú', '☰ Menu')}
            </button>
          </div>
        </header>
      )}

      <div className="game-wrapper">
        <MainMenu
          visible={!snap.menuHidden}
          lang={snap.lang}
          selectedMapId={snap.mapId}
          onSelectMap={(mapId) => ctrl?.selectMap(mapId)}
          onPickSide={(sideIdx, mapId) => ctrl?.pick(sideIdx, mapId)}
        />

        <CampOverlay
          visible={snap.menuHidden && snap.inCamp}
          lang={snap.lang}
          mapName={snap.mapName}
          missionText={snap.campMissionText}
          jobs={snap.campJobs}
          deco={snap.deco}
          platoonRoster={snap.platoonRoster}
          onStartJob={(key) => ctrl?.startJob(key)}
          onChangeDeco={(patch) => ctrl?.setDeco(patch)}
          onLeaveCamp={() => ctrl?.leaveCamp()}
        />

        {inBattleHud && !snap.battleMapVisible && !snap.meDead && (
          <div className="radio-order-bar" role="status">
            <span className="ro-tag">{`📻 RADIO HQ · ${snap.radioOrderTarget}`}</span>
            <span className="ro-text">{snap.radioOrderText}</span>
            {snap.baseRepairPhase === 'need_stop' && (
              <span className="ro-warn">
                {t('🛑 Frena por completo (6) para que salga la tripulación a reparar', '🛑 Full stop (6) so crew can dismount and repair')}
              </span>
            )}
            {(snap.baseRepairPhase === 'exiting' || snap.baseRepairPhase === 'repairing') && (
              <>
                <span className="ro-base">{t('🔧 Tripulación fuera reparando el tanque', '🔧 Crew outside repairing the tank')}</span>
                <button
                  type="button"
                  className="btn-hud active"
                  onClick={(e) => {
                    ctrl?.finishBaseRepair();
                    e.currentTarget.blur();
                  }}
                >
                  {t('Subir al carro (W)', 'Board tank (W)')}
                </button>
              </>
            )}
            {snap.baseRepairPhase === 'reboarding' && (
              <span className="ro-base">{t('⚙ Tripulación embarcando…', '⚙ Crew boarding…')}</span>
            )}
            {snap.baseRepairPhase === 'none' && snap.bivouacActive && (
              <>
                <span className="ro-base">
                  {t('⛺ VIVAC CON ALIADOS · Recuperando combustible, munición y fuerzas', '⛺ BIVOUAC WITH ALLIES · Restoring fuel, ammo & crew')}
                </span>
                <button
                  type="button"
                  className="btn-hud active"
                  onClick={(e) => {
                    ctrl?.toggleBivouac();
                    e.currentTarget.blur();
                  }}
                >
                  {t('Levantar vivac (V)', 'Pack camp (V)')}
                </button>
              </>
            )}
            {snap.baseRepairPhase === 'none' && !snap.bivouacActive && snap.engineOff && (
              <span className="ro-warn">
                {t('🔇 Motor apagado (O para encender · V para acampar)', '🔇 Engine off (O to start · V to bivouac)')}
              </span>
            )}
            {snap.baseRepairPhase === 'none' && !snap.bivouacActive && snap.damageCategory === 'base' && !snap.atBaseResupply && (
              <span className="ro-warn">{`⚠ ${snap.damageNote || t('Vuelve a Base', 'Return to Base')}`}</span>
            )}
            {snap.baseRepairPhase === 'none' && !snap.bivouacActive && snap.atBaseResupply && (
              <span className="ro-base">{t('⚙ En Base: sistemas listos', '⚙ At Base: systems ready')}</span>
            )}
          </div>
        )}

        <OrdersPanel
          visible={snap.ordersVisible && !snap.battleMapVisible && !snap.over}
          lang={snap.lang}
          side={snap.side}
          orderStateText={snap.orderStateText}
          canBailOut={snap.canBailOut}
          onOrder={(i) => ctrl?.order(i)}
          onBailOut={() => ctrl?.bailOut()}
        />

        <StationBar
          visible={inBattleHud && !snap.battleMapVisible && !snap.meDead}
          lang={snap.lang}
          activeStation={snap.activeStation}
          crewRoster={snap.crewRoster}
          platoonRoster={snap.platoonRoster}
          onSelectStation={(st) => ctrl?.setStation(st)}
        />

        <IntercomPanel
          visible={snap.intercomVisible && !snap.battleMapVisible && !snap.photoMode && !snap.over}
          lang={snap.lang}
          alerts={snap.intercomAlerts}
        />

        <PostBattleOverlay
          visible={snap.menuHidden && snap.over && !snap.photoMode}
          lang={snap.lang}
          theater={snap.theater}
          summary={snap.postBattleSummary}
          onContinueNextMap={() => ctrl?.continueNextMap()}
          onOpenMenu={() => ctrl?.openMenu()}
        />

        {inBattleHud && controlsOpen && (
          <div className="controls-drawer" role="dialog" aria-label={t('Controles y acciones rápidas', 'Controls and quick actions')}>
            <div className="cd-head">
              <span>{t('CONTROLES Y ACCIONES RÁPIDAS', 'CONTROLS & QUICK ACTIONS')}</span>
              <button
                type="button"
                className="intercom-toggle"
                onClick={() => setControlsOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="cd-actions">
              <button type="button" className="btn-hud" onClick={() => ctrl?.cycleStation()}>
                {t('Cambiar puesto (Z)', 'Switch station (Z)')}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.toggleCam()}>
                {snap.freeCam ? t('Cámara: Libre (J)', 'Camera: Free (J)') : t('Cámara: Torreta (J)', 'Camera: Turret (J)')}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.switchAmmo()}>
                {`${t('Munición', 'Ammo')}: ${snap.ammoType} (R)`}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.toggleHatch()}>
                {snap.hatchOpen ? t('Escotilla: Abierta (H)', 'Hatch: Open (H)') : t('Escotilla: Cerrada (H)', 'Hatch: Closed (H)')}
              </button>
              <button
                type="button"
                className="btn-hud"
                disabled={!snap.hatchOpen && !snap.binocularView}
                title={snap.hatchOpen ? t('Alternar prismáticos (B)', 'Toggle binoculars (B)') : t('Abre primero la escotilla (H)', 'Open hatch first (H)')}
                onClick={() => ctrl?.toggleBinoculars()}
              >
                {snap.binocularView
                  ? t('Prismáticos: Activos (B)', 'Binoculars: Active (B)')
                  : snap.hatchOpen
                    ? t('Prismáticos (B)', 'Binoculars (B)')
                    : t('Prismáticos (Abre H)', 'Binoculars (Open H)')}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.toggleZoom()}>
                {snap.zoomView ? t('Óptica: Activa (E)', 'Gunsight: Active (E)') : t('Óptica (E)', 'Gunsight (E)')}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.toggleBattleMap()}>
                {snap.battleMapVisible ? t('Cerrar Frente (M)', 'Close Front (M)') : t('Mapa del Frente (M)', 'Front Map (M)')}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.triggerFieldRepair()}>
                {repairLabel}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.toggleEngine()}>
                {snap.engineOff ? t('Encender motor (O)', 'Start engine (O)') : t('Apagar motor (O)', 'Stop engine (O)')}
              </button>
              <button type="button" className="btn-hud" onClick={() => ctrl?.toggleBivouac()}>
                {snap.bivouacActive ? t('Levantar vivac (V)', 'Pack bivouac (V)') : t('Acampar con aliados (V)', 'Camp with allies (V)')}
              </button>
              {snap.canBailOut && (
                <button
                  type="button"
                  className="btn-hud"
                  onClick={() => {
                    ctrl?.bailOut();
                    setControlsOpen(false);
                  }}
                >
                  {t('🚪 Abandonar carro (K)', '🚪 Bail Out (K)')}
                </button>
              )}
              <button
                type="button"
                className="btn-hud"
                onMouseDown={() => ctrl?.setKeyHold('t', true)}
                onMouseUp={() => ctrl?.setKeyHold('t', false)}
                onMouseLeave={() => ctrl?.setKeyHold('t', false)}
              >
                {t('Avance rápido (T)', 'Fast forward (T)')}
              </button>
              {getFaction(snap.side) === 1 && (
                <div className="cd-range">
                  <button type="button" className="btn-hud" onClick={() => ctrl?.setRange(-2)}>
                    {t('Alcance -200m (C)', 'Range -200m (C)')}
                  </button>
                  <span>{`${snap.rangeSet * 100} m`}</span>
                  <button type="button" className="btn-hud" onClick={() => ctrl?.setRange(2)}>
                    {t('Alcance +200m (X)', 'Range +200m (X)')}
                  </button>
                </div>
              )}
            </div>
            <div className="cd-keys">
              <span><kbd>Z</kbd> {t('Rotar tripulante (CMD / ART / CRG / CND / RAD)', 'Cycle crew station (CMD / GUN / LDR / DRV / RAD)')}</span>
              <span>
                <kbd>WASD</kbd>{' '}
                {t('Conducir (con Y o en Conductor) / Torreta · ', 'Drive (with Y or in Driver) / Turret · ')}
                <kbd>{t('Clic Der.', 'Right Click')}</kbd> / <kbd>J</kbd> {t('Mirar', 'Look')}
              </span>
              <span>
                <kbd>F</kbd> {t('Cañón', 'Main Gun')} · <kbd>G</kbd> MG / M2 .50 · <kbd>O</kbd> {t('Motor', 'Engine')} · <kbd>V</kbd> {t('Acampar', 'Camp')} · <kbd>M</kbd> {t('Frente', 'Front')} · <kbd>U</kbd> {t('Reparar', 'Repair')} · <kbd>K</kbd> Bail out
              </span>
            </div>
          </div>
        )}

        <MapPanel
          visible={snap.battleMapVisible && !snap.inCamp && !snap.photoMode && !snap.meDead && !snap.over}
          lang={snap.lang}
          mapRouteStateText={snap.mapRouteStateText}
          radioOrderTarget={snap.radioOrderTarget}
          onCommandDestination={(raw) => ctrl?.commandMapDestination(raw) ?? false}
          onCancelRoute={() => ctrl?.cancelPlayerRoute()}
          onClose={() => ctrl?.toggleBattleMap()}
        />

        <PhotoBar
          visible={snap.photoBarVisible}
          lang={snap.lang}
          photoPaused={snap.photoPaused}
          onTogglePause={() => ctrl?.togglePhotoPause()}
          onToggleCleanHud={() => ctrl?.togglePhotoCleanHud()}
          onResetCam={() => ctrl?.resetPhotoCam()}
          onExit={() => ctrl?.togglePhotoMode()}
        />

        <canvas id="c" ref={canvasRef} width={W_CV} height={H_CV} />
      </div>
    </div>
  );
}

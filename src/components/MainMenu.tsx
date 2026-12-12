import { useState } from 'react';
import { OPERATION_MAPS } from '../game/constants.ts';
import { MAP_TEXT_EN, type Lang } from '../game/i18n.ts';
import type { OperationMapId, TheaterId } from '../game/types.ts';

interface MainMenuProps {
  visible: boolean;
  lang: Lang;
  selectedMapId: OperationMapId;
  onSelectMap: (mapId: OperationMapId) => void;
  onPickSide: (sideIndex: number, mapId: OperationMapId) => void;
}

const WEST_MAPS: readonly OperationMapId[] = ['normandy_vire', 'carentan_marshes'];
const EAST_MAPS: readonly OperationMapId[] = ['kursk_steppe', 'kharkov_winter'];

export function MainMenu({ visible, lang, selectedMapId, onSelectMap, onPickSide }: MainMenuProps) {
  const [patchOpen, setPatchOpen] = useState(false);

  if (!visible) return null;

  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);

  const activeMap = OPERATION_MAPS[selectedMapId] || OPERATION_MAPS.normandy_vire;
  const theater: TheaterId = activeMap.theater;
  const mapIds = theater === 'east' ? EAST_MAPS : WEST_MAPS;

  const switchTheater = (next: TheaterId) => {
    if (next === theater) return;
    onSelectMap(next === 'east' ? 'kursk_steppe' : 'normandy_vire');
  };

  return (
    <>
      <div id="menu">
        <h1 className="menu-title">Steel Front</h1>
        <p className="menu-subtitle">
          {t(
            'PELOTÓN DE 5 TANQUES · VÍNCULO DE TRIPULACIÓN · FRENTE OCCIDENTAL Y ORIENTAL',
            '5-TANK PLATOON · CREW CAMARADERIE · WESTERN & EASTERN FRONTS'
          )}
        </p>

        <div className="theater-tabs" role="tablist" aria-label={t('Elegir frente de guerra', 'Choose theater of war')}>
          <button
            type="button"
            role="tab"
            aria-selected={theater === 'east'}
            className={`theater-tab east ${theater === 'east' ? 'active' : ''}`}
            onClick={() => switchTheater('east')}
          >
            <span className="tt-kicker">{t('NUEVA HISTORIA · 1943', 'NEW CAMPAIGN · 1943')}</span>
            <span className="tt-title">{t('Frente Oriental · Tiger Ausf. H1 vs URSS', 'Eastern Front · Tiger Ausf. H1 vs USSR')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={theater === 'west'}
            className={`theater-tab west ${theater === 'west' ? 'active' : ''}`}
            onClick={() => switchTheater('west')}
          >
            <span className="tt-kicker">{t('CAMPAÑA · 1944', 'CAMPAIGN · 1944')}</span>
            <span className="tt-title">{t('Frente Occidental · Normandía', 'Western Front · Normandy')}</span>
          </button>
        </div>

        <div className="map-selector-row" aria-label={t('Elegir mapa de operación', 'Select operation map')}>
          {mapIds.map((id) => {
            const m = OPERATION_MAPS[id];
            const enM = MAP_TEXT_EN[id];
            const isSelected = id === selectedMapId;
            return (
              <button
                key={id}
                type="button"
                className={`map-card ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectMap(id)}
              >
                <div className="mc-head">
                  <span className="mc-name">{en ? enM.name : m.name}</span>
                  <span className="mc-date">{en ? enM.dateLabel : m.dateLabel}</span>
                </div>
                <div className="mc-sub">{en ? enM.subtitle : m.subtitle}</div>
                <p className="mc-story">{en ? enM.storyBrief : m.storyBrief}</p>
              </button>
            );
          })}
        </div>

        {theater === 'east' ? (
          <div className="faction-grid">
            <button
              type="button"
              className="faction-card featured"
              data-start="true"
              onClick={() => onPickSide(4, selectedMapId)}
            >
              <h3>{t('✚ Eje · Tiger Ausf. H1 (Historia Principal)', '✚ Axis · Tiger Ausf. H1 (Featured Story)')}</h3>
              <p>
                • <b>{t('Cañón 88mm KwK 36:', '88mm KwK 36 Gun:')}</b>{' '}
                {t('Penetración devastadora contra T-34 y KV-1', 'Devastating armor penetration against T-34 & KV-1')}
              </p>
              <p>
                • <b>{t('Blindaje pesado:', 'Heavy Armor:')}</b>{' '}
                {t('100mm frontal, 5 puntos de vida y cúpula tambor 360°', '100mm frontal hull, 5 HP & 360° drum cupola')}
              </p>
              <p>
                • <b>{t('Sección s.Pz.Abt. 503:', 's.Pz.Abt. 503 Section:')}</b>{' '}
                {t('Lidera tu pelotón de 5 tanques en el Frente Oriental', 'Lead your 5-tank platoon on the Eastern Front')}
              </p>
            </button>
            <button
              type="button"
              className="faction-card"
              onClick={() => onPickSide(5, selectedMapId)}
            >
              <h3>{t('★ URSS · T-34/76 Modelo 1943', '★ USSR · T-34/76 Model 1943')}</h3>
              <p>
                • <b>{t('Velocidad y ángulo:', 'Speed & Slope:')}</b>{' '}
                {t('Alta movilidad y blindaje frontal inclinado', 'High mobility and well-sloped frontal armor')}
              </p>
              <p>
                • <b>{t('Cañón 76.2mm F-34:', '76.2mm F-34 Gun:')}</b>{' '}
                {t('Recarga ágil para flanquear carros pesados del Eje', 'Brisk reload to flank heavy Axis armor')}
              </p>
              <p>
                • <b>{t('Pelotón de la Guardia:', 'Guards Platoon:')}</b>{' '}
                {t('5 tanques soviéticos unidos en la estepa', '5 Soviet tanks united across the steppe')}
              </p>
            </button>
            <button
              type="button"
              className="faction-card"
              onClick={() => onPickSide(6, selectedMapId)}
            >
              <h3>{t('★ URSS · KV-1 Blindado Pesado', '★ USSR · KV-1 Heavy Tank')}</h3>
              <p>
                • <b>{t('Fortaleza rodante:', 'Rolling Fortress:')}</b>{' '}
                {t('5 puntos de vida y blindaje envolvente grueso', '5 HP and thick all-around heavy steel')}
              </p>
              <p>
                • <b>{t('Cañón 76.2mm ZiS-5:', '76.2mm ZiS-5 Gun:')}</b>{' '}
                {t('Ideal para sostener puentes y absorber fuego', 'Ideal for holding river crossings and absorbing hits')}
              </p>
              <p>
                • <b>{t('Resistencia:', 'Durability:')}</b>{' '}
                {t('Aguanta impactos que destruirían tanques medios', 'Shrugs off hits that would knock out medium tanks')}
              </p>
            </button>
            <button
              type="button"
              className="faction-card"
              onClick={() => onPickSide(1, selectedMapId)}
            >
              <h3>{t('✚ Eje · Panzer IV Ausf. H', '✚ Axis · Panzer IV Ausf. H')}</h3>
              <p>
                • <b>{t('Apoyo de sección:', 'Platoon Support:')}</b>{' '}
                {t('Cañón 75mm KwK 40 largo con faldones laterales', 'Long 75mm KwK 40 gun with Schürzen side skirts')}
              </p>
              <p>
                • <b>{t('Equilibrio:', 'Balanced Design:')}</b>{' '}
                {t('4 puntos de vida y mayor agilidad que el Tiger H1', '4 HP and greater agility than the Tiger H1')}
              </p>
              <p>
                • <b>{t('Combate a distancia:', 'Long-Range Fire:')}</b>{' '}
                {t('Óptica graduada para cubrir los flancos', 'Graduated optics for covering section flanks')}
              </p>
            </button>
          </div>
        ) : (
          <div className="faction-grid">
            <button
              type="button"
              className="faction-card"
              data-start="true"
              onClick={() => onPickSide(0, selectedMapId)}
            >
              <h3>{t('★ Aliados · M4 Sherman 75', '★ Allies · M4 Sherman 75')}</h3>
              <p>
                • <b>{t('Velocidad:', 'Mobility:')}</b>{' '}
                {t('Alta movilidad y giro rápido de torreta', 'Responsive handling and fast turret traverse')}
              </p>
              <p>
                • <b>{t('Recarga:', 'Rate of Fire:')}</b>{' '}
                {t('Cadencia rápida (75mm M3) y 3 puntos de vida', 'Quick reload (75mm M3) and 3 HP')}
              </p>
              <p>
                • <b>{t('Sección Águila:', 'Eagle Section:')}</b>{' '}
                {t('5 tanques hermanos combatiendo en el bocage', '5 brother tanks fighting through the hedgerows')}
              </p>
            </button>
            <button
              type="button"
              className="faction-card"
              onClick={() => onPickSide(2, selectedMapId)}
            >
              <h3>{t('★ Aliados · M18 Hellcat', '★ Allies · M18 Hellcat')}</h3>
              <p>
                • <b>{t('Movilidad:', 'Speed:')}</b>{' '}
                {t('Cazacarros veloz (76mm M1A2) y torreta abierta 360°', 'Fast tank destroyer (76mm M1A2) & open-top 360° turret')}
              </p>
              <p>
                • <b>M2 Browning .50 cal:</b>{' '}
                {t('Ametralladora pesada funcional en techo', 'Working roof-mounted heavy machine gun')} (<kbd>G</kbd>)
              </p>
              <p>
                • <b>{t('Blindaje:', 'Armor:')}</b>{' '}
                {t('Ligero y perfil ágil, 2 puntos de vida', 'Light armor and agile silhouette, 2 HP')}
              </p>
            </button>
            <button
              type="button"
              className="faction-card"
              onClick={() => onPickSide(1, selectedMapId)}
            >
              <h3>{t('✚ Eje · Panzer IV Ausf. H', '✚ Axis · Panzer IV Ausf. H')}</h3>
              <p>
                • <b>{t('Potencia:', 'Firepower:')}</b>{' '}
                {t('Cañón largo de alta velocidad y penetración', 'High-velocity long barrel with strong penetration')}
              </p>
              <p>
                • <b>{t('Resistencia:', 'Protection:')}</b>{' '}
                {t('Faldones laterales y 4 puntos de vida', 'Side armor skirts and 4 HP')}
              </p>
              <p>
                • <b>{t('Sección Lobo:', 'Wolf Section:')}</b>{' '}
                {t('5 blindados alemanes coordinados en el valle', '5 coordinated German tanks holding the valley')}
              </p>
            </button>
            <button
              type="button"
              className="faction-card"
              onClick={() => onPickSide(3, selectedMapId)}
            >
              <h3>{t('✚ Eje · StuG III Ausf. G', '✚ Axis · StuG III Ausf. G')}</h3>
              <p>
                • <b>{t('Casamata:', 'Casemate:')}</b>{' '}
                {t('Perfil bajo con 75mm StuK 40 y giro de casco asistido', 'Low profile with 75mm StuK 40 & assisted hull steering')}
              </p>
              <p>
                • <b>{t('Blindaje:', 'Armor:')}</b>{' '}
                {t('Plancha frontal pesada y 4 puntos de vida', 'Thick frontal superstructure and 4 HP')}
              </p>
              <p>
                • <b>{t('Emboscada:', 'Ambush:')}</b>{' '}
                {t('Recarga rápida y silueta reducida', 'Fast reload and low ambush silhouette')}
              </p>
            </button>
          </div>
        )}

        <button
          type="button"
          className="ctrl-btn menu-patch-btn"
          onClick={() => setPatchOpen(true)}
        >
          {t('📋 Notas de parche', '📋 Patch Notes')}
        </button>

        <div className="controls-box">
          <div>
            <kbd>Z</kbd>{' '}
            {t(
              'Cambiar puesto de tripulación (Comandante, Artillero, Cargador, Conductor, Radio)',
              'Switch crew station (Commander, Gunner, Loader, Driver, Radio Op)'
            )}
          </div>
          <div>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> {t('y', '&')} <kbd>{t('Ratón', 'Mouse')}</kbd> {t('Torreta', 'Turret')} · <kbd>Y</kbd>{' '}
            {t('Conducción directa (100 % velocidad)', 'Direct driving (full speed)')}
          </div>
          <div>
            <kbd>J</kbd> / <kbd>{t('Clic Der.', 'Right Click')}</kbd> {t('Mirar interior', 'Free look')} · <kbd>F</kbd>{' '}
            {t('Cañón', 'Main Gun')} · <kbd>G</kbd> MG / M2 .50
          </div>
          <div>
            <kbd>1</kbd>–<kbd>6</kbd> {t('Órdenes al conductor', 'Driver orders')} · <kbd>7</kbd> <kbd>8</kbd>{' '}
            {t('Pelotón en formación', 'Platoon formation')} · <kbd>9</kbd> {t('Infantería', 'Infantry')}
          </div>
          <div>
            <kbd>H</kbd> {t('Escotilla', 'Hatch')} · <kbd>B</kbd> {t('Prismáticos', 'Binoculars')} · <kbd>E</kbd>{' '}
            {t('Óptica', 'Gunsight')} · <kbd>M</kbd> {t('Mapa del Frente', 'Front Map')}
          </div>
          <div>
            <kbd>R</kbd> AP / HE · <kbd>O</kbd> {t('Motor ON/OFF', 'Engine ON/OFF')} · <kbd>V</kbd>{' '}
            {t('Acampar (Vivac)', 'Camp (Bivouac)')} · <kbd>U</kbd> {t('Reparar', 'Repair')} · <kbd>K</kbd> Bail out ·{' '}
            <kbd>P</kbd> {t('Foto', 'Photo')}
          </div>
        </div>
      </div>

      {patchOpen && (
        <div id="patch">
          <h2>
            {t(
              'Parche 5.1 · Ciclo Día/Noche (45 min), Vivac con Aliados, Interiores y Ópticas Históricas',
              'Patch 5.1 · 45-min Day/Night Cycle, Allied Bivouac, Interiors & Historical Optics'
            )}
          </h2>
          <ul>
            <li>
              <b>
                {t(
                  'Batallas extendidas de 45 minutos con ciclo Día/Atardecer/Noche/Amanecer:',
                  'Extended 45-minute battles with Day/Dusk/Night/Dawn cycle:'
                )}
              </b>{' '}
              {t(
                'combate hasta que cae la noche con cielo estrellado, faros delanteros y retículas ópticas iluminadas. Apaga motores (',
                'fight into starry nightfall with tank headlights and illuminated gunsight reticles. Cut engines ('
              )}
              <kbd>O</kbd>
              {t(') o establece un ', ') or pitch a ')}
              <b>
                {t('vivac de campaña con tus aliados (', 'field bivouac with your allies (')}
                <kbd>V</kbd>)
              </b>
              {t(
                ' alrededor de la hoguera para reponer combustible, munición, tripulación y avanzar la noche hasta el alba.',
                ' around the campfire to restore fuel, ammo, crew morale and advance night into dawn.'
              )}
            </li>
            <li>
              <b>
                {t(
                  'Mapas con geometría propia y nieve real en Járkov:',
                  'Distinct map layouts and Kharkov winter snow:'
                )}
              </b>{' '}
              {t(
                'cada operación posee su propia curva de río, puentes, carreteras, aldeas, abedules, ventisqueros y nevada invernal en el Frente Oriental.',
                'each operation features its own river curve, bridges, roads, villages, birch groves, snowdrifts and snowfall on the Eastern Front.'
              )}
            </li>
            <li>
              <b>
                {t(
                  'Ópticas históricas TZF 9b (Tiger I) y TMFD-7 (URSS):',
                  'Historical TZF 9b (Tiger I) & TMFD-7 (USSR) sights:'
                )}
              </b>{' '}
              {t(
                'mira rotatoria alemana con escalas Pzgr 39/42, Pzgr 40/42 y Spgr 42 y mira soviética graduada con escalas БР/ОФ/ДТ.',
                'German rotating scale reticle (Pzgr 39/42, Pzgr 40/42, Spgr 42) and Soviet graduated sight with БР/ОФ/ДТ scales.'
              )}
            </li>
            <li>
              <b>
                {t(
                  'Tripulantes 3D visibles, interiores detallados y escotilla soviética:',
                  'Visible 3D crew, detailed interiors & Soviet hatch lean:'
                )}
              </b>{' '}
              {t(
                'modelos exteriores renovados para Tiger Ausf. H1, T-34/76 y KV-1, bandera roja de la URSS y divisiones de la Guardia en el Mapa del Frente, e inclinación lateral del comandante soviético al abrir la escotilla.',
                'upgraded exterior models for Tiger Ausf. H1, T-34/76 & KV-1, USSR red banner and Guards divisions on the Front Map, plus side-leaning commander posture around forward-opening Soviet hatches.'
              )}
            </li>
          </ul>
          <h2>
            {t(
              'Parche 5.0 · Frente Oriental (Tiger Ausf. H1 vs URSS), 5 Puestos con Z y Vínculo de Pelotón',
              'Patch 5.0 · Eastern Front (Tiger Ausf. H1 vs USSR), 5 Crew Stations (Z) & Platoon Bond'
            )}
          </h2>
          <ul>
            <li>
              <b>{t('Nueva historia en el Frente Oriental:', 'New Eastern Front campaign:')}</b>{' '}
              {t(
                'comanda el legendario Tiger Ausf. H1 en la Estepa de Kursk y el invierno de Járkov (Río Donets) frente a los nuevos T-34/76 y KV-1 soviéticos, o empuña los blindados de la Guardia Roja.',
                'command the legendary Tiger Ausf. H1 across Kursk Steppe and Kharkov Winter against Soviet T-34/76s and KV-1s, or lead the Red Guards.'
              )}
            </li>
            <li>
              <b>
                {t('5 puestos en primera persona con modelos 3D (', '5 first-person crew stations in 3D (')}
                <kbd>Z</kbd>):
              </b>{' '}
              {t(
                'alterna en vivo entre Comandante (+20% detección y binoculares), Artillero (+35% giro de torreta y precisión), Cargador (+32% recarga), Conductor (+18% velocidad y palancas 3D) y Radio Operador (MG frontal e intel).',
                'switch live between Commander (+20% spotting & binoculars), Gunner (+35% turret traverse & precision), Loader (+32% reload), Driver (+18% speed & steering levers) and Radio Operator (bow MG & map intel).'
              )}
            </li>
            <li>
              <b>{t('Tu pelotón de 5 tanques y ceremonia post-batalla:', 'Your 5-tank platoon & post-battle ceremony:')}</b>{' '}
              {t(
                'combate junto a 4 compañeros con nombre, historial y vínculo que persisten entre mapas de la operación.',
                'fight alongside 4 named wingmen whose service record and bond carry across operation maps.'
              )}
            </li>
          </ul>
          <button type="button" className="ctrl-btn" onClick={() => setPatchOpen(false)}>
            {t('Cerrar', 'Close')}
          </button>
        </div>
      )}
    </>
  );
}

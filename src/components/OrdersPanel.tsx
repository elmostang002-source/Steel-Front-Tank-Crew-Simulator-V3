import { ORDERS, getFaction } from '../game/constants.ts';
import { ORDERS_EN, type Lang } from '../game/i18n.ts';

interface OrdersPanelProps {
  visible: boolean;
  lang: Lang;
  side: number | null;
  orderStateText: string;
  canBailOut: boolean;
  onOrder: (index: number) => void;
  onBailOut: () => void;
}

export function OrdersPanel({
  visible,
  lang,
  side,
  orderStateText,
  canBailOut,
  onOrder,
  onBailOut,
}: OrdersPanelProps) {
  if (!visible) return null;
  const en = lang === 'en';
  const t = (esText: string, enText: string) => (en ? enText : esText);

  const renderOrderBtn = (i: number, cls = '', label?: string) => (
    <button
      key={i}
      type="button"
      className={`ob ${cls}`}
      title={`${t('Tecla', 'Key')} ${i + 1} · ${ORDERS[i][getFaction(side) === 0 ? 1 : 2]}`}
      onClick={(e) => {
        onOrder(i);
        e.currentTarget.blur();
      }}
    >
      {label ?? (en ? ORDERS_EN[i] : ORDERS[i][0])}
    </button>
  );

  return (
    <div id="orders">
      <div className="oh">
        <span>{t('🎙️ ÓRDENES DEL CARRO', '🎙️ TANK ORDERS')}</span>
        <span id="orderState">{orderStateText}</span>
      </div>
      <div className="og">
        {renderOrderBtn(0)}
        {renderOrderBtn(5)}
        {renderOrderBtn(1)}
        {renderOrderBtn(4)}
        {renderOrderBtn(3)}
        {renderOrderBtn(2)}
        <div className="radio wide">{t('📻 FORMACIÓN PROXIMIDAD', '📻 CLOSE FORMATION')}</div>
        {renderOrderBtn(6, 'wide fila', t('▤ FILA CERCA (7)', '▤ COLUMN NEARBY (7)'))}
        {renderOrderBtn(7, 'wide linea', t('═ LÍNEA CERCA (8)', '═ LINE NEARBY (8)'))}
        {renderOrderBtn(8, 'wide', t('🪖 INFANTERÍA CERCA (9)', '🪖 INFANTRY NEARBY (9)'))}
        {canBailOut && (
          <button
            type="button"
            className="ob wide"
            title={t(
              'Evacuar el tanque con vida para regresar al spawn con un nuevo carro (Tecla K)',
              'Evacuate the tank alive to return to base with a replacement tank (Key K)'
            )}
            onClick={(e) => {
              onBailOut();
              e.currentTarget.blur();
            }}
          >
            {t('🚪 ABANDONAR CARRO (K)', '🚪 BAIL OUT (K)')}
          </button>
        )}
      </div>
    </div>
  );
}

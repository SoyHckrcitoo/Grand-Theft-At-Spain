import React, { useState } from 'react';
import { DoorOpen, ShoppingBag, X } from 'lucide-react';
import { InteriorPortal, ShopItem } from '../types/game';
import { SHOP_CATALOG } from '../game/worldData';

interface InteriorShopModalProps {
  portal: InteriorPortal;
  money: number;
  priceMultiplier?: number;
  onBuy: (item: ShopItem) => { ok: boolean; message: string };
  onExitBuilding: () => void;
  onCloseMenu: () => void;
}

export const InteriorShopModal: React.FC<InteriorShopModalProps> = ({
  portal,
  money,
  priceMultiplier = 1,
  onBuy,
  onExitBuilding,
  onCloseMenu,
}) => {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const items = SHOP_CATALOG[portal.type] || [];

  const handlePurchase = (item: ShopItem) => {
    const res = onBuy(item);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/75 p-4 pointer-events-auto">
      <div className="w-full max-w-lg rounded-2xl bg-stone-900 border border-stone-700 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 bg-stone-950 border-b border-stone-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Establecimiento interior</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-stone-100">{portal.name}</h2>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-num text-lg font-bold text-emerald-400">{money} €</span>
            <button
              type="button"
              onClick={onCloseMenu}
              aria-label="Cerrar menú del local"
              className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-300 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
          <p className="text-xs text-stone-300">{portal.description}</p>

          {priceMultiplier > 1.05 && (
            <div
              data-testid="shop-reputation-banner"
              className="px-3.5 py-2 rounded-lg text-xs font-medium border bg-red-950/60 border-red-600/60 text-red-200"
            >
              Recargo por búsqueda pública (+20%). Cambia de ropa en una tienda para pasar desapercibido.
            </div>
          )}

          {priceMultiplier < 0.95 && (
            <div
              data-testid="shop-reputation-banner"
              className="px-3.5 py-2 rounded-lg text-xs font-medium border bg-emerald-950/60 border-emerald-600/60 text-emerald-200"
            >
              Descuento de barrio por buen honor (-15% en artículos).
            </div>
          )}

          {feedback && (
            <div
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border ${
                feedback.ok
                  ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300'
                  : 'bg-red-950/70 border-red-600/60 text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {items.map((item) => {
            const finalPrice = item.price > 0 ? Math.round(item.price * priceMultiplier) : 0;
            const canAfford = money >= finalPrice;
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-stone-950 border border-stone-800 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  {item.outfitColor && (
                    <span
                      className="w-5 h-5 rounded-full border border-stone-500 shrink-0"
                      style={{ backgroundColor: item.outfitColor }}
                    />
                  )}
                  {item.vehicleColor && (
                    <span
                      className="w-5 h-5 rounded-full border border-stone-500 shrink-0"
                      style={{ backgroundColor: item.vehicleColor }}
                    />
                  )}
                  <div>
                    <div className="font-semibold text-sm text-stone-100">{item.name}</div>
                    <div className="text-xs text-stone-400">{item.description}</div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => handlePurchase(item)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    canAfford
                      ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                      : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {finalPrice === 0 ? 'Usar' : `${finalPrice} €`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3.5 bg-stone-950 border-t border-stone-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExitBuilding}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold cursor-pointer"
          >
            <DoorOpen className="w-4 h-4" />
            Salir a la calle
          </button>
          <button
            type="button"
            onClick={onCloseMenu}
            className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-medium cursor-pointer"
          >
            Seguir dentro
          </button>
        </div>
      </div>
    </div>
  );
};

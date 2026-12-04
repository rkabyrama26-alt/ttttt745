import React, { useEffect, useRef, useState } from 'react';
import { PRESIDENT_DEAL_PRESETS } from '../game/rules';
import type {
  NationId,
  NationStatus,
  PendingPresidentTransfer,
  PresidentChatMessage,
} from '../game/types';

interface DualPresidentPhonesProps {
  visible: boolean;
  nations: NationStatus[];
  selectedNationId: NationId | null;
  messages: PresidentChatMessage[];
  pendingTransfer: PendingPresidentTransfer | null;
  playerCredits: number;
  loading?: boolean;
  error?: string | null;
  onSelectNation: (nationId: NationId) => void;
  onSendMessage: (
    text: string,
    proposedPrice?: number,
    dealLabel?: string,
    isExplicitDealRequest?: boolean,
  ) => void;
  onConfirmDealProposal: () => void;
  onTransferFunds: () => void;
  onClose: () => void;
}

export const DualPresidentPhones: React.FC<DualPresidentPhonesProps> = ({
  visible,
  nations,
  selectedNationId,
  messages,
  pendingTransfer,
  playerCredits,
  loading = false,
  error = null,
  onSelectNation,
  onSendMessage,
  onConfirmDealProposal,
  onTransferFunds,
  onClose,
}) => {
  const [messageText, setMessageText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [dealPanelOpen, setDealPanelOpen] = useState(false);
  const [selectedDealLabel, setSelectedDealLabel] = useState<string>(
    PRESIDENT_DEAL_PRESETS[0].label,
  );
  const commanderScrollRef = useRef<HTMLDivElement | null>(null);
  const presidentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (commanderScrollRef.current) {
      commanderScrollRef.current.scrollTop = commanderScrollRef.current.scrollHeight;
    }
    if (presidentScrollRef.current) {
      presidentScrollRef.current.scrollTop = presidentScrollRef.current.scrollHeight;
    }
  }, [messages, visible, pendingTransfer]);

  if (!visible) return null;

  const activeNation = nations.find((n) => n.id === selectedNationId) ?? nations[0];

  const handleSelectDeal = (label: string, defaultPrice: number) => {
    setDealPanelOpen(true);
    setSelectedDealLabel(label);
    setPriceText(String(defaultPrice));
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = messageText.trim();
    const numericPrice = dealPanelOpen ? Math.max(0, Math.round(Number(priceText) || 0)) : 0;

    if (!trimmed && numericPrice <= 0) return;

    if (dealPanelOpen && numericPrice > 0) {
      onSendMessage(trimmed, numericPrice, selectedDealLabel, true);
    } else {
      onSendMessage(trimmed, 0, undefined, false);
    }
    setMessageText('');
  };

  return (
    <div
      dir="rtl"
      data-hud-interactive="true"
      data-dual-president-phones="true"
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-[#06080d]/88 p-1.5 sm:p-3"
      onClick={onClose}
    >
      <div
        className="tactical-card w-full max-w-[812px] h-full max-h-[368px] sm:max-h-[430px] rounded-xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar: Selected Nation + Status + Credits + Close */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#0d0f17]/95 border-b border-white/12 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display-ar text-[11px] sm:text-xs font-bold text-amber-300 shrink-0">
              الاتصال الدبلوماسي:
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-white truncate">
              {activeNation?.nameAr}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border shrink-0 ${
                activeNation?.atWar
                  ? 'bg-red-950/80 border-red-400/50 text-red-200'
                  : activeNation?.allied
                  ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200'
                  : 'bg-[#12151C] border-white/15 text-slate-300'
              }`}
            >
              {activeNation?.atWar ? 'حالة حرب' : activeNation?.allied ? 'حليف' : 'دبلوماسي'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-phone-player-credits="true"
              className="px-2 py-0.5 rounded bg-emerald-950/75 border border-emerald-400/45 text-emerald-300 font-mono-tactical text-[10px] sm:text-xs font-bold"
            >
              {playerCredits.toLocaleString()}$
            </span>
            <button
              type="button"
              data-president-phone-close="true"
              aria-label="إغلاق الهاتفين"
              onClick={onClose}
              className="px-2.5 py-0.5 rounded bg-white/10 hover:bg-rose-600/80 border border-white/15 text-white text-[11px] font-bold cursor-pointer transition-colors"
            >
              إغلاق ×
            </button>
          </div>
        </div>

        {/* 13 Nations Switcher Strip */}
        <div className="flex items-center gap-1 px-2.5 py-1 bg-[#0d0f17]/75 border-b border-white/10 overflow-x-auto shrink-0">
          {nations.map((n) => {
            const isSel = n.id === activeNation?.id;
            return (
              <button
                key={n.id}
                type="button"
                data-phone-nation-pick={n.id}
                onClick={() => onSelectNation(n.id)}
                className={`px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
                  isSel
                    ? 'bg-amber-400 border-amber-200 text-slate-950'
                    : n.atWar
                    ? 'bg-red-950/60 border-red-400/40 text-red-200 hover:bg-red-900/70'
                    : n.allied
                    ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200 hover:bg-emerald-900/70'
                    : 'bg-[#12151C] border-white/12 text-slate-300 hover:bg-white/10'
                }`}
              >
                {n.nameAr}
              </button>
            );
          })}
        </div>

        {/* Dual Smartphones Body */}
        <div className="grid grid-cols-2 gap-2 p-2 flex-1 min-h-0">
          {/* PHONE 1: COMMANDER PHONE (هاتف القائد) */}
          <section
            aria-label="هاتف القائد"
            data-phone-commander-panel="true"
            className="flex flex-col min-h-0 bg-[#0d0f17] border border-emerald-400/35 rounded-xl overflow-hidden shadow-lg"
          >
            <div className="flex items-center justify-between px-2.5 py-1 bg-[#12151C] border-b border-white/10 shrink-0">
              <span className="text-[11px] font-bold text-emerald-300">هاتف القائد</span>
              <button
                type="button"
                data-phone-deal-toggle="true"
                onClick={() => {
                  setDealPanelOpen((prev) => {
                    const next = !prev;
                    if (next && !priceText) {
                      setPriceText(String(PRESIDENT_DEAL_PRESETS[0].defaultPrice));
                    }
                    return next;
                  });
                }}
                className={`px-2 py-0.5 rounded border text-[9.5px] font-bold cursor-pointer transition-colors ${
                  dealPanelOpen
                    ? 'bg-amber-400 border-amber-200 text-slate-950'
                    : 'bg-white/5 hover:bg-white/12 border-white/15 text-amber-300'
                }`}
              >
                {dealPanelOpen ? 'إخفاء عرض السعر' : 'طرح صفقة / سعر'}
              </button>
            </div>

            {/* Commander Screen Messages */}
            <div
              ref={commanderScrollRef}
              className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-1.5 bg-[#0a0c13]"
            >
              {messages.map((msg) => {
                const isMe = msg.sender === 'commander';
                return (
                  <div
                    key={`cmd-${msg.id}`}
                    className={`flex flex-col ${isMe ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`max-w-[92%] px-2 py-1 rounded-lg text-[10px] leading-snug border ${
                        isMe
                          ? 'bg-emerald-950/75 border-emerald-400/35 text-emerald-50'
                          : 'bg-[#12151C] border-white/12 text-slate-100'
                      }`}
                    >
                      {msg.dealLabel && msg.priceOffer ? (
                        <div className="text-[9px] font-bold text-amber-300 mb-0.5">
                          {msg.dealLabel} — {msg.priceOffer.toLocaleString()}$
                        </div>
                      ) : null}
                      <div>{msg.text}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Optional Deal & Price Drawer (Strictly hidden during casual chat) */}
            {dealPanelOpen && (
              <div className="bg-[#12151C] border-t border-white/10 p-1.5 space-y-1 shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {PRESIDENT_DEAL_PRESETS.map((preset) => {
                    const active = selectedDealLabel === preset.label;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-phone-deal-preset={preset.id}
                        onClick={() => handleSelectDeal(preset.label, preset.defaultPrice)}
                        className={`px-1.5 py-0.5 rounded border text-[8.5px] font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                          active
                            ? 'bg-amber-400 border-amber-200 text-slate-950'
                            : 'bg-[#0d0f17] border-white/12 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="text-[9.5px] text-amber-300 font-bold shrink-0">
                    السعر المقترح ($):
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={priceText}
                    onChange={(e) => setPriceText(e.target.value)}
                    data-phone-price-input="true"
                    aria-label="السعر المقترح بالدولار"
                    placeholder="مثال: 2500"
                    className="w-24 px-1.5 py-0.5 rounded bg-[#0a0c13] border border-amber-400/45 text-amber-200 font-mono-tactical text-[10px] font-bold focus:outline-none focus:border-amber-300"
                  />
                </div>
              </div>
            )}

            {/* Message Input Bar */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1 p-1.5 bg-[#12151C] border-t border-white/10 shrink-0"
            >
              <input
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                data-phone-message-input="true"
                aria-label="اكتب رسالتك للرئيس"
                placeholder={
                  dealPanelOpen
                    ? 'اكتب شروط الصفقة أو تفاصيل العرض...'
                    : 'اكتب رسالتك بحرية (تحية، استفسار، تفاوض)...'
                }
                className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0a0c13] border border-white/15 text-white text-[10px] focus:outline-none focus:border-emerald-400/60"
              />
              <button
                type="submit"
                disabled={loading}
                data-phone-send-btn="true"
                className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-[10px] font-bold cursor-pointer shrink-0 transition-colors"
              >
                {loading ? '...' : 'إرسال'}
              </button>
            </form>
          </section>

          {/* PHONE 2: PRESIDENT PHONE (هاتف الرئيس) */}
          <section
            aria-label="هاتف الرئيس"
            data-phone-president-panel="true"
            className="flex flex-col min-h-0 bg-[#0d0f17] border border-amber-400/35 rounded-xl overflow-hidden shadow-lg"
          >
            <div className="flex items-center justify-between px-2.5 py-1 bg-[#12151C] border-b border-white/10 shrink-0">
              <span className="text-[11px] font-bold text-amber-300 truncate">
                هاتف رئيس {activeNation?.nameAr}
              </span>
              <span className="text-[9px] text-slate-400 shrink-0">خط مباشر</span>
            </div>

            {/* President Screen Conversation Mirror */}
            <div
              ref={presidentScrollRef}
              className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-1.5 bg-[#0a0c13]"
            >
              {messages.map((msg) => {
                const isPres = msg.sender === 'president';
                return (
                  <div
                    key={`pres-${msg.id}`}
                    className={`flex flex-col ${isPres ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`max-w-[92%] px-2 py-1 rounded-lg text-[10px] leading-snug border ${
                        isPres
                          ? 'bg-amber-950/45 border-amber-400/35 text-amber-50'
                          : 'bg-[#12151C] border-emerald-400/25 text-emerald-50'
                      }`}
                    >
                      <div className="text-[8px] font-bold text-slate-400 mb-0.5">
                        {msg.timestampLabel}
                      </div>
                      <div>{msg.text}</div>
                    </div>
                  </div>
                );
              })}
              {loading && (
                <div
                  data-phone-loading="true"
                  className="px-2 py-1 rounded-lg bg-amber-950/35 border border-amber-400/30 text-amber-200 text-[10px] font-bold"
                >
                  جاري الاتصال والرد...
                </div>
              )}
              {error && (
                <div
                  data-phone-error="true"
                  className="px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-400/50 text-rose-200 text-[9.5px] font-bold"
                >
                  {error}
                </div>
              )}
            </div>

            {/* Explicit Deal Confirmation & Transfer Area */}
            <div className="p-1.5 bg-[#12151C] border-t border-white/10 shrink-0">
              {pendingTransfer ? (
                <div className="flex items-center justify-between gap-1.5 bg-[#0a0c13] border border-white/15 rounded-lg px-2 py-1">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[9.5px] font-bold text-amber-300 truncate">
                        {pendingTransfer.label}
                      </span>
                      {pendingTransfer.isCounterOffer && pendingTransfer.stage === 'awaiting_confirm' && (
                        <span className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[8px] font-bold shrink-0">
                          عرض مضاد
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono-tactical font-bold text-emerald-300">
                      +{pendingTransfer.amount.toLocaleString()}$
                    </div>
                  </div>

                  {pendingTransfer.stage === 'awaiting_confirm' ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-phone-edit-price-btn="true"
                        onClick={() => {
                          setDealPanelOpen(true);
                          setSelectedDealLabel(pendingTransfer.label);
                          setPriceText(String(pendingTransfer.amount));
                        }}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-[9.5px] font-bold cursor-pointer"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        data-phone-confirm-btn="true"
                        onClick={onConfirmDealProposal}
                        className="px-2 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-bold cursor-pointer"
                      >
                        تأكيد السعر والصفقة
                      </button>
                    </div>
                  ) : pendingTransfer.stage === 'confirmed' && !pendingTransfer.settled ? (
                    <button
                      type="button"
                      data-phone-transfer-btn="true"
                      onClick={onTransferFunds}
                      className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      تحويل الفلوس إليّ مباشرة
                    </button>
                  ) : (
                    <span
                      data-phone-transfer-settled="true"
                      className="px-2 py-1 rounded bg-emerald-950/70 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold shrink-0"
                    >
                      تم التحويل ✓
                    </span>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    data-phone-quick-greet="true"
                    onClick={() => onSendMessage('السلام عليكم فخامة الرئيس، كيف الأوضاع لديكم؟', 0, undefined, false)}
                    className="py-1 rounded bg-[#0d0f17] hover:bg-white/10 border border-white/12 text-[9.5px] font-bold text-slate-200 cursor-pointer"
                  >
                    تحية دبلوماسية
                  </button>
                  <button
                    type="button"
                    data-phone-quick-situation="true"
                    onClick={() =>
                      onSendMessage('نود مناقشة أمن الحدود والتنسيق الميداني المشترك.', 0, undefined, false)
                    }
                    className="py-1 rounded bg-[#0d0f17] hover:bg-white/10 border border-white/12 text-[9.5px] font-bold text-slate-200 cursor-pointer"
                  >
                    مناقشة الأوضاع
                  </button>
                  <button
                    type="button"
                    data-phone-open-deal-panel="true"
                    onClick={() => {
                      setDealPanelOpen(true);
                      if (!priceText) {
                        setPriceText(String(PRESIDENT_DEAL_PRESETS[0].defaultPrice));
                      }
                    }}
                    className="py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[9.5px] font-bold text-amber-300 cursor-pointer"
                  >
                    طرح صفقة
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

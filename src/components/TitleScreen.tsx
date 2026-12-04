import React from 'react';

interface TitleScreenProps {
  bestScore: number;
  onStart: () => void;
  onOpenPlan: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  bestScore,
  onStart,
  onOpenPlan,
}) => {
  return (
    <div
      dir="rtl"
      className="title-screen-wrap pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-7"
    >
      <div className="tactical-glass pointer-events-auto flex flex-col items-start gap-2.5 sm:gap-3.5 max-w-[360px] sm:max-w-[440px] rounded-xl p-3 sm:p-5 shadow-2xl">
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <svg
            viewBox="0 0 84 84"
            className="title-logo-svg w-11 h-11 sm:w-16 sm:h-16 shrink-0"
            aria-hidden="true"
          >
            <polygon
              points="42,4 72,18 80,46 64,74 42,80 20,74 4,46 12,18"
              fill="#12151C"
              stroke="rgba(250,204,21,0.85)"
              strokeWidth="2.4"
            />
            <circle cx="42" cy="44" r="21" fill="none" stroke="rgba(74,222,128,0.65)" strokeWidth="1.5" strokeDasharray="4 3" />
            <circle cx="42" cy="44" r="11" fill="none" stroke="rgba(248,113,113,0.75)" strokeWidth="1.2" />
            <path
              d="M42 18 L48 39 L56 48 L46 47 L42 61 L38 47 L28 48 L36 39 Z"
              fill="#facc15"
              stroke="#0d0f17"
              strokeWidth="1.5"
            />
          </svg>

          <div>
            <h1 className="font-display-ar title-heading text-xl sm:text-3xl font-bold tracking-tight text-slate-100 leading-tight">
              ساعة الصفر <span className="text-amber-300 font-mono-tactical text-base sm:text-xl">3D</span>
            </h1>
            <p className="title-sub mt-0.5 text-[10.5px] sm:text-xs font-medium text-slate-300">
              قيادة ميدانية متكاملة · دفاع جوي وفرط صوتي · دبلوماسية وقوات خاصة
            </p>
          </div>
        </div>

        <div className="title-cta-row flex flex-wrap items-center gap-2 w-full">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="flex-1 min-w-[130px] px-4 py-2 sm:px-5 sm:py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-slate-950 font-bold text-xs sm:text-sm tracking-wide shadow-lg transition-transform active:scale-95 cursor-pointer"
          >
            ابدأ المهمة
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPlan();
            }}
            className="px-3 py-2 sm:py-2.5 rounded-lg bg-[#12151C]/90 hover:bg-white/12 text-slate-200 font-bold text-xs sm:text-sm border border-white/15 transition-colors cursor-pointer"
          >
            الدليل
          </button>
        </div>

        {bestScore > 0 && (
          <div className="text-[11px] font-bold text-amber-300 font-mono-tactical">
            أعلى نتيجة: {bestScore.toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
};

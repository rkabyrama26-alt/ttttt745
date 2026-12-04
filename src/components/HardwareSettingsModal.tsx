import React from 'react';
import { applyPresetToGraphicsSettings } from '../game/hardware';
import type {
  FxDensityPreset,
  GraphicsQualityPreset,
  GraphicsSettings,
  HardwareProfile,
  ShadowQuality,
  TargetFpsLimit,
  ViewDistancePreset,
} from '../game/types';

interface HardwareSettingsModalProps {
  visible: boolean;
  hardware: HardwareProfile;
  settings: GraphicsSettings;
  onApplySettings: (partial: Partial<GraphicsSettings>) => void;
  onAutoTune: () => void;
  onClose: () => void;
}

export const HardwareSettingsModal: React.FC<HardwareSettingsModalProps> = ({
  visible,
  hardware,
  settings,
  onApplySettings,
  onAutoTune,
  onClose,
}) => {
  if (!visible) return null;

  const renderWidth = Math.round(hardware.viewportWidth * settings.resolutionScale);
  const renderHeight = Math.round(hardware.viewportHeight * settings.resolutionScale);

  const presets: Array<{ id: GraphicsQualityPreset; label: string; hint: string }> = [
    { id: 'performance', label: 'أداء أقصى', hint: 'أخف وأعلى سلاسة' },
    { id: 'balanced', label: 'متوازن', hint: 'سلاسة وجودة' },
    { id: 'realistic', label: 'واقعي', hint: 'أعلى تفاصيل ممكنة' },
  ];

  const viewOptions: Array<{ id: ViewDistancePreset; label: string }> = [
    { id: 'near', label: 'قريب' },
    { id: 'medium', label: 'متوسط' },
    { id: 'far', label: 'بعيد' },
  ];

  const shadowOptions: Array<{ id: ShadowQuality; label: string }> = [
    { id: 'off', label: 'إيقاف' },
    { id: 'low', label: 'خفيفة' },
    { id: 'high', label: 'عالية' },
  ];

  const fxOptions: Array<{ id: FxDensityPreset; label: string }> = [
    { id: 'minimal', label: 'خفيف' },
    { id: 'full', label: 'كامل' },
  ];

  return (
    <div
      dir="rtl"
      data-hud-interactive="true"
      data-hardware-settings-modal="true"
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-[#06080d]/85 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="tactical-card w-full max-w-[680px] max-h-[366px] sm:max-h-[86vh] rounded-xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0d0f17]/90 border-b border-white/12 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-amber-300 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
            <h2 className="font-display-ar text-xs sm:text-sm font-bold text-slate-100 truncate">
              إعدادات الأداء والرسوميات (حسب جهازك الفعلي)
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-settings-autotune="true"
              onClick={onAutoTune}
              className="px-2.5 py-1 rounded-md bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-[10px] sm:text-xs font-bold cursor-pointer transition-colors"
            >
              ضبط تلقائي حسب الجهاز
            </button>
            <button
              type="button"
              data-settings-close="true"
              aria-label="إغلاق الإعدادات"
              onClick={onClose}
              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-slate-100 text-[10px] sm:text-xs font-bold cursor-pointer transition-colors"
            >
              إغلاق ×
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-2 sm:p-3 overflow-y-auto space-y-1.5 flex-1 min-h-0">
          {/* Detected Real Device Specs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <div className="bg-[#0d0f17]/80 border border-white/10 rounded-lg px-2 py-1">
              <div className="text-[9px] text-slate-400">دقة العرض الفعلية</div>
              <div
                data-hw-resolution="true"
                className="font-mono-tactical text-[10.5px] font-bold text-emerald-300"
              >
                {renderWidth}×{renderHeight}
              </div>
              <div className="text-[8.5px] text-slate-500 font-mono-tactical">
                الشاشة {hardware.screenWidth}×{hardware.screenHeight} · {hardware.nativeDpr}x
              </div>
            </div>

            <div className="bg-[#0d0f17]/80 border border-white/10 rounded-lg px-2 py-1">
              <div className="text-[9px] text-slate-400">المعالج (CPU)</div>
              <div
                data-hw-cpu="true"
                className="font-mono-tactical text-[10.5px] font-bold text-amber-300"
              >
                {hardware.cpuCores ? `${hardware.cpuCores} أنوية` : 'غير مكشوف'}
              </div>
              <div className="text-[8.5px] text-slate-500">
                {hardware.isMobileViewport ? 'وضع موبايل 16:9' : 'وضع شاشة واسعة'}
              </div>
            </div>

            <div className="bg-[#0d0f17]/80 border border-white/10 rounded-lg px-2 py-1">
              <div className="text-[9px] text-slate-400">الذاكرة (RAM)</div>
              <div
                data-hw-ram="true"
                className="font-mono-tactical text-[10.5px] font-bold text-sky-300"
              >
                {hardware.deviceMemoryGb ? `${hardware.deviceMemoryGb} GB` : 'غير مكشوف من المتصفح'}
              </div>
              <div className="text-[8.5px] text-slate-500 font-mono-tactical">
                MaxTex {hardware.maxTextureSize}
              </div>
            </div>

            <div className="bg-[#0d0f17]/80 border border-white/10 rounded-lg px-2 py-1">
              <div className="text-[9px] text-slate-400">معالج الرسوم (GPU)</div>
              <div
                data-hw-gpu="true"
                title={hardware.gpuRenderer}
                className="text-[10px] font-bold text-slate-200 truncate"
              >
                {hardware.gpuRenderer}
              </div>
              <div className="text-[8.5px] text-slate-500">
                {hardware.isSoftwareGl ? 'تسريع برمجي' : 'تسريع عتادي'}
              </div>
            </div>
          </div>

          {/* Quality Preset */}
          <div className="bg-[#0d0f17]/65 border border-white/10 rounded-lg p-1.5">
            <div className="text-[10px] font-bold text-slate-300 mb-1">مستوى الجودة العام</div>
            <div className="grid grid-cols-3 gap-1.5">
              {presets.map((p) => {
                const active = settings.qualityPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-settings-preset={p.id}
                    onClick={() => onApplySettings(applyPresetToGraphicsSettings(p.id, hardware))}
                    className={`px-2 py-1 rounded-md border text-center cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-400/95 border-amber-200 text-slate-950'
                        : 'bg-[#12151C] hover:bg-white/10 border-white/12 text-slate-200'
                    }`}
                  >
                    <div className="text-[10.5px] font-bold leading-tight">{p.label}</div>
                    <div className={`text-[8.5px] leading-tight ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                      {p.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Supported Resolution Scales & FPS Cap */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div className="bg-[#0d0f17]/65 border border-white/10 rounded-lg p-1.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold text-slate-300">دقة التصيير المدعومة</span>
                <span className="text-[8.5px] font-mono-tactical text-slate-400">
                  DPR ≤ {hardware.nativeDpr}x
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {hardware.supportedResolutionScales.map((scale) => {
                  const active = Math.abs(settings.resolutionScale - scale) < 0.03;
                  const pxW = Math.round(hardware.viewportWidth * scale);
                  const pxH = Math.round(hardware.viewportHeight * scale);
                  return (
                    <button
                      key={scale}
                      type="button"
                      data-settings-res={scale}
                      onClick={() => onApplySettings({ resolutionScale: scale })}
                      className={`px-2 py-1 rounded-md border text-[9.5px] font-mono-tactical font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                          : 'bg-[#12151C] hover:bg-white/10 border-white/12 text-slate-200'
                      }`}
                    >
                      {Math.round(scale * 100)}% ({pxW}×{pxH})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#0d0f17]/65 border border-white/10 rounded-lg p-1.5">
              <div className="text-[10px] font-bold text-slate-300 mb-1">معدل الإطارات (FPS)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {([30, 60] as TargetFpsLimit[]).map((fps) => {
                  const active = settings.targetFps === fps;
                  return (
                    <button
                      key={fps}
                      type="button"
                      data-settings-fps={fps}
                      onClick={() => onApplySettings({ targetFps: fps })}
                      className={`py-1 px-2 rounded-md border text-[10.5px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-400 border-sky-200 text-slate-950'
                          : 'bg-[#12151C] hover:bg-white/10 border-white/12 text-slate-200'
                      }`}
                    >
                      <span className="font-mono-tactical">{fps} FPS</span>{' '}
                      <span className="text-[9px] opacity-80">
                        {fps === 30 ? '· توفير' : '· سلس'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* View Distance, Shadows & Effects */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            <div className="bg-[#0d0f17]/65 border border-white/10 rounded-lg p-1.5">
              <div className="text-[10px] font-bold text-slate-300 mb-1">مدى الرؤية</div>
              <div className="grid grid-cols-3 gap-1">
                {viewOptions.map((v) => {
                  const active = settings.viewDistance === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-settings-view={v.id}
                      onClick={() => onApplySettings({ viewDistance: v.id })}
                      className={`py-1 rounded-md border text-[10px] font-bold cursor-pointer ${
                        active
                          ? 'bg-amber-400 border-amber-200 text-slate-950'
                          : 'bg-[#12151C] hover:bg-white/10 border-white/12 text-slate-200'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#0d0f17]/65 border border-white/10 rounded-lg p-1.5">
              <div className="text-[10px] font-bold text-slate-300 mb-1">الظلال</div>
              <div className="grid grid-cols-3 gap-1">
                {shadowOptions.map((s) => {
                  const disabled = hardware.isSoftwareGl && s.id !== 'off';
                  const active = settings.shadows === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={disabled}
                      data-settings-shadow={s.id}
                      onClick={() => onApplySettings({ shadows: s.id })}
                      className={`py-1 rounded-md border text-[10px] font-bold ${
                        disabled
                          ? 'bg-[#12151C]/40 border-white/5 text-slate-600 cursor-not-allowed'
                          : active
                          ? 'bg-emerald-400 border-emerald-200 text-slate-950 cursor-pointer'
                          : 'bg-[#12151C] hover:bg-white/10 border-white/12 text-slate-200 cursor-pointer'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#0d0f17]/65 border border-white/10 rounded-lg p-1.5">
              <div className="text-[10px] font-bold text-slate-300 mb-1">كثافة المؤثرات</div>
              <div className="grid grid-cols-2 gap-1">
                {fxOptions.map((fx) => {
                  const active = settings.fxDensity === fx.id;
                  return (
                    <button
                      key={fx.id}
                      type="button"
                      data-settings-fx={fx.id}
                      onClick={() => onApplySettings({ fxDensity: fx.id })}
                      className={`py-1 rounded-md border text-[10px] font-bold cursor-pointer ${
                        active
                          ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                          : 'bg-[#12151C] hover:bg-white/10 border-white/12 text-slate-200'
                      }`}
                    >
                      {fx.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Zap,
  Package,
  RotateCcw,
  FileText,
} from 'lucide-react';
import {
  type UpdateCheckResult,
  type UpdateProgressEvent,
  type PreparedUpdate,
  checkDesktopUpdates,
  downloadAndPrepareDesktopUpdate,
  applyDesktopUpdateAndRestart,
  getDesktopUpdaterLogs,
  onDesktopUpdateProgress,
} from '../utils/desktopBridge';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialResult: UpdateCheckResult | null;
  onResultChange: (next: UpdateCheckResult | null) => void;
  theme: 'dark' | 'light';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  initialResult,
  onResultChange,
  theme,
}) => {
  const [result, setResult] = useState<UpdateCheckResult | null>(initialResult);
  const [isChecking, setIsChecking] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState<UpdateProgressEvent | null>(null);
  const [prepared, setPrepared] = useState<PreparedUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    setResult(initialResult);
  }, [initialResult]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDownloading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isDownloading, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let unlisten: (() => void) | null = null;
    void onDesktopUpdateProgress((ev) => setProgress(ev)).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;
  const isDark = theme === 'dark';

  const handleCheck = async () => {
    setError(null);
    setPrepared(null);
    setProgress(null);
    setIsChecking(true);
    try {
      const next = await checkDesktopUpdates();
      setResult(next);
      onResultChange(next);
      if (next?.error) setError(next.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بررسی نسخه جدید');
    } finally {
      setIsChecking(false);
    }
  };

  const handleDownload = async () => {
    if (!result?.latestVersion || !result.selected) return;
    setError(null);
    setIsDownloading(true);
    try {
      const prep = await downloadAndPrepareDesktopUpdate(result.latestVersion, result.selected);
      setPrepared(prep);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دانلود یا اعمال پچ تفاضلی');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleApply = async () => {
    if (!prepared) return;
    setError(null);
    try {
      await applyDesktopUpdateAndRestart(prepared);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در راه‌اندازی آپدیتر');
    }
  };

  const handleToggleLogs = async () => {
    if (!showLogs) {
      const lines = await getDesktopUpdaterLogs();
      setLogs(lines);
    }
    setShowLogs((v) => !v);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 ${
        isDark ? 'bg-black/75' : 'bg-black/40'
      }`}
      onClick={() => !isDownloading && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
      dir="rtl"
    >
      <div
        className={`w-full max-w-lg max-h-[90vh] rounded-xl border shadow-2xl overflow-hidden flex flex-col ${
          isDark
            ? 'bg-[#181a1d] border-[#2e333b] text-[#edece6]'
            : 'bg-[#faf9f5] border-[#dbd8ce] text-[#1e2022]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#e2ded4]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <RefreshCw className={`w-4 h-4 ${isDark ? 'text-[#c67d58]' : 'text-[#8f4b2d]'}`} />
            <div>
              <h2 id="update-modal-title" className="font-bold text-sm">
                به‌روزرسانی برنامه (Delta Updater)
              </h2>
              <p className="text-[11px] opacity-70" dir="ltr">
                Current: v{result?.currentVersion || '0.2.0'}
                {result?.latestVersion ? ` → Latest: v${result.latestVersion}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDownloading}
            className="p-1.5 rounded opacity-70 hover:opacity-100 disabled:opacity-40"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
          {error && (
            <div
              className={`p-3 rounded border flex items-start gap-2 ${
                isDark
                  ? 'bg-[#2a1717] border-[#5e2727] text-[#fca5a5]'
                  : 'bg-[#fee2e2] border-[#fca5a5] text-[#991b1b]'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result?.updateAvailable && result.selected ? (
            <div
              className={`p-3.5 rounded-lg border space-y-2.5 ${
                isDark ? 'bg-[#1e2228] border-[#343b46]' : 'bg-[#f2efe6] border-[#d5d0c2]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">نسخه جدید v{result.latestVersion} آماده است</span>
                {result.selected.mode === 'delta' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#c67d58]/20 text-[#e09067] flex items-center gap-1">
                    <Zap className="w-3 h-3" />
                    آپدیت تفاضلی ({result.selected.savings_percent}% صرفه‌جویی)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/15 flex items-center gap-1">
                    <Package className="w-3 h-3" />
                    بسته کامل
                  </span>
                )}
              </div>

              <div className="text-[11px] opacity-80">
                حجم دانلود: <strong dir="ltr">{formatBytes(result.selected.size)}</strong>
                {result.selected.mode === 'delta' && (
                  <span className="opacity-70">
                    {' '}
                    (به‌جای <span dir="ltr">{formatBytes(result.selected.full_size)}</span>)
                  </span>
                )}
              </div>

              {result.selected.mode === 'full' && result.selected.reason && (
                <p className="text-[10.5px] opacity-70">{result.selected.reason}</p>
              )}

              {result.notes && (
                <div className="pt-2 border-t border-current/10 text-[11px] whitespace-pre-wrap opacity-85">
                  {result.notes}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`p-4 rounded-lg border text-center space-y-1.5 ${
                isDark ? 'bg-[#15171a] border-[#272c35]' : 'bg-[#f3f0e7] border-[#ddd8ca]'
              }`}
            >
              <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-500 opacity-85" />
              <div className="font-semibold">
                {result?.latestVersion ? 'برنامه شما به‌روز است' : 'برای بررسی نسخه جدید دکمه زیر را بزنید'}
              </div>
              <p className="text-[11px] opacity-65">
                بررسی یکپارچگی SHA-256، ادامه دانلود (Resume) و Rollback خودکار فعال است.
              </p>
            </div>
          )}

          {progress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span>{progress.message}</span>
                <span className="font-mono" dir="ltr">
                  {progress.percent.toFixed(0)}%
                  {progress.speedBps > 0 ? ` · ${formatBytes(progress.speedBps)}/s` : ''}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/20 overflow-hidden">
                <div
                  className="h-full bg-[#c67d58] transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
                />
              </div>
            </div>
          )}

          {showLogs && (
            <div
              className={`p-2.5 rounded border max-h-40 overflow-y-auto font-mono text-[10px] space-y-0.5 ${
                isDark ? 'bg-[#111316] border-[#25282f]' : 'bg-white border-[#d6d2c6]'
              }`}
              dir="ltr"
            >
              {logs.length === 0 ? (
                <div className="opacity-50">No updater logs yet.</div>
              ) : (
                logs.map((line, i) => <div key={i}>{line}</div>)
              )}
            </div>
          )}
        </div>

        <div
          className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#e2ded4]'
          }`}
        >
          <button
            type="button"
            onClick={() => void handleToggleLogs()}
            className="text-[11px] opacity-70 hover:opacity-100 flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{showLogs ? 'مخفی کردن لاگ' : 'مشاهده لاگ'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCheck()}
              disabled={isChecking || isDownloading}
              className={`px-3 py-1.5 rounded text-xs border flex items-center gap-1.5 disabled:opacity-45 ${
                isDark
                  ? 'bg-[#22262d] hover:bg-[#2a3038] border-[#313740]'
                  : 'bg-[#e4e1d6] hover:bg-[#dad5c7] border-[#cdc8b9]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              <span>بررسی مجدد</span>
            </button>

            {prepared ? (
              <button
                type="button"
                onClick={() => void handleApply()}
                className={`px-4 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
                  isDark
                    ? 'bg-[#c67d58] hover:bg-[#b56e4a] text-[#141619]'
                    : 'bg-[#8f4b2d] hover:bg-[#7b3e23] text-white'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>نصب و راه‌اندازی مجدد</span>
              </button>
            ) : (
              result?.updateAvailable &&
              result.selected && (
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={isDownloading}
                  className={`px-4 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 ${
                    isDark
                      ? 'bg-[#c67d58] hover:bg-[#b56e4a] text-[#141619]'
                      : 'bg-[#8f4b2d] hover:bg-[#7b3e23] text-white'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isDownloading ? 'در حال دانلود...' : 'دانلود آپدیت'}</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

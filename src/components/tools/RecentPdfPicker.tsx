import React from 'react';
import { Clock, Trash2 } from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import { formatBytes } from '../../services/pdfEngine';
import type { RecentFileEntry } from '../../services/storage';

interface RecentPdfPickerProps {
  t: TranslationStrings;
  recentFiles: RecentFileEntry[];
  activeId?: string;
  onSelect: (entry: RecentFileEntry) => void;
  onDelete?: (id: string) => void;
}

export const RecentPdfPicker: React.FC<RecentPdfPickerProps> = ({
  t,
  recentFiles,
  activeId,
  onSelect,
  onDelete,
}) => {
  if (!recentFiles || recentFiles.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <Clock className="h-3.5 w-3.5 text-red-600 shrink-0" />
        <span>{t.signRecentPdfs}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
        {recentFiles.slice(0, 8).map((item) => {
          const isActive = activeId === item.id;
          return (
            <div
              key={item.id}
              className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                isActive
                  ? 'border-red-600 bg-red-50 text-red-800 dark:border-red-500 dark:bg-red-950/40 dark:text-red-200'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-red-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="min-w-0 flex-1 text-left active:scale-[0.99]"
              >
                <div className="font-semibold leading-snug break-words [overflow-wrap:anywhere]">
                  {item.name}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                  {item.tool} · {formatBytes(item.size)} · {item.pageCount} {t.pagesCount}
                </div>
              </button>
              {onDelete && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item.id);
                  }}
                  aria-label={t.remove}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

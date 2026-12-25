import { ScanLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ProductImage } from './ProductImage';
import { Badge, Button, Card, Select } from './ui';
import { ProductAnalysis } from '../types/ingredient';

interface SavedScanPickerProps {
  history: ProductAnalysis[];
  selectedId: string;
  onSelect: (id: string) => void;
  filterLabel?: string;
}

export function SavedScanPicker({
  history,
  selectedId,
  onSelect,
  filterLabel,
}: SavedScanPickerProps) {
  const { t } = useTranslation();

  if (history.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ScanLine className="h-7 w-7" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h2 className="font-display text-xl font-bold text-foreground">
            {t('suite.common.noScansTitle')}
          </h2>
          <p className="text-base text-muted-foreground">{t('suite.common.noScansDesc')}</p>
        </div>
        <Link to="/scan">
          <Button size="lg" className="min-h-[48px] px-6 text-base">
            <ScanLine className="h-5 w-5" />
            {t('suite.common.goScan')}
          </Button>
        </Link>
      </Card>
    );
  }

  const selected = history.find((item) => item.id === selectedId) || history[0];

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex-1 space-y-1.5">
          <label
            htmlFor="saved-scan-picker"
            className="block text-sm font-semibold text-foreground"
          >
            {filterLabel || t('suite.common.selectScan')}
          </label>
          <Select
            id="saved-scan-picker"
            value={selected.id}
            onChange={(e) => onSelect(e.target.value)}
            className="min-h-[48px] text-base"
          >
            {history.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {item.brand} ({(item.productCategory ?? 'food').toUpperCase()})
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {history.slice(0, 8).map((item) => {
          const active = item.id === selected.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex min-h-[56px] shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-secondary/40 text-muted-foreground hover:bg-secondary'
              }`}
            >
              <ProductImage
                src={item.imageUrl}
                alt={item.name}
                className="h-9 w-9 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0">
                <p className="max-w-[140px] truncate text-sm font-semibold text-foreground">
                  {item.name}
                </p>
                <div className="flex items-center gap-1.5">
                  <Badge tone="neutral" className="text-[11px] capitalize">
                    {item.productCategory ?? 'food'}
                  </Badge>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {item.healthScore}/100
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

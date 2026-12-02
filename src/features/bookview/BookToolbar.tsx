// bisiyata dishmaya, leharbot ahava biyisral
import type { ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { SlidersIcon } from '@/ui/icons';
import type { PrintOutput } from '@/print/printJob';
import { PrintMenu } from './PrintMenu';

export function BookToolbar({
  pairCount,
  disabled,
  onAdd,
  onDelete,
  onSettings,
  onCharacters,
  onImport,
  onPreflight,
  onPrint,
  onGenerate,
  backupSlot,
  generateChip,
}: {
  pairCount: number;
  disabled: boolean;
  onAdd: () => void;
  onDelete: () => void;
  onSettings: () => void;
  onCharacters: () => void;
  onImport?: () => void;
  onPreflight: () => void;
  onPrint: (output: PrintOutput) => void;
  onGenerate: () => void;
  backupSlot: ReactNode;
  generateChip?: ReactNode;
}) {
  return (
    <div aria-label="Book actions" className="book-toolbar">
      <PrintMenu disabled={disabled} onPrint={onPrint} />
      {backupSlot}
      <Button disabled={disabled} onClick={onGenerate} variant="secondary">
        Generate
      </Button>
      {generateChip}
      <Button disabled={disabled} onClick={onPreflight} variant="secondary">
        Pre-flight
      </Button>
      <Button disabled={disabled} onClick={onCharacters} variant="secondary">
        Characters
      </Button>
      {onImport && (
        <Button disabled={disabled} onClick={onImport} variant="secondary">
          Import pages from CSV
        </Button>
      )}
      <Button disabled={disabled} onClick={onAdd} variant="secondary">
        Add pages
      </Button>
      <Button disabled={disabled || pairCount <= 1} onClick={onDelete} variant="secondary">
        Delete pages
      </Button>
      <Button
        aria-label="Book settings"
        disabled={disabled}
        onClick={onSettings}
        variant="secondary"
      >
        <SlidersIcon /> Book settings
      </Button>
    </div>
  );
}

// bisiyata dishmaya, leharbot ahava biyisral
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/ui/Button';
import type { PrintOutput } from '@/print/printJob';

const OPTIONS: { output: PrintOutput; label: string }[] = [
  { output: 'book', label: 'Print book' },
  { output: 'bookA4', label: 'Print book with cover (A4 PDF)' },
  { output: 'colouring', label: 'Print colouring book' },
  { output: 'colouringA4', label: 'Print colouring book with cover (A4 PDF)' },
  { output: 'cover', label: 'Print cover' },
];

export function PrintMenu({
  disabled,
  onPrint,
}: {
  disabled: boolean;
  onPrint: (output: PrintOutput) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="book-menu" ref={menuRef}>
      <Button
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        variant="secondary"
      >
        Print ▾
      </Button>
      {open && (
        <div
          aria-label="Print options"
          className="book-menu__panel"
          role="menu"
          style={{ insetInlineStart: 0, insetInlineEnd: 'auto', whiteSpace: 'nowrap' }}
        >
          {OPTIONS.map(({ output, label }) => (
            <button
              key={output}
              onClick={() => {
                setOpen(false);
                onPrint(output);
              }}
              role="menuitem"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

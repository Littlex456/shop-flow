import { useEffect, useRef } from 'react';

interface UseUsbScannerOptions {
  enabled?: boolean;
  onScan: (barcode: string) => void;
}

/**
 * Detects rapid keystrokes from a keyboard-wedge USB/Bluetooth barcode scanner
 * terminated by Enter, while ignoring normal human typing inside inputs.
 */
export function useUsbScanner({ enabled = true, onScan }: UseUsbScannerOptions): void {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isScannerInput = target?.getAttribute('data-scanner-input') === 'true';
      const isEditable =
        target &&
        !isScannerInput &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Inside normal inputs, only capture if keystrokes arrive at machine scanner speed (<45ms)
      const now = Date.now();
      const delta = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      if (e.key === 'Enter') {
        const code = bufferRef.current.trim();
        bufferRef.current = '';
        if (code.length >= 4) {
          if (isEditable && delta > 60) return;
          e.preventDefault();
          onScanRef.current(code);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (delta > 65) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled]);
}

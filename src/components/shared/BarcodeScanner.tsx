import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Camera, CameraOff, Keyboard, RefreshCw, ScanBarcode, SwitchCamera } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { playScanBeep } from '@/src/lib/utils';

interface BarcodeScannerProps {
  onScan: (code: string) => void;
  continuous?: boolean;
  autoFocusInput?: boolean;
  soundEnabled?: boolean;
  placeholder?: string;
  submitLabel?: string;
  compact?: boolean;
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({
  onScan,
  continuous = true,
  autoFocusInput = true,
  soundEnabled = true,
  placeholder = 'Scan barcode or type code and press Enter...',
  submitLabel = 'Lookup',
  compact = false,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [flashActive, setFlashActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (autoFocusInput && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocusInput]);

  const stopCamera = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      controlsRef.current = null;
    }
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  }, []);

  const triggerScan = useCallback(
    (rawCode: string, fromCamera: boolean) => {
      const code = rawCode.trim();
      if (!code) return;

      const now = Date.now();
      if (
        fromCamera &&
        lastScanRef.current.code === code &&
        now - lastScanRef.current.time < 1700
      ) {
        return;
      }

      lastScanRef.current = { code, time: now };
      setLastScanned(code);
      setFlashActive(true);
      setTimeout(() => setFlashActive(false), 320);

      if (soundEnabled) {
        playScanBeep(true);
      }

      onScanRef.current(code);

      if (fromCamera && !continuous) {
        stopCamera();
        setCameraOpen(false);
      }
    },
    [continuous, soundEnabled, stopCamera]
  );

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      setCameraError(null);
      try {
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
          BarcodeFormat.CODABAR,
          BarcodeFormat.QR_CODE,
          BarcodeFormat.DATA_MATRIX,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints);
        const videoDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (cancelled) return;

        setDevices(videoDevices);
        let activeId = selectedDeviceId;
        if (!activeId && videoDevices.length > 0) {
          const backCam = videoDevices.find((d) => /back|rear|environment/i.test(d.label));
          activeId = (backCam || videoDevices[0]).deviceId;
          setSelectedDeviceId(activeId);
        }

        if (!videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          activeId || undefined,
          videoRef.current,
          (result) => {
            if (result && !cancelled) {
              triggerScan(result.getText(), true);
            }
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to access camera. Check browser permissions or use USB/manual entry.';
        setCameraError(msg);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraOpen, selectedDeviceId, stopCamera, triggerScan]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    triggerScan(manualCode, false);
    setManualCode('');
  };

  const handleSwitchCamera = () => {
    if (devices.length <= 1) return;
    const currentIndex = devices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextDevice = devices[(currentIndex + 1) % devices.length];
    stopCamera();
    setSelectedDeviceId(nextDevice.deviceId);
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleManualSubmit} className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[210px]">
          <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-600 dark:text-violet-400" />
          <Input
            ref={inputRef}
            data-scanner-input="true"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={placeholder}
            className="pl-9 font-mono"
            autoComplete="off"
          />
        </div>
        <Button type="submit" variant="secondary" size={compact ? 'sm' : 'default'}>
          <Keyboard className="h-4 w-4" />
          <span>{submitLabel}</span>
        </Button>
        <Button
          type="button"
          variant={cameraOpen ? 'destructive' : 'default'}
          size={compact ? 'sm' : 'default'}
          onClick={() => setCameraOpen((prev) => !prev)}
        >
          {cameraOpen ? (
            <>
              <CameraOff className="h-4 w-4" />
              <span>Stop Camera</span>
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" />
              <span>Scan Camera</span>
            </>
          )}
        </Button>
      </form>

      {cameraOpen && (
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-zinc-950 dark:border-zinc-800">
          <div className="relative aspect-video max-h-[280px] w-full overflow-hidden">
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              muted
              playsInline
            />
            {/* Scanning reticle guide */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`h-36 w-64 rounded-xl border-2 transition-colors ${
                  flashActive
                    ? 'border-emerald-400 bg-emerald-400/15'
                    : 'border-violet-400/90 bg-transparent'
                }`}
              >
                <div className="h-0.5 w-full bg-violet-400/70 mt-[70px]" />
              </div>
            </div>

            {devices.length > 1 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleSwitchCamera}
                className="absolute right-3 top-3 bg-black/60 text-white hover:bg-black/80 border-0"
              >
                <SwitchCamera className="h-4 w-4" />
                Switch
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
            <span>
              Align barcode or QR code inside the frame (EAN-13, UPC, Code 128, QR)
            </span>
            {lastScanned && (
              <span className="font-mono text-emerald-400 shrink-0">
                Last: {lastScanned}
              </span>
            )}
          </div>

          {cameraError && (
            <div className="flex items-center justify-between gap-2 bg-rose-950/90 px-3 py-2 text-xs text-rose-200">
              <span>{cameraError}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-rose-100 hover:bg-rose-900"
                onClick={() => {
                  setCameraOpen(false);
                  setTimeout(() => setCameraOpen(true), 100);
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

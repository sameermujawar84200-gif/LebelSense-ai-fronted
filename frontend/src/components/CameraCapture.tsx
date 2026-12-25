import {
  Aperture,
  Bug,
  Camera,
  CameraOff,
  Flashlight,
  Focus,
  Radio,
  RefreshCw,
  Square,
} from 'lucide-react';
import { MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { detectCameraFrame } from '../services/apiClient';
import { VisionFrameDetection } from '../types/ingredient';
import { compressImageToJpeg } from '../utils/imageCompression';
import { getGuidanceStatusKey } from '../utils/scanSession';
import { Button } from './ui';

interface CameraCaptureProps {
  onCapture: (dataUrl: string, detection?: VisionFrameDetection) => void;
  enableSmartScan?: boolean;
  keepStreamOnCapture?: boolean;
  autoStart?: boolean;
  onLiveDetection?: (detection: VisionFrameDetection, previewDataUrl: string) => void;
}

export function CameraCapture({
  onCapture,
  enableSmartScan = true,
  keepStreamOnCapture = false,
  autoStart = false,
  onLiveDetection,
}: CameraCaptureProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inFlightRef = useRef(false);
  const liveErrorCountRef = useRef(0);
  const autoStartedRef = useRef(false);

  const [active, setActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [liveScan, setLiveScan] = useState(false);
  const [isDetectingFrame, setIsDetectingFrame] = useState(false);
  const [lastDetection, setLastDetection] = useState<VisionFrameDetection | null>(null);
  const [focusRing, setFocusRing] = useState<{ x: number; y: number; key: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    setLiveScan(false);
    setTorchOn(false);
    setTorchSupported(false);
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user' = facingMode) => {
      setErrorMsg(null);
      setNoticeMsg(null);
      liveErrorCountRef.current = 0;

      const isLocalhost =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalhost) {
        setErrorMsg(t('qaErrors.cameraInsecure'));
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg(t('scan.cameraFallbackDesc'));
        return;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          try {
            const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
              torch?: boolean;
            };
            setTorchSupported(Boolean(caps?.torch));
          } catch {
            setTorchSupported(false);
          }
        } else {
          setTorchSupported(false);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setActive(true);
      } catch (err) {
        console.error('[LabelSense Camera] Failed to start stream:', err);
        const name =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name || '')
            : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMsg(t('systemCheck.cameraDenied'));
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMsg(t('qaErrors.cameraNotFound'));
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setErrorMsg(t('qaErrors.cameraInUse'));
        } else if (name === 'OverconstrainedError') {
          setErrorMsg(t('qaErrors.cameraOverconstrained'));
        } else if (name === 'SecurityError') {
          setErrorMsg(t('qaErrors.cameraInsecure'));
        } else {
          setErrorMsg(t('scan.cameraFallbackDesc'));
        }
        setActive(false);
      }
    },
    [facingMode, t]
  );

  useEffect(() => {
    if (autoStart && !autoStartedRef.current) {
      autoStartedRef.current = true;
      void startCamera(facingMode);
    }
    return () => {
      stopCamera();
    };
  }, [autoStart, facingMode, startCamera, stopCamera]);

  const grabCompressedFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !active || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }
    const width = video.videoWidth;
    const height = video.videoHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    return compressImageToJpeg(rawDataUrl, 1600, 0.85);
  }, [active]);

  // 1.5s Live Scan Polling (pauses automatically when offline or after repeated failures)
  useEffect(() => {
    if (!active || !liveScan || !enableSmartScan) return;

    let cancelled = false;
    liveErrorCountRef.current = 0;

    const runTick = async () => {
      if (cancelled || inFlightRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setLiveScan(false);
        setNoticeMsg(t('qaErrors.cameraLivePausedOffline'));
        return;
      }
      inFlightRef.current = true;
      setIsDetectingFrame(true);
      try {
        const compressed = await grabCompressedFrame();
        if (!compressed || cancelled) return;
        const detection = await detectCameraFrame(compressed.base64, compressed.mimeType, 'live');
        if (!cancelled) {
          liveErrorCountRef.current = 0;
          setNoticeMsg(null);
          setLastDetection(detection);
          onLiveDetection?.(detection, compressed.previewDataUrl);
        }
      } catch (err) {
        console.error('[LabelSense LiveScan] Tick error:', err);
        liveErrorCountRef.current += 1;
        if (!cancelled && liveErrorCountRef.current >= 2) {
          setLiveScan(false);
          setNoticeMsg(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? t('qaErrors.cameraLivePausedOffline')
              : t('qaErrors.cameraLivePausedErrors')
          );
        }
      } finally {
        inFlightRef.current = false;
        if (!cancelled) {
          setIsDetectingFrame(false);
        }
      }
    };

    void runTick();
    const timer = window.setInterval(() => {
      void runTick();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active, liveScan, enableSmartScan, grabCompressedFrame, onLiveDetection, t]);

  const handleToggleCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (active) {
      void startCamera(next);
    }
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch (err) {
      console.error('[LabelSense Camera] Torch constraint failed:', err);
      setNoticeMsg(t('qaErrors.cameraTorchUnavailable'));
    }
  };

  const handleTapToFocus = async (e: MouseEvent<HTMLDivElement>) => {
    if (!active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setFocusRing({ x, y, key: Date.now() });

    const track = streamRef.current?.getVideoTracks()[0];
    if (track && typeof track.applyConstraints === 'function') {
      try {
        await track.applyConstraints({
          advanced: [{ focusMode: 'single-shot' } as MediaTrackConstraintSet],
        });
      } catch {
        // Focus mode constraints are optional per browser
      }
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || !active) return;
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setNoticeMsg(t('qaErrors.cameraNotReady'));
      return;
    }
    setNoticeMsg(null);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const currentDetection = lastDetection ?? undefined;
    if (!keepStreamOnCapture) {
      stopCamera();
    }
    onCapture(dataUrl, currentDetection);
  };

  const statusInfo = lastDetection ? getGuidanceStatusKey(lastDetection) : null;

  return (
    <div className="space-y-4">
      <div
        onClick={handleTapToFocus}
        className="relative aspect-[16/10] w-full cursor-crosshair overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-border"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-cover ${active ? 'block' : 'hidden'}`}
        />

        {/* Framing guide overlay with corner brackets & laser line */}
        {active && (
          <div className="pointer-events-none absolute inset-4 sm:inset-6">
            <div className="relative h-full w-full rounded-xl border border-[#E07A5F]/45">
              <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-[#E07A5F]" />
              <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-[#E07A5F]" />
              <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-[#E07A5F]" />
              <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-[#E07A5F]" />
              <div className="animate-laser-sweep h-0.5 w-full bg-primary shadow-[0_0_12px_hsl(160_84%_39%)]" />
            </div>
          </div>
        )}

        {/* Tap-to-focus visual reticle */}
        {active && focusRing && (
          <div
            key={focusRing.key}
            style={{ left: `${focusRing.x}%`, top: `${focusRing.y}%` }}
            className="pointer-events-none absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.8)] animate-ping"
          />
        )}

        {/* Live Status Chip */}
        {active && enableSmartScan && (
          <div
            aria-live="polite"
            data-testid="camera-live-status-chip"
            className="pointer-events-none absolute inset-x-3 top-3 flex justify-center"
          >
            <div
              className={`inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md ${
                statusInfo?.tone === 'amber'
                  ? 'border-amber-400/70 bg-amber-950/80 text-amber-100'
                  : statusInfo?.tone === 'emerald'
                    ? 'border-[#E07A5F]/70 bg-emerald-950/85 text-emerald-100'
                    : 'border-slate-500/50 bg-slate-900/80 text-slate-100'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isDetectingFrame
                    ? 'animate-pulse bg-emerald-400'
                    : statusInfo?.tone === 'amber'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
              />
              <span className="truncate">
                {statusInfo
                  ? statusInfo.vars
                    ? t(statusInfo.key, statusInfo.vars)
                    : t(statusInfo.key)
                  : isDetectingFrame
                    ? t('smartScan.detectingStatus')
                    : t('smartScan.statusUnclear')}
              </span>
            </div>
          </div>
        )}

        {/* Tap-to-focus bottom hint */}
        {active && (
          <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-sm">
              <Focus className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              <span>{t('smartScan.tapToFocusHint')}</span>
            </span>
          </div>
        )}

        {!active && (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center text-slate-200">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-950/60">
              <CameraOff className="h-6 w-6 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-sm font-semibold">{t('scan.cameraFallbackTitle')}</p>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              {errorMsg ?? t('scan.cameraFallbackDesc')}
            </p>
          </div>
        )}
      </div>

      {/* Friendly Camera Notice (torch/live-scan pause/warming up) */}
      {noticeMsg && (
        <div
          role="status"
          aria-live="polite"
          data-testid="camera-notice-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FEEFC3] bg-[#FEF7E0] px-3.5 py-2.5 text-xs font-medium text-[#B06000]"
        >
          <span>{noticeMsg}</span>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold underline hover:no-underline"
          >
            {t('explainer.closeLabel')}
          </button>
        </div>
      )}

      {/* Camera Action Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        {!active ? (
          <Button
            variant="primary"
            size="md"
            onClick={() => void startCamera(facingMode)}
            data-testid="camera-start-btn"
          >
            <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('scan.cameraStart')}</span>
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              size="md"
              onClick={() => void handleCaptureFrame()}
              data-testid="camera-capture-btn"
            >
              <Aperture className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('smartScan.captureFrameBtn')}</span>
            </Button>

            {enableSmartScan && (
              <Button
                type="button"
                variant={liveScan ? 'outline' : 'secondary'}
                size="md"
                onClick={() => setLiveScan((prev) => !prev)}
                aria-pressed={liveScan}
                data-testid="camera-livescan-btn"
              >
                <Radio
                  className={`h-4 w-4 ${liveScan ? 'animate-pulse text-primary' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  {liveScan ? t('smartScan.liveScanOn') : t('smartScan.liveScanToggle')}
                </span>
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleToggleCamera}
              data-testid="camera-flip-btn"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('smartScan.flipCameraBtn')}</span>
            </Button>

            {torchSupported && (
              <Button
                type="button"
                variant={torchOn ? 'outline' : 'secondary'}
                size="md"
                onClick={() => void handleToggleTorch()}
                aria-pressed={torchOn}
                data-testid="camera-torch-btn"
              >
                <Flashlight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t('smartScan.torchBtn')}</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="md"
              onClick={stopCamera}
              data-testid="camera-stop-btn"
            >
              <Square className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('scan.cameraStop')}</span>
            </Button>
          </>
        )}
      </div>

      {/* Development-Only Last Frame Debug Panel */}
      {import.meta.env.DEV && enableSmartScan && lastDetection && (
        <details
          open
          data-testid="dev-vision-debug"
          className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs text-slate-700 dark:border-border dark:bg-slate-900/70 dark:text-slate-300"
        >
          <summary className="flex cursor-pointer items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <Bug className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{t('smartScan.devDebugTitle')}</span>
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] sm:grid-cols-4">
            <span>side: {lastDetection.side}</span>
            <span>confidence: {lastDetection.confidence}%</span>
            <span>quality: {lastDetection.qualityIssue}</span>
            <span>lang: {lastDetection.language}</span>
            <span className="col-span-2 truncate">
              product: {lastDetection.brand} · {lastDetection.productName}
            </span>
            <span className="col-span-2 truncate">
              barcode: {lastDetection.barcodeNumber || 'none'}
            </span>
          </div>
          {lastDetection.ingredientsText && (
            <p className="mt-1.5 line-clamp-2 rounded-lg bg-white/80 p-2 font-mono text-[11px] text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
              text: {lastDetection.ingredientsText}
            </p>
          )}
        </details>
      )}
    </div>
  );
}

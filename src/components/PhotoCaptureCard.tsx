"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CAPTURE_COPY } from "@/content/copy";
import { captureVideoFrameToMemoryPhoto, processFileToMemoryPhoto } from "@/lib/image";
import type { CapturedPhoto, PhotoAngle } from "@/lib/types";

interface PhotoCaptureCardProps {
  angle: PhotoAngle;
  title: string;
  hint: string;
  photo: CapturedPhoto | null;
  /** Increment to force-stop any open camera stream immediately (e.g. on Delete my photos). */
  resetToken?: number;
  onCapture: (photo: CapturedPhoto) => void;
}

export function PhotoCaptureCard({
  angle,
  title,
  hint,
  photo,
  resetToken = 0,
  onCapture,
}: PhotoCaptureCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const cameraRequestIdRef = useRef(0);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCameraTracks = useCallback(() => {
    cameraRequestIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopCameraTracks();
    if (mountedRef.current) {
      setCameraOpen(false);
      setStartingCamera(false);
    }
  }, [stopCameraTracks]);

  // Ensure tracks always stop on unmount, tab hide, or page navigation.
  useEffect(() => {
    mountedRef.current = true;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopCamera();
      }
    };
    const handlePageHide = () => {
      stopCameraTracks();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      stopCameraTracks();
    };
  }, [stopCamera, stopCameraTracks]);

  // Immediately stop any active camera stream when parent signals photo deletion/reset.
  useEffect(() => {
    if (resetToken === 0) return;
    stopCamera();
  }, [resetToken, stopCamera]);

  async function handleOpenCamera() {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError(CAPTURE_COPY.cameraUnavailable);
      return;
    }

    stopCameraTracks();
    const requestId = ++cameraRequestIdRef.current;
    setStartingCamera(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      // If unmounted, deleted, or superseded while permission dialog was open, release immediately.
      if (!mountedRef.current || requestId !== cameraRequestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      setCameraOpen(true);
      setStartingCamera(false);

      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current === stream) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {
            // Autoplay interruption is handled gracefully by user interaction.
          });
        }
      });
    } catch {
      if (mountedRef.current && requestId === cameraRequestIdRef.current) {
        setStartingCamera(false);
        setCameraOpen(false);
        setError(CAPTURE_COPY.cameraUnavailable);
      }
    }
  }

  function handleTakeShot() {
    if (!videoRef.current) return;
    setError(null);
    setBusy(true);
    try {
      const captured = captureVideoFrameToMemoryPhoto(videoRef.current, angle);
      onCapture(captured);
      stopCamera();
    } catch {
      setError(CAPTURE_COPY.processingError);
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setBusy(true);
    try {
      const captured = await processFileToMemoryPhoto(file, angle);
      if (mountedRef.current) {
        onCapture(captured);
      }
      stopCamera();
    } catch {
      if (mountedRef.current) {
        setError(CAPTURE_COPY.processingError);
      }
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  const fileInputId = `photo-upload-${angle}`;

  return (
    <section
      aria-labelledby={`capture-heading-${angle}`}
      className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xs"
    >
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id={`capture-heading-${angle}`}
            className="text-base font-semibold tracking-tight text-ink"
          >
            {title}
          </h2>
          {photo && (
            <span className="shrink-0 rounded-full border border-accent/25 bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
              {CAPTURE_COPY.croppedBadge}
            </span>
          )}
        </div>
        <p className="text-xs leading-relaxed text-pretty text-ink-muted">{hint}</p>
      </div>

      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-dashed border-line-strong bg-paper">
        {cameraOpen ? (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full -scale-x-100 object-cover"
            />
            <FramingOverlay angle={angle} />
            <p className="pointer-events-none absolute inset-x-2 bottom-2 rounded-lg bg-ink/75 px-2.5 py-1 text-center text-[10px] font-medium text-white">
              {CAPTURE_COPY.retakeCameraHint}
            </p>
          </>
        ) : photo ? (
          <>
            <img
              src={photo.dataUrl}
              alt={`${title} cropped on device`}
              className="h-full w-full object-cover"
            />
            <FramingOverlay angle={angle} subtle />
          </>
        ) : (
          <div className="relative flex h-full w-full flex-col items-center justify-center p-4 text-center">
            <FramingOverlay angle={angle} />
            <p className="relative z-10 mt-auto rounded-full bg-surface/95 px-3 py-1 text-xs font-medium text-ink-muted shadow-xs">
              {angle === "front" ? "Center face in oval" : "Turn head 45° inside oval"}
            </p>
          </div>
        )}
      </div>

      {busy && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-lg border border-line bg-paper px-3 py-2 text-xs font-medium text-ink-muted"
        >
          {CAPTURE_COPY.processingPhoto}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn-ink"
        >
          {error}
        </p>
      )}

      <input
        ref={inputRef}
        id={fileInputId}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
      />

      {cameraOpen ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleTakeShot}
            disabled={busy}
            className="min-h-[44px] rounded-xl bg-accent px-3 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {CAPTURE_COPY.captureShot}
          </button>
          <button
            type="button"
            onClick={stopCamera}
            className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {CAPTURE_COPY.cancelCamera}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleOpenCamera()}
            disabled={busy || startingCamera}
            className="min-h-[44px] rounded-xl bg-accent px-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {startingCamera ? CAPTURE_COPY.openingCamera : CAPTURE_COPY.openCamera}
          </button>
          <label
            htmlFor={fileInputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface px-2.5 text-center text-sm font-medium text-ink transition hover:bg-paper focus-within:ring-2 focus-within:ring-accent"
          >
            {photo ? CAPTURE_COPY.replacePhoto : CAPTURE_COPY.uploadFallback}
          </label>
        </div>
      )}
    </section>
  );
}

function FramingOverlay({
  angle,
  subtle = false,
}: {
  angle: PhotoAngle;
  subtle?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 300 400"
      className={`pointer-events-none absolute inset-0 h-full w-full ${
        subtle ? "opacity-35" : "opacity-80"
      }`}
    >
      <ellipse
        cx={angle === "front" ? "150" : "158"}
        cy="176"
        rx={angle === "front" ? "92" : "86"}
        ry="120"
        fill="none"
        stroke={subtle ? "#ffffff" : "#1b4332"}
        strokeWidth="2.5"
        strokeDasharray="7 6"
      />
      <path
        d={
          angle === "front" ? "M 88 228 Q 150 302 212 228" : "M 92 232 Q 160 302 218 214"
        }
        fill="none"
        stroke={subtle ? "#ffffff" : "#1b4332"}
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      {angle === "side" && (
        <path
          d="M 186 150 L 210 150 M 202 142 L 210 150 L 202 158"
          fill="none"
          stroke={subtle ? "#ffffff" : "#1b4332"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

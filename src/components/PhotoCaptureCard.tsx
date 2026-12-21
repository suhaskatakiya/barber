"use client";

import { useEffect, useRef, useState } from "react";
import { CAPTURE_COPY } from "@/content/copy";
import { captureVideoFrameToMemoryPhoto, processFileToMemoryPhoto } from "@/lib/image";
import type { CapturedPhoto, PhotoAngle } from "@/lib/types";

interface PhotoCaptureCardProps {
  angle: PhotoAngle;
  title: string;
  hint: string;
  photo: CapturedPhoto | null;
  onCapture: (photo: CapturedPhoto) => void;
}

export function PhotoCaptureCard({
  angle,
  title,
  hint,
  photo,
  onCapture,
}: PhotoCaptureCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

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

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setError(CAPTURE_COPY.cameraUnavailable);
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
      setBusy(false);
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
      onCapture(captured);
      stopCamera();
    } catch {
      setError(CAPTURE_COPY.processingError);
    } finally {
      setBusy(false);
    }
  }

  const fileInputId = `photo-upload-${angle}`;

  return (
    <section
      aria-labelledby={`capture-heading-${angle}`}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2
            id={`capture-heading-${angle}`}
            className="text-base font-semibold tracking-tight text-ink"
          >
            {title}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{hint}</p>
        </div>
        {photo && (
          <span className="shrink-0 rounded-full border border-accent/25 bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
            {CAPTURE_COPY.croppedBadge}
          </span>
        )}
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
            <p className="relative z-10 mt-auto rounded-full bg-surface/90 px-3 py-1 text-xs font-medium text-ink-muted shadow-xs">
              {angle === "front" ? "Center face in oval" : "Turn head 45° inside oval"}
            </p>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn-ink"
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
            className="min-h-[44px] rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {CAPTURE_COPY.captureShot}
          </button>
          <button
            type="button"
            onClick={stopCamera}
            className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper"
          >
            {CAPTURE_COPY.cancelCamera}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleOpenCamera}
            disabled={busy}
            className="min-h-[44px] rounded-xl bg-accent px-3 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {CAPTURE_COPY.openCamera}
          </button>
          <label
            htmlFor={fileInputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface px-3 text-sm font-medium text-ink transition hover:bg-paper focus-within:ring-2 focus-within:ring-accent"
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

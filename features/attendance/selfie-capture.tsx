'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '../../components/button';
import { ApiError } from '../../lib/api/http';

const MAX_SELFIE_BYTES = 2 * 1024 * 1024;
type CameraMessage = 'cameraInsecureContext' | 'cameraUnavailable' | 'cameraDenied' | 'cameraNotReady' | 'selfieTooLarge' | 'selfieUploadError' | 'selfieStorageUnavailable' | 'selfiePermissionDenied' | 'selfieUploadConnectionError';

export function selfieErrorMessage(error: unknown): CameraMessage {
  if (error instanceof ApiError) {
    if (error.status === 503 || error.problem?.type?.endsWith(':selfie-storage-unavailable')) return 'selfieStorageUnavailable';
    if (error.status === 403 || error.problem?.type?.endsWith(':permission-denied')) return 'selfiePermissionDenied';
  }
  if (error instanceof TypeError) return 'selfieUploadConnectionError';
  return 'selfieUploadError';
}

export function SelfieCapture({ onCapture, onCancel }: { onCapture: (image: Blob) => Promise<void>; onCancel: () => void }) {
  const t = useTranslations('Today');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<CameraMessage | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (stream && video) video.srcObject = stream;
    return () => {
      if (video) video.srcObject = null;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  async function openCamera() {
    setStarting(true);
    setError(null);
    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) throw new Error('camera-insecure-context');
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera-unsupported');
      setStream(await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } } }));
    } catch (cause) {
      const name = cause instanceof Error ? cause.name : '';
      setError(cause instanceof Error && cause.message === 'camera-insecure-context'
        ? 'cameraInsecureContext'
        : cause instanceof Error && cause.message === 'camera-unsupported'
          ? 'cameraUnavailable'
          : name === 'NotAllowedError' || name === 'SecurityError' ? 'cameraDenied' : 'cameraUnavailable');
    } finally {
      setStarting(false);
    }
  }

  async function capture() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('cameraNotReady');
      return;
    }
    setCapturing(true);
    setError(null);
    try {
      const scale = Math.min(1, 1280 / video.videoWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('canvas-unavailable');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('image-encode-failed')), 'image/jpeg', 0.82);
      });
      if (image.size > MAX_SELFIE_BYTES) {
        setError('selfieTooLarge');
        return;
      }
      await onCapture(image);
    } catch (cause) {
      setError(selfieErrorMessage(cause));
    } finally {
      setCapturing(false);
    }
  }

  return (
    <section aria-labelledby="selfie-capture-title" className="mt-4 border-y border-rule bg-surface py-4">
      <h2 id="selfie-capture-title" className="section-title">{t('selfiePromptTitle')}</h2>
      <p className="mt-2 text-sm leading-6 text-ink-muted">{t('selfiePromptBody')}</p>
      {stream
        ? <video ref={videoRef} autoPlay playsInline muted aria-label={t('cameraPreview')} onLoadedMetadata={() => setCameraReady(true)} className="mt-4 aspect-video w-full max-w-lg bg-navigation object-cover" />
        : <Button variant="primary" pending={starting} onClick={() => void openCamera()} className="mt-4">{starting ? t('openingCamera') : t('openCamera')}</Button>}
      {stream && <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" pending={capturing} disabled={!cameraReady} onClick={() => void capture()}>{capturing ? t('uploadingSelfie') : t('captureSelfie')}</Button>
        <Button onClick={onCancel} disabled={capturing}>{t('cancelCamera')}</Button>
      </div>}
      {error && <p role="alert" className="mt-3 text-sm text-flagged">{t(error)}</p>}
      {!stream && !starting && <Button onClick={onCancel} className="mt-2">{t('cancelCamera')}</Button>}
    </section>
  );
}

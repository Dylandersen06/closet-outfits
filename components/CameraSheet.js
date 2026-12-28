'use client';

import { useEffect, useRef, useState } from 'react';
import { feel } from '../lib/feel';

// Full-screen camera that keeps going: every tap of the shutter adds a photo,
// and the app processes them in the background while you keep shooting.
export default function CameraSheet({ onShot, onPickFiles, onClose, working }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const [ready, setReady] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        v.srcObject = stream;
        await v.play();
        setReady(true);
      } catch {
        setError('The camera didn’t open. Allow camera access, or pick photos from your library instead.');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function shoot() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    feel('shutter');
    setFlash(true);
    setTimeout(() => setFlash(false), 90);
    setCount((n) => n + 1);
    // grab the frame as a bitmap (fast); turning it into a photo file happens later, off the shutter
    const grab = window.createImageBitmap ? createImageBitmap(v) : Promise.reject();
    grab
      .then((bmp) => onShot(bmp))
      .catch(() => {
        const c = document.createElement('canvas');
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        c.toBlob((blob) => blob && onShot(new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.9);
      });
  }

  return (
    <div className="camera" role="dialog" aria-modal="true" aria-label="Camera">
      <div className="cameraTop">
        <button className="camText" onClick={onClose}>Done</button>
        <span className="camCount" aria-live="polite">
          {count ? `${count} taken` : 'Snap each piece, or a few laid out together'}
          {working > 0 ? ` · sorting ${working}…` : ''}
        </span>
        <button className="camText" onClick={() => fileRef.current?.click()}>Library</button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            e.target.value = '';
            if (files.length) {
              onPickFiles(files);
              setCount((n) => n + files.length);
            }
          }}
        />
      </div>

      <div className="viewfinder">
        <video ref={videoRef} playsInline muted aria-label="Camera preview" />
        {flash && <div className="flash" aria-hidden="true" />}
        {!ready && !error && <p className="camHint">Opening camera…</p>}
        {error && (
          <div className="camError">
            <p>{error}</p>
            <button className="btn primary" onClick={() => fileRef.current?.click()}>Choose photos</button>
          </div>
        )}
        <div className="frameGuide" aria-hidden="true" />
      </div>

      <div className="cameraBottom">
        <button className="shutter" onClick={shoot} disabled={!ready} aria-label="Take photo">
          <span />
        </button>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef } from "react";
import { base64ToInt16, resampleFloat32 } from "@/lib/om/pcm";

// Plays 24kHz Int16 PCM chunks via Web Audio with a small queue for
// gapless playback. Implements barge-in: on "om:interrupt" event,
// immediately stops all queued sources and flushes the queue.
export function useAudioPlayer() {
  const ctxRef = useRef<AudioContext | null>(null);
  const queueRef = useRef<AudioBufferSourceNode[]>([]);
  const nextStartRef = useRef(0);

  const ensureCtx = useCallback((): AudioContext => {
    if (!ctxRef.current || ctxRef.current.state === "closed") {
      ctxRef.current = new AudioContext({ sampleRate: 48000 });
    }
    if (ctxRef.current.state === "suspended") ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const flushQueue = useCallback(() => {
    for (const s of queueRef.current) {
      try { s.stop(); } catch {}
    }
    queueRef.current = [];
    nextStartRef.current = 0;
  }, []);

  const playChunk = useCallback((b64: string) => {
    try {
      const ctx = ensureCtx();
      const i16 = base64ToInt16(b64);
      const f32 = new Float32Array(i16.length);
      for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;
      // resample 24k → ctx rate
      const r = resampleFloat32(f32, 24000, ctx.sampleRate);
      const buf = ctx.createBuffer(1, r.length, ctx.sampleRate);
      buf.copyToChannel(r, 0);

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);

      const now = ctx.currentTime;
      const start = Math.max(now, nextStartRef.current);
      src.start(start);
      nextStartRef.current = start + buf.duration;
      queueRef.current.push(src);

      src.onended = () => {
        queueRef.current = queueRef.current.filter((s) => s !== src);
      };
    } catch {
      // ignore decode errors in demo mode
    }
  }, [ensureCtx]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onAudio = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      playChunk(detail);
    };
    const onInterrupt = () => {
      flushQueue();
    };

    window.addEventListener("om:audio", onAudio as EventListener);
    window.addEventListener("om:interrupt", onInterrupt);
    return () => {
      window.removeEventListener("om:audio", onAudio as EventListener);
      window.removeEventListener("om:interrupt", onInterrupt);
      flushQueue();
      ctxRef.current?.close();
    };
  }, [playChunk, flushQueue]);

  return { flush: flushQueue, playChunk };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { float32ToInt16, int16ToBase64, resampleFloat32, rmsFloat32 } from "@/lib/om/pcm";
import { useAgent } from "@/lib/om/store";

interface Options {
  onChunk?: (pcm16Base64: string, level: number) => void;
  enabled?: boolean;
}

// Captures mic → AudioWorklet → resamples to 16k → Int16 → base64 → callback.
// Also pushes mic level to the agent store for the orb waveform.
export function useAudioRecorder({ onChunk, enabled = false }: Options) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const agent = useAgent();

  const start = useCallback(async () => {
    if (active) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const ctx = new AudioContext({ sampleRate: 48000 });
      ctxRef.current = ctx;
      await ctx.audioWorklet.addModule("/worklets/pcm-recorder.js");

      const source = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, "pcm-recorder", {
        numberOfInputs: 1,
        numberOfOutputs: 0,
        channelCount: 1,
      });
      nodeRef.current = node;

      node.port.onmessage = (ev: MessageEvent<Float32Array>) => {
        const frame = ev.data;
        // resample native (48k) → 16k
        const r = resampleFloat32(frame, ctx.sampleRate, 16000);
        const i16 = float32ToInt16(r);
        const b64 = int16ToBase64(i16);
        const level = Math.min(1, rmsFloat32(frame) * 6);
        agent.setMicLevel(level);
        onChunk?.(b64, level);
      };

      source.connect(node);
      // node has no outputs — do NOT connect to destination
      await ctx.resume();
      setActive(true);
      agent.setPhase("listening");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "mic error";
      setError(msg);
      // Fallback: keep UI usable; the demo agent will still respond to text
      setActive(false);
    }
  }, [active, onChunk, agent]);

  const stop = useCallback(() => {
    if (!active) return;
    try {
      nodeRef.current?.port.close();
      nodeRef.current?.disconnect();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      ctxRef.current?.close();
    } catch {}
    nodeRef.current = null;
    streamRef.current = null;
    ctxRef.current = null;
    setActive(false);
    agent.setMicLevel(0);
  }, [active, agent]);

  // If `enabled` flips to false while recording, stop.
  // Done as a ref-guarded effect to avoid cascading setState.
  const enabledRef = useRef(enabled);
  useEffect(() => {
    const prev = enabledRef.current;
    enabledRef.current = enabled;
    if (prev && !enabled && active) {
      // Defer to next tick to avoid setState-in-effect warning
      const id = setTimeout(() => stop(), 0);
      return () => clearTimeout(id);
    }
  }, [enabled, active, stop]);

  useEffect(() => () => stop(), [stop]);

  return { active, error, start, stop };
}

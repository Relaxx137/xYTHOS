"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import { useAgent } from "@/lib/om/store";
import type { ClientToRelay, RelayToClient } from "@/lib/om/types";

// One shared socket for the whole harness
let sharedSocket: Socket | null = null;

function getSocket(): Socket {
  if (sharedSocket) return sharedSocket;
  const isLocalhostDirect =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1") &&
    !window.location.search.includes("XTransformPort");

  const url = isLocalhostDirect ? "http://localhost:3003" : "/";
  const opts = {
    transports: ["websocket"],
    reconnection: true,
    reconnectionDelay: 800,
    reconnectionAttempts: 8,
    maxHttpBufferSize: 1e6,
    ...(isLocalhostDirect ? {} : { query: { XTransformPort: "3003" } }),
  };
  sharedSocket = io(url, opts as Parameters<typeof io>[1]);
  return sharedSocket;
}

export interface LiveSession {
  setKey: (apiKey: string) => void;
  start: (cfg?: { systemInstruction?: string; tools?: string[] }) => void;
  stop: () => void;
  sendAudio: (pcm16Base64: string) => void;
  sendText: (text: string, workspace?: Record<string, string>) => void;
  interrupt: () => void;
  healthCheck: () => void;
  ready: boolean;
}

export function useLiveSession(): LiveSession {
  const socketRef = useRef<Socket | null>(null);
  const agent = useAgent();

  useEffect(() => {
    const s = getSocket();
    socketRef.current = s;

    const onConnect = () => agent.setConnected(true);
    const onDisconnect = () => agent.setConnected(false);

    const onRelay = (msg: RelayToClient) => {
      switch (msg.t) {
        case "key-set":
          agent.setKeyResult(msg.valid, msg.error);
          break;
        case "ready":
          agent.setSession(msg.session);
          agent.setPhase("idle");
          break;
        case "demo-mode":
          agent.setDemo(msg.reason);
          break;
        case "audio":
          window.dispatchEvent(new CustomEvent("om:audio", { detail: msg.data }));
          try {
            const bin = atob(msg.data);
            let sum = 0;
            for (let i = 0; i < bin.length; i += 2) {
              const lo = bin.charCodeAt(i);
              const hi = bin.charCodeAt(i + 1);
              const v = (hi << 8) | lo;
              const ss = (v < 32768 ? v : v - 65536) / 32768;
              sum += ss * ss;
            }
            const rms = Math.sqrt(sum / (bin.length / 2));
            agent.setSpeakerLevel(Math.min(1, rms * 3));
          } catch {}
          break;
        case "transcript":
          agent.appendTranscript(msg.dir, msg.text, msg.partial);
          break;
        case "thinking":
          agent.appendThought(msg.text, msg.partial);
          break;
        case "text":
          agent.appendText(msg.content, msg.partial);
          break;
        case "reasoning":
          agent.appendReasoning(msg.content);
          break;
        case "tool":
          agent.upsertTool(msg.event);
          break;
        case "finding":
          agent.addFinding(msg.finding);
          break;
        case "phase":
          agent.setPhaseEvent(msg.phase, msg.iteration, msg.budgetUsedPct);
          break;
        case "budget":
          agent.setBudget(msg.level, msg.message, msg.iteration, msg.maxIterations, msg.budgetUsedPct);
          break;
        case "cost":
          // Accumulate cost
          agent.setCost(msg.info);
          useAgent.setState((s) => ({
            totalCostUsd: s.totalCostUsd + msg.info.costUsd,
          }));
          break;
        case "health":
          agent.setHealth({
            ok: msg.ok,
            provider: msg.provider,
            model: msg.model,
            latencyMs: msg.latencyMs,
            detail: msg.detail,
          });
          break;
        case "interrupted":
          agent.onInterrupted();
          window.dispatchEvent(new CustomEvent("om:interrupt"));
          break;
        case "turn-complete":
          agent.onTurnComplete();
          break;
        case "goAway":
          console.warn("[om] goAway in", msg.timeLeftSec, "s");
          break;
        case "resumption":
          if (agent.session) agent.setSession({ ...agent.session, resumableHandle: msg.handle });
          break;
        case "error":
          console.error("[om] relay error:", msg.message);
          agent.setPhase("idle");
          break;
      }
    };

    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("relay", onRelay);

    if (!s.connected) s.connect();

    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("relay", onRelay);
    };
  }, [agent]);

  const send = (msg: ClientToRelay) => {
    socketRef.current?.emit("relay", msg);
  };

  return {
    setKey: (apiKey) => send({ t: "set-key", apiKey }),
    start: (cfg) => send({ t: "start", config: cfg }),
    stop: () => send({ t: "stop" }),
    sendAudio: (data) => send({ t: "audio", data, mime: "audio/pcm;rate=16000" }),
    sendText: (text, workspace) => send({ t: "text", text, workspace }),
    interrupt: () => send({ t: "interrupt" }),
    healthCheck: () => send({ t: "health-check" }),
    ready: agent.connected,
  };
}

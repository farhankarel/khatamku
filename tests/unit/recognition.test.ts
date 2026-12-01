// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startListening, type VoiceState } from "@/lib/voice/recognition";

class FakeSR {
  static last: FakeSR;
  lang = "";
  continuous = true;
  interimResults = false;
  maxAlternatives = 1;
  onstart: (() => void) | null = null;
  onaudiostart: (() => void) | null = null;
  onresult: ((e: never) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn();
  constructor() {
    FakeSR.last = this;
  }
  emit(text: string, isFinal: boolean) {
    const entry = Object.assign([{ transcript: text }], { isFinal });
    this.onresult?.({ results: [entry] } as never);
  }
}

function run() {
  const states: VoiceState[] = [];
  const heard: string[][] = [];
  const interim: string[] = [];
  const cancel = startListening({ onState: (s) => states.push(s), onTranscript: (a) => heard.push(a), onInterim: (t) => interim.push(t) });
  return { states, heard, interim, cancel, sr: FakeSR.last };
}

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeSR };
});
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { window?: unknown }).window;
});

describe("startListening", () => {
  it("configures id-ID, single utterance with interim results", () => {
    const { sr } = run();
    expect(sr.lang).toBe("id-ID");
    expect(sr.continuous).toBe(false);
    expect(sr.interimResults).toBe(true);
  });
  it("delivers a final result once", () => {
    const { sr, heard, states } = run();
    sr.onstart?.();
    sr.emit("al baqarah", false);
    sr.emit("al baqarah 120", true);
    expect(heard).toEqual([["al baqarah 120"]]);
    expect(states).toContain("processing");
  });
  it("is not cut off while the user answers the permission prompt", () => {
    const { states } = run();
    vi.advanceTimersByTime(30_000); // > the 12 s listening timeout
    expect(states).not.toContain("timeout");
  });
  it("times out 12 s after the mic opens when nothing is said", () => {
    const { sr, states } = run();
    sr.onstart?.();
    vi.advanceTimersByTime(12_100);
    expect(states.at(-1)).toBe("timeout");
  });
  it("salvages the last interim text if the engine ends without a final result", () => {
    const { sr, heard } = run();
    sr.onstart?.();
    sr.emit("surat al baqarah 120", false);
    sr.onend?.();
    expect(heard).toEqual([["surat al baqarah 120"]]);
  });
  it("maps errors", () => {
    const a = run();
    a.sr.onerror?.({ error: "not-allowed" });
    expect(a.states.at(-1)).toBe("denied");
    const b = run();
    b.sr.onerror?.({ error: "network" });
    expect(b.states.at(-1)).toBe("network");
  });
  it("reports unsupported browsers", () => {
    (globalThis as unknown as { window: unknown }).window = {};
    const states: VoiceState[] = [];
    startListening({ onState: (s) => states.push(s), onTranscript: () => {} });
    expect(states).toEqual(["unsupported"]);
  });
});

/** Feature-detected Web Speech API adapter (client only). Single utterance, id-ID, no audio leaves our server. */
export type VoiceState = "idle" | "permission" | "listening" | "processing" | "resolved" | "unclear" | "denied" | "unsupported" | "network" | "timeout" | "cancelled";

interface SRResult {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface SRInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onresult: ((e: SRResult) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SRInstance;

export function getSpeechCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const isSpeechSupported = () => getSpeechCtor() !== null;

export interface Listener {
  onState: (s: VoiceState) => void;
  /** Alternatives for the final transcript, best first. */
  onTranscript: (alternatives: string[]) => void;
}

const TIMEOUT_MS = 10_000;

/** Starts ONE bounded recognition session. Returns a cancel function. */
export function startListening(l: Listener): () => void {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    l.onState("unsupported");
    return () => {};
  }
  const rec = new Ctor();
  rec.lang = "id-ID";
  rec.continuous = false;
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  let finished = false;
  let gotResult = false;
  const done = (s: VoiceState) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    l.onState(s);
  };
  const timer = setTimeout(() => {
    try {
      rec.abort();
    } catch {
      /* ignore */
    }
    done("timeout");
  }, TIMEOUT_MS);

  rec.onstart = () => l.onState("listening");
  rec.onresult = (e) => {
    gotResult = true;
    const alts: string[] = [];
    const first = e.results[0];
    if (first) for (let i = 0; i < first.length; i++) alts.push(first[i]!.transcript);
    l.onState("processing");
    l.onTranscript(alts);
    finished = true;
    clearTimeout(timer);
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") done("denied");
    else if (e.error === "network") done("network");
    else if (e.error === "aborted") done("cancelled");
    else if (e.error === "no-speech") done("timeout");
    else done("unclear");
  };
  rec.onend = () => {
    if (!gotResult) done("unclear");
  };

  l.onState("permission");
  try {
    rec.start();
  } catch {
    done("unclear");
  }
  return () => {
    finished = true;
    clearTimeout(timer);
    try {
      rec.abort();
    } catch {
      /* ignore */
    }
    l.onState("cancelled");
  };
}

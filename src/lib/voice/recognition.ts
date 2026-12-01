/** Feature-detected Web Speech API adapter (client only). Single utterance, id-ID, no audio leaves our server. */
export type VoiceState = "idle" | "permission" | "listening" | "processing" | "resolved" | "unclear" | "denied" | "unsupported" | "network" | "timeout" | "cancelled";

interface SRResult {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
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
  /** Live partial text while the user is still speaking (display only). */
  onInterim?: (text: string) => void;
}

const TIMEOUT_MS = 12_000; // counted from when the microphone actually opens, not from the permission prompt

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
  rec.interimResults = true; // lets us salvage the last partial text if the engine never sends a final result
  rec.maxAlternatives = 3;
  let finished = false;
  let gotResult = false;
  let lastInterim: string[] = [];
  const done = (s: VoiceState) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    l.onState(s);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const armTimer = (ms = TIMEOUT_MS) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (finished) return;
      if (lastInterim.length > 0) return deliver(lastInterim); // spoke, but no final result arrived
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      done("timeout");
    }, ms);
  };
  const deliver = (alts: string[]) => {
    if (finished) return;
    gotResult = true;
    finished = true;
    clearTimeout(timer);
    try {
      rec.stop();
    } catch {
      /* ignore */
    }
    l.onState("processing");
    l.onTranscript(alts);
  };

  rec.onstart = () => {
    l.onState("listening");
    armTimer(); // the clock starts only once the mic is open
  };
  rec.onresult = (e) => {
    const alts: string[] = [];
    let isFinal = false;
    // Take the most recent result entry (the one being spoken).
    const entry = e.results[e.results.length - 1];
    if (entry) {
      isFinal = entry.isFinal !== false; // engines without the flag are treated as final
      for (let i = 0; i < entry.length; i++) {
        const t = entry[i]!.transcript.trim();
        if (t) alts.push(t);
      }
    }
    if (alts.length === 0) return;
    if (isFinal) deliver(alts);
    else {
      lastInterim = alts;
      l.onInterim?.(alts[0]!);
    }
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") done("denied");
    else if (e.error === "network") done("network");
    else if (e.error === "aborted") done("cancelled");
    else if (e.error === "no-speech") done("timeout");
    else done("unclear");
  };
  rec.onend = () => {
    if (finished) return;
    if (!gotResult && lastInterim.length > 0) return deliver(lastInterim);
    done("unclear");
  };

  l.onState("permission");
  try {
    rec.start();
  } catch {
    done("unclear");
  }
  armTimer(60_000); // generous fallback (user may still be answering the permission prompt)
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

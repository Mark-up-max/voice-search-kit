export interface VoiceSearchOptions {
  /** BCP 47 language tag (e.g. 'fr-FR', 'en-US'). Defaults to 'fr-FR'. */
  lang?: string;
  /** Return interim results while speaking. Defaults to true. */
  interimResults?: boolean;
  /** Keep listening continuously. Defaults to false. */
  continuous?: boolean;
  /**
   * Minimum interval (ms) between interim result callbacks. Final results are
   * always emitted immediately. Set to 0 to disable throttling. Defaults to 150.
   */
  throttleMs?: number;
  /**
   * Automatically restart recognition in continuous mode when the engine stops
   * on its own (e.g. after silence). Disabled after a fatal error or an explicit
   * stop/abort. Defaults to true.
   */
  autoRestart?: boolean;
  onResult?: (transcript: string, isFinal: boolean) => void;
  onError?: (error: VoiceSearchError) => void;
  onEnd?: () => void;
}

export type VoiceSearchErrorCode =
  | "not-supported"
  | "not-allowed"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "unknown";

export interface VoiceSearchError {
  code: VoiceSearchErrorCode;
  message: string;
}

export interface VoiceSearchController {
  readonly supported: boolean;
  /** Starts recognition. Returns false when already listening or on failure. */
  start: () => boolean;
  stop: () => void;
  abort: () => void;
  isListening: () => boolean;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const DEFAULT_THROTTLE_MS = 150;
const RESTART_DELAY_MS = 250;

const NON_RESTARTABLE: ReadonlySet<VoiceSearchErrorCode> = new Set([
  "not-supported",
  "not-allowed",
  "audio-capture",
  "network",
]);

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, SpeechRecognitionCtor | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceSearchSupported(): boolean {
  return getSpeechRecognition() !== null;
}

function mapError(error: string): VoiceSearchError {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return { code: "not-allowed", message: "Microphone permission denied." };
    case "no-speech":
      return { code: "no-speech", message: "No speech detected." };
    case "audio-capture":
      return { code: "audio-capture", message: "No microphone found." };
    case "network":
      return { code: "network", message: "Network error during recognition." };
    default:
      return { code: "unknown", message: `Speech recognition error: ${error}` };
  }
}

export function createVoiceSearch(
  options: VoiceSearchOptions = {},
): VoiceSearchController {
  const Ctor = getSpeechRecognition();
  if (!Ctor) {
    return {
      supported: false,
      start: () => {
        options.onError?.({
          code: "not-supported",
          message: "Web Speech API is not supported in this browser.",
        });
        return false;
      },
      stop: () => {},
      abort: () => {},
      isListening: () => false,
    };
  }

  const recognition = new Ctor();
  recognition.lang = options.lang ?? "fr-FR";
  recognition.interimResults = options.interimResults ?? true;
  recognition.continuous = options.continuous ?? false;

  const throttleMs = Math.max(0, options.throttleMs ?? DEFAULT_THROTTLE_MS);
  const autoRestart = options.autoRestart ?? true;

  let active = false;
  let stopped = false;
  let restartBlocked = false;

  let lastInterimAt = 0;
  let pendingInterim: string | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;

  function clearFlush() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pendingInterim = null;
  }

  function emitResult(transcript: string, isFinal: boolean) {
    if (isFinal) {
      clearFlush();
      lastInterimAt = Date.now();
      options.onResult?.(transcript, true);
      return;
    }

    if (throttleMs === 0) {
      options.onResult?.(transcript, false);
      return;
    }

    const now = Date.now();
    const elapsed = now - lastInterimAt;

    if (elapsed >= throttleMs) {
      lastInterimAt = now;
      options.onResult?.(transcript, false);
      return;
    }

    pendingInterim = transcript;
    if (flushTimer === null) {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        lastInterimAt = Date.now();
        if (pendingInterim !== null) {
          const value = pendingInterim;
          pendingInterim = null;
          options.onResult?.(value, false);
        }
      }, throttleMs - elapsed);
    }
  }

  function safeStart(): boolean {
    if (active) return false;
    try {
      recognition.start();
      active = true;
      return true;
    } catch {
      return false;
    }
  }

  recognition.onresult = (event: any) => {
    let transcript = "";
    let isFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
      if (event.results[i].isFinal) isFinal = true;
    }
    emitResult(transcript.trim(), isFinal);
  };

  recognition.onerror = (event: any) => {
    const error = mapError(event.error);
    if (NON_RESTARTABLE.has(error.code)) {
      restartBlocked = true;
      stopped = true;
    }
    options.onError?.(error);
  };

  recognition.onend = () => {
    active = false;
    clearFlush();
    options.onEnd?.();

    if (
      options.continuous &&
      autoRestart &&
      !stopped &&
      !restartBlocked
    ) {
      if (restartTimer !== null) clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        restartTimer = null;
        if (!active && !stopped) safeStart();
      }, RESTART_DELAY_MS);
    }
  };

  const start = (): boolean => {
    if (active) return false;
    stopped = false;
    restartBlocked = false;
    return safeStart();
  };

  const stop = (): void => {
    stopped = true;
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    clearFlush();
    try {
      recognition.stop();
    } catch {
      active = false;
    }
  };

  const abort = (): void => {
    stopped = true;
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    clearFlush();
    try {
      recognition.abort();
    } catch {
      active = false;
    }
  };

  return {
    supported: true,
    start,
    stop,
    abort,
    isListening: () => active,
  };
}

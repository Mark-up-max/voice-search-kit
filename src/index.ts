export interface VoiceSearchOptions {
  /** BCP 47 language tag (e.g. 'fr-FR', 'en-US'). Defaults to 'fr-FR'. */
  lang?: string;
  /** Return interim results while speaking. Defaults to true. */
  interimResults?: boolean;
  /** Keep listening continuously. Defaults to false. */
  continuous?: boolean;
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

export function createVoiceSearch(options: VoiceSearchOptions = {}) {
  const Ctor = getSpeechRecognition();
  if (!Ctor) {
    return {
      supported: false,
      start: () =>
        options.onError?.({
          code: "not-supported",
          message: "Web Speech API is not supported in this browser.",
        }),
      stop: () => {},
      abort: () => {},
    };
  }

  const recognition = new Ctor();
  recognition.lang = options.lang ?? "fr-FR";
  recognition.interimResults = options.interimResults ?? true;
  recognition.continuous = options.continuous ?? false;

  recognition.onresult = (event: any) => {
    let transcript = "";
    let isFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
      if (event.results[i].isFinal) isFinal = true;
    }
    options.onResult?.(transcript.trim(), isFinal);
  };

  recognition.onerror = (event: any) => {
    options.onError?.(mapError(event.error));
  };

  recognition.onend = () => {
    options.onEnd?.();
  };

  return {
    supported: true,
    start: () => recognition.start(),
    stop: () => recognition.stop(),
    abort: () => recognition.abort(),
  };
}

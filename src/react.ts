import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createVoiceSearch, isVoiceSearchSupported } from "./index.js";
import type { VoiceSearchError, VoiceSearchOptions } from "./index.js";

export type UseVoiceSearchOptions = Omit<
  VoiceSearchOptions,
  "onResult" | "onError" | "onEnd"
> &
  Pick<VoiceSearchOptions, "onResult" | "onError" | "onEnd">;

export interface UseVoiceSearchResult {
  supported: boolean;
  listening: boolean;
  transcript: string;
  isFinal: boolean;
  error: VoiceSearchError | null;
  start: () => boolean;
  stop: () => void;
  abort: () => void;
  reset: () => void;
}

export function useVoiceSearch(
  options: UseVoiceSearchOptions = {},
): UseVoiceSearchResult {
  const {
    lang,
    interimResults,
    continuous,
    throttleMs,
    autoRestart,
  } = options;

  const [supported] = useState(() => isVoiceSearchSupported());
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [isFinal, setIsFinal] = useState(false);
  const [error, setError] = useState<VoiceSearchError | null>(null);

  const callbacks = useRef(options);
  callbacks.current = options;

  const controller = useMemo(
    () =>
      createVoiceSearch({
        lang,
        interimResults,
        continuous,
        throttleMs,
        autoRestart,
        onResult: (text, final) => {
          setTranscript(text);
          setIsFinal(final);
          callbacks.current.onResult?.(text, final);
        },
        onError: (err) => {
          setError(err);
          callbacks.current.onError?.(err);
        },
        onEnd: () => {
          setListening(false);
          callbacks.current.onEnd?.();
        },
      }),
    [lang, interimResults, continuous, throttleMs, autoRestart],
  );

  useEffect(() => {
    return () => controller.abort();
  }, [controller]);

  const start = useCallback(() => {
    setError(null);
    const started = controller.start();
    if (started) setListening(true);
    return started;
  }, [controller]);

  const stop = useCallback(() => {
    controller.stop();
    setListening(false);
  }, [controller]);

  const abort = useCallback(() => {
    controller.abort();
    setListening(false);
  }, [controller]);

  const reset = useCallback(() => {
    setTranscript("");
    setIsFinal(false);
    setError(null);
  }, []);

  return {
    supported,
    listening,
    transcript,
    isFinal,
    error,
    start,
    stop,
    abort,
    reset,
  };
}

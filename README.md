# voice-search-kit

Zero-dependency TypeScript wrapper for multilingual **Web Speech API** voice search (`fr-FR`, `en-US`, etc.), extracted from production web apps.

## Installation

```bash
npm install voice-search-kit
```

## Usage

```ts
import { createVoiceSearch, isVoiceSearchSupported } from "voice-search-kit";

if (isVoiceSearchSupported()) {
  const voice = createVoiceSearch({
    lang: "fr-FR",
    onResult: (transcript, isFinal) => {
      console.log(transcript, isFinal);
    },
    onError: (err) => console.error(err.code, err.message),
  });

  voice.start();
}
```

### Options

| Option             | Type      | Default   | Description                                                        |
| ------------------ | --------- | --------- | ------------------------------------------------------------------ |
| `lang`             | `string`  | `"fr-FR"` | BCP 47 language tag.                                               |
| `interimResults`   | `boolean` | `true`    | Emit provisional results while speaking.                           |
| `continuous`       | `boolean` | `false`   | Keep listening across pauses.                                      |
| `throttleMs`       | `number`  | `150`     | Min interval between interim callbacks. Final results always emit. Set `0` to disable. |
| `autoRestart`      | `boolean` | `true`    | In continuous mode, restart when the engine stops on its own.      |
| `onResult`         | callback  | —         | `(transcript, isFinal) => void`.                                   |
| `onError`          | callback  | —         | `(error) => void`, `error.code` is normalized.                     |
| `onEnd`            | callback  | —         | Called when recognition ends.                                      |

The returned controller exposes `start(): boolean`, `stop()`, `abort()` and
`isListening()`. `start()` is safe to call repeatedly (returns `false` when
already listening).

## React

```tsx
import { useVoiceSearch } from "voice-search-kit/react";

function SearchBar() {
  const { transcript, listening, start, stop } = useVoiceSearch({
    lang: "fr-FR",
    continuous: true,
  });

  return (
    <div>
      <button onClick={listening ? stop : start}>
        {listening ? "Stop" : "Search by voice"}
      </button>
      <p>{transcript}</p>
    </div>
  );
}
```

## License

MIT © Mark William Enguene Mbala

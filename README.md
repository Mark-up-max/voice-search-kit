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

## License

MIT © Mark William Enguene Mbala

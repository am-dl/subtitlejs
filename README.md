# subtitlejs

Extracts CEA-608 captions from MP4 video as cues and SRT text.

## Use

```js
import { extractMp4Captions } from 'subtitlejs';

const { cues, srt, unsupported } = extractMp4Captions(videoTrack, movieTracks);
```

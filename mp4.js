import { Caption608 } from './cea608.js';
import { sampleCaptionPairs } from './sei.js';
import { cuesToSrt } from './srt.js';
import { children, child, u32, u64, i32 } from './mp4-read.js';

function presentationOffset(track, origin) {
    const edts = children(track.trak).find(item => item.type === 'edts');
    if (!edts) return -origin * 1000;
    const elst = child(edts.bytes, 'elst'), wide = elst[8] === 1, count = u32(elst, 12);
    if (count > 2) throw new Error('Unsupported caption timeline');
    let empty = 0;
    for (let index = 0, at = 16; index < count; index++, at += wide ? 20 : 12) {
        const duration = wide ? u64(elst, at) : u32(elst, at);
        const media = wide ? Number(new DataView(elst.buffer, elst.byteOffset, elst.byteLength).getBigInt64(at + 8)) : i32(elst, at + 4);
        if (media === -1) empty += duration / track.movieTimescale * 1000;
        else return empty - media / track.timescale * 1000;
    }
    return empty;
}
export function extractCaptions(video, captionTrack = null, progress = () => {}, origin = video.startDts / video.timescale) {
    const events = [], offset = presentationOffset(captionTrack || video, origin);
    const track = captionTrack || video;
    for (let index = 0; index < track.samples.length; index++) {
        const sample = track.samples[index], entry = track.entries[sample.description - 1];
        let pairs = [];
        if (entry.type === 'c608') {
            const bytes = track.file.read(sample.at, sample.size);
            for (const item of children(bytes, 0)) {
                if (item.type === 'cdat') for (let p = item.header; p + 1 < item.bytes.length; p += 2) pairs.push([item.bytes[p], item.bytes[p + 1]]);
            }
        } else if (['avc1', 'avc3', 'hvc1', 'hev1'].includes(entry.type)) {
            const hevc = ['hvc1', 'hev1'].includes(entry.type);
            const config = child(entry.bytes, hevc ? 'hvcC' : 'avcC', 86);
            const width = (config[hevc ? 29 : 12] & 3) + 1;
            pairs = sampleCaptionPairs(track.file.read(sample.at, sample.size), width, hevc);
        }
        if (pairs.length) events.push({ time: (sample.dts + sample.cts) / track.timescale * 1000 + offset, pairs });
        if (events.length > 100000) throw new Error('Too many caption packets');
        if (index % 64 === 0) progress(index / track.samples.length);
    }
    events.sort((a, b) => a.time - b.time);
    const decoder = new Caption608();
    for (const event of events) for (const [a, b] of event.pairs) decoder.pair(a, b, event.time);
    const cues = decoder.finish((track.startDts + track.duration) / track.timescale * 1000 + offset).filter(cue => cue.end > cue.start);
    progress(1);
    return { cues, srt: cuesToSrt(cues), packets: events.length };
}

export function extractMp4Captions(video, tracks, progress = () => {}, origin = video.startDts / video.timescale) {
    const captionTrack = tracks.find(track => track.entries.some(entry => entry.type === 'c608'));
    const result = extractCaptions(video, captionTrack, progress, origin);
    return { ...result, unsupported: !result.cues.length && tracks.some(track => track.entries.some(entry => entry.type === 'c708')) };
}

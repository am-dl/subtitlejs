function registered(bytes, onPair) {
    if (bytes.length < 3 || bytes[0] !== 181) return;
    const provider = bytes[1] * 256 + bytes[2];
    let at = 3;
    if (provider === 49) {
        if (bytes.length < 10 || String.fromCharCode(...bytes.subarray(3, 7)) !== 'GA94' || bytes[7] !== 3) return;
        at = 8;
    } else if (provider === 47) {
        if (bytes.length < 7 || bytes[3] !== 3) return;
        at = 5;
    } else return;
    const flags = bytes[at++], count = flags & 31; at++;
    if (!(flags & 64) || at + count * 3 > bytes.length) return;
    for (let i = 0; i < count; i++, at += 3) {
        if ((bytes[at] & 7) === 4) onPair(bytes[at + 1], bytes[at + 2]);
    }
}
export function sampleCaptionPairs(sample, nalLength, hevc = false) {
    const pairs = [];
    if (![1, 2, 4].includes(nalLength)) throw new Error('Invalid NAL length width');
    for (let at = 0; at < sample.length;) {
        if (at + nalLength > sample.length) throw new Error('Incomplete video packet');
        let size = 0;
        for (let i = 0; i < nalLength; i++) size = size * 256 + sample[at++];
        if (!size || at + size > sample.length) throw new Error('Invalid video packet');
        const end = at + size, type = hevc ? (sample[at] >> 1) & 63 : sample[at] & 31;
        if ((!hevc && type === 6) || (hevc && (type === 39 || type === 40))) {
            const start = at + (hevc ? 2 : 1);
            let bytes = sample.subarray(start, end), rbsp, written = 0, zeros = 0;
            for (let p = start; p < end; p++) {
                if (zeros === 2 && sample[p] === 3 && p + 1 < end && sample[p + 1] <= 3) {
                    if (!rbsp) {
                        rbsp = new Uint8Array(end - start);
                        rbsp.set(sample.subarray(start, p)); written = p - start;
                    }
                    zeros = 0; continue;
                }
                if (rbsp) rbsp[written++] = sample[p];
                zeros = sample[p] === 0 ? zeros + 1 : 0;
            }
            if (rbsp) bytes = rbsp.subarray(0, written);
            let p = 0;
            while (p < bytes.length) {
                if (bytes[p] === 128 && bytes.subarray(p + 1).every(byte => byte === 0)) break;
                let kind = 0, length = 0;
                while (p < bytes.length && bytes[p] === 255) { kind += 255; p++; }
                if (p >= bytes.length) break; kind += bytes[p++];
                while (p < bytes.length && bytes[p] === 255) { length += 255; p++; }
                if (p >= bytes.length) break; length += bytes[p++];
                if (p + length > bytes.length) throw new Error('Incomplete caption payload');
                if (kind === 4) registered(bytes.subarray(p, p + length), (a, b) => pairs.push([a, b]));
                p += length;
            }
        }
        at = end;
    }
    return pairs;
}

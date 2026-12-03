export const text = (bytes, at = 0) => String.fromCharCode(...bytes.subarray(at, at + 4));
export const u32 = (bytes, at) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at);
export const i32 = (bytes, at) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getInt32(at);
export const u64 = (bytes, at) => {
    const value = u32(bytes, at) * 4294967296 + u32(bytes, at + 4);
    if (!Number.isSafeInteger(value)) throw new Error('Media offset too large');
    return value;
};
export function children(bytes, start = 8) {
    const result = [];
    for (let at = start; at < bytes.length;) {
        if (at + 8 > bytes.length) throw new Error('Incomplete media box');
        const raw = u32(bytes, at), header = raw === 1 ? 16 : 8;
        const length = raw === 1 ? u64(bytes, at + 8) : raw || bytes.length - at;
        if (length < header || at + length > bytes.length) throw new Error('Invalid media box');
        result.push({ type: text(bytes, at + 4), at, length, header, bytes: bytes.subarray(at, at + length) });
        at += length;
    }
    return result;
}
export function child(bytes, type, start = 8) {
    const found = children(bytes, start).find(item => item.type === type);
    if (!found) throw new Error('Missing media box: ' + type);
    return found.bytes;
}

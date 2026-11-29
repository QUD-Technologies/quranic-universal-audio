/**
 * MP3 head sniffing — is this file safe to seek natively straight off its CDN?
 *
 * Why this exists: Chrome demuxes MP3 with ffmpeg under `AVFMT_FLAG_FAST_SEEK`.
 * ffmpeg's `mp3_seek` picks the strategy from the first frame's VBR tag:
 *   - `Info` tag (CBR marker)  → linear byte math over the tag's frame count,
 *     exact for CBR (~20 ms).
 *   - no tag                   → linear byte math at the header's NOMINAL
 *     bitrate. Exact only when the frames really run at that rate: an encoder
 *     that never sets the padding bit (quranicaudio's abdul_muhsin_alqasim
 *     96 kbps chapters: every frame 313 B, nominal 313.47 B) runs 0.15 %
 *     slow, so seeks land 5 s short an hour in and the last seconds of the
 *     chapter fall past the element's `duration`. Untagged VBR is worse.
 *   - `Xing` tag (VBR marker)  → the 100-entry TOC, quantised to 1/256 of the
 *     file. On a 24-minute chapter that is ±3–12 s of landing error, while
 *     `currentTime` still reports the requested time — the audio runs seconds
 *     ahead of every verse highlight.
 * Our bucket remux (`-c:a copy -f mp3` + `_force_info_if_cbr`) rewrites the
 * tag as `Info`, which is why the audio-proxy path never showed the drift.
 * Some source CDNs (e.g. quranicaudio's abdurrashid_sufi set) ship a `Xing`
 * tag on what is otherwise CBR audio; those chapters must stay proxied, and
 * so must an untagged file whose sniffed frames do not run at the nominal
 * byte rate (`runsAtNominalRate`).
 *
 * An ID3v2 `iTunSMPB` (iTunes gapless) comment also disqualifies a file:
 * Chrome takes `duration` from its total-sample count and scales every seek
 * by it. mp3quran stamped one template value (65,535,867 samples = 1486 s)
 * on every reciter's Surah 24, so a 1924 s chapter reported 1486 s and a
 * seek to 1000 s played 1295 s. The bucket copy carries no such tag.
 *
 * An `Info` tag is only as good as its frame count: the demuxer takes the
 * duration from it. A stale count (a 50-minute chapter whose tag promises
 * 6565 frames = 171 s) clamps every seek into the first minutes, so the tag
 * must account for the file's real size before the file is played direct.
 */

/** Bytes to request when sniffing — covers a ~9 KB ID3v2 tag plus the first
 *  frame with room to spare. Bigger cover-art tags simply fail the sniff and
 *  fall back to the proxy. */
export const MP3_SNIFF_BYTES = 64 * 1024;

const ID3_HEADER_BYTES = 10;
const SYNC_MASK_HI = 0xff;
const SYNC_MASK_LO = 0xe0;
const LAYER_III = 1;
const VERSION_RESERVED = 1;
const VERSION_MPEG1 = 3;
const BITRATE_INDEX_FREE = 0;
const BITRATE_INDEX_BAD = 15;
const SAMPLE_RATE_INDEX_BAD = 3;
const CHANNEL_MODE_MONO = 3;
/** Side-info length (bytes) after the 4-byte header: [mpeg1?][mono?]. */
const SIDE_INFO_BYTES = { mpeg1: { mono: 17, stereo: 32 }, mpeg2: { mono: 9, stereo: 17 } } as const;
const TAG_BYTES = 4;
/** Layer III bitrates (kbps) by index, for [MPEG-1, MPEG-2/2.5]. */
const BITRATES_KBPS = {
    mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const;
/** Sample rates (Hz) by index, for MPEG-1; MPEG-2 halves and MPEG-2.5 quarters them. */
const SAMPLE_RATES_HZ = [44100, 48000, 32000] as const;
const VERSION_MPEG2_5 = 0;
/** Frame-length coefficient: 1152 samples / 8 bits (MPEG-1), 576 / 8 (MPEG-2/2.5). */
const FRAME_COEFF = { mpeg1: 144, mpeg2: 72 } as const;
/** Fewest consecutive frames the sniff must walk to vouch for an untagged file. */
const MIN_WALK_FRAMES = 8;
/** Largest byte-rate error an untagged file may carry: 0.2 s of seek error over two hours. */
const MAX_RATE_ERROR = 0.2 / 7200;
/** Slack between the bytes an `Info` tag's frame count promises and the file's
 *  size: the tag frame itself plus one more, and a trailing ID3v1 / small tag.
 *  Correct CDN files sit within 1.3 frames; a wider gap is a wrong duration. */
const INFO_SLACK_FRAMES = 2;
const INFO_SLACK_BYTES = 512;
/** Xing/Info flags bit: the frame count field is present. */
const VBR_FLAG_FRAMES = 1;
/** Offsets, from the tag, of its flags word and (when flagged) its frame count. */
const VBR_FLAGS_AT = 4;
const VBR_FRAMES_AT = 8;
const XING = 'Xing';
const INFO = 'Info';
/** iTunes gapless comment key — Latin-1 in TXXX/COMM descriptions, UTF-16LE in some taggers. */
const ITUNSMPB = 'iTunSMPB';

export type Mp3VbrTag = typeof XING | typeof INFO | null;

function syncsafe(b: Uint8Array, at: number): number {
    return ((b[at]! & 0x7f) << 21) | ((b[at + 1]! & 0x7f) << 14) | ((b[at + 2]! & 0x7f) << 7) | (b[at + 3]! & 0x7f);
}

/** Offset of the first byte past an ID3v2 tag (0 when there is none). */
function skipId3v2(b: Uint8Array): number {
    if (b.length < ID3_HEADER_BYTES || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return 0;
    const footer = (b[5]! & 0x10) ? ID3_HEADER_BYTES : 0;
    return ID3_HEADER_BYTES + syncsafe(b, 6) + footer;
}

function matchesAt(b: Uint8Array, at: number, key: string, stride: number): boolean {
    for (let k = 0; k < key.length; k += 1) {
        if (b[at + k * stride] !== key.charCodeAt(k)) return false;
        if (stride === 2 && b[at + k * 2 + 1] !== 0) return false;
    }
    return true;
}

/** True when the ID3v2 tag (inside `bytes`) carries an `iTunSMPB` comment —
 *  whose sample count Chrome trusts over the stream for `duration`. */
export function hasGaplessSampleCount(bytes: Uint8Array): boolean {
    const end = Math.min(skipId3v2(bytes), bytes.length);
    for (let i = ID3_HEADER_BYTES; i < end; i += 1) {
        if (bytes[i] !== ITUNSMPB.charCodeAt(0)) continue;
        if (matchesAt(bytes, i, ITUNSMPB, 1) || matchesAt(bytes, i, ITUNSMPB, 2)) return true;
    }
    return false;
}

function isFrameHeader(b: Uint8Array, i: number): boolean {
    if (i + 4 > b.length) return false;
    if (b[i] !== SYNC_MASK_HI || (b[i + 1]! & SYNC_MASK_LO) !== SYNC_MASK_LO) return false;
    const version = (b[i + 1]! >> 3) & 3;
    const layer = (b[i + 1]! >> 1) & 3;
    const bitrateIdx = b[i + 2]! >> 4;
    const sampleRateIdx = (b[i + 2]! >> 2) & 3;
    return version !== VERSION_RESERVED
        && layer === LAYER_III
        && bitrateIdx !== BITRATE_INDEX_FREE
        && bitrateIdx !== BITRATE_INDEX_BAD
        && sampleRateIdx !== SAMPLE_RATE_INDEX_BAD;
}

function firstFrameAt(bytes: Uint8Array): number | undefined {
    for (let i = skipId3v2(bytes); i + 4 <= bytes.length; i += 1) {
        if (isFrameHeader(bytes, i)) return i;
    }
    return undefined;
}

function tagAt(b: Uint8Array, at: number): Mp3VbrTag {
    if (at + TAG_BYTES > b.length) return null;
    const s = String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
    return s === XING || s === INFO ? s : null;
}

/** Offset of the VBR tag slot inside the frame starting at `i`. */
function vbrTagOffset(bytes: Uint8Array, i: number): number {
    const mpeg1 = ((bytes[i + 1]! >> 3) & 3) === VERSION_MPEG1;
    const mono = (bytes[i + 3]! >> 6) === CHANNEL_MODE_MONO;
    return i + 4 + SIDE_INFO_BYTES[mpeg1 ? 'mpeg1' : 'mpeg2'][mono ? 'mono' : 'stereo'];
}

/** The VBR tag on the first MPEG audio frame: `'Xing'`, `'Info'`, or null
 *  when the frame carries none. Returns `undefined` when no frame header is
 *  found inside `bytes` (tag too large for the sniff window, not an MP3). */
export function firstFrameVbrTag(bytes: Uint8Array): Mp3VbrTag | undefined {
    const i = firstFrameAt(bytes);
    if (i === undefined) return undefined;
    return tagAt(bytes, vbrTagOffset(bytes, i));
}

function uint32(b: Uint8Array, at: number): number {
    return b[at]! * 2 ** 24 + b[at + 1]! * 2 ** 16 + b[at + 2]! * 2 ** 8 + b[at + 3]!;
}

/** `(length, nominal length)` of the frame at `i`, both in bytes. */
function frameLength(b: Uint8Array, i: number): { length: number; nominal: number } {
    const version = (b[i + 1]! >> 3) & 3;
    const family = version === VERSION_MPEG1 ? 'mpeg1' : 'mpeg2';
    const divisor = version === VERSION_MPEG1 ? 1 : version === VERSION_MPEG2_5 ? 4 : 2;
    const rate = SAMPLE_RATES_HZ[(b[i + 2]! >> 2) & 3]! / divisor;
    const nominal = (FRAME_COEFF[family] * BITRATES_KBPS[family][b[i + 2]! >> 4]! * 1000) / rate;
    return { length: Math.floor(nominal) + ((b[i + 2]! >> 1) & 1), nominal };
}

/** True when the frames from `start` hold one bitrate and, together, the
 *  byte count that bitrate promises — the only case where an untagged file's
 *  nominal-rate seek lands where it should. Walks consecutive frames until
 *  the window ends; fewer than `MIN_WALK_FRAMES` cannot vouch for the file. */
export function runsAtNominalRate(bytes: Uint8Array, start: number): boolean {
    const bitrateByte = bytes[start + 2]! & 0xf0;
    let frames = 0;
    let actual = 0;
    let promised = 0;
    for (let i = start; isFrameHeader(bytes, i); frames += 1) {
        if ((bytes[i + 2]! & 0xf0) !== bitrateByte) return false;
        const { length, nominal } = frameLength(bytes, i);
        if (i + length > bytes.length) break;
        actual += length;
        promised += nominal;
        i += length;
    }
    return frames >= MIN_WALK_FRAMES && Math.abs(actual - promised) <= 1 + promised * MAX_RATE_ERROR;
}

/** True when the `Info` tag on the frame at `start` carries a frame count
 *  that accounts for a file of `totalBytes`. Frames are sized from the first
 *  audio frame — the tag frame is often written at a lower bitrate. */
export function infoTagCoversFile(bytes: Uint8Array, start: number, totalBytes: number): boolean {
    const tag = vbrTagOffset(bytes, start);
    if (tag + VBR_FRAMES_AT + 4 > bytes.length) return false;
    if (!(uint32(bytes, tag + VBR_FLAGS_AT) & VBR_FLAG_FRAMES)) return false;
    const tagFrame = frameLength(bytes, start);
    const audioAt = start + tagFrame.length;
    const nominal = isFrameHeader(bytes, audioAt) ? frameLength(bytes, audioAt).nominal : tagFrame.nominal;
    const promised = uint32(bytes, tag + VBR_FRAMES_AT) * nominal;
    const actual = totalBytes - start;
    const slack = INFO_SLACK_FRAMES * nominal + INFO_SLACK_BYTES + actual * MAX_RATE_ERROR;
    return Math.abs(promised - actual) <= slack;
}

/** True when the browser can seek this file accurately without the proxy:
 *  the first frame is found and carries an `Info` tag whose frame count fits
 *  `totalBytes` (the file's size; unchecked when omitted), or carries no tag
 *  and its frames run at the header's nominal rate. A `Xing` (TOC-seek) tag
 *  or an ID3 `iTunSMPB` sample count never qualifies. */
export function isNativelySeekable(bytes: Uint8Array, totalBytes?: number): boolean {
    if (hasGaplessSampleCount(bytes)) return false;
    const start = firstFrameAt(bytes);
    if (start === undefined) return false;
    const tag = tagAt(bytes, vbrTagOffset(bytes, start));
    if (tag === INFO) return totalBytes === undefined || infoTagCoversFile(bytes, start, totalBytes);
    if (tag !== null) return false;
    return runsAtNominalRate(bytes, start);
}

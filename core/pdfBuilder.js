const zlib = require('zlib');

// ==========================================
// 📑 ZERO-DEPENDENCY NATIVE PDF 1.4 IMAGE-TO-PDF BUILDER
// Supports JPEG (/DCTDecode) and PNG (RGB/RGBA/Gray via Node built-in zlib)
// Produces 100% spec-compliant multi-page PDFs with zero external npm deps!
// ==========================================

function parseJpegInfo(buf) {
    if (!buf || buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return null;
    let offset = 2;
    while (offset + 4 < buf.length) {
        if (buf[offset] !== 0xFF) {
            offset++;
            continue;
        }
        while (offset < buf.length && buf[offset] === 0xFF) offset++;
        if (offset >= buf.length) break;
        const marker = buf[offset++];

        // Standalone markers without length
        if (marker === 0xD8 || marker === 0xD9 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
            continue;
        }
        if (offset + 2 > buf.length) break;
        const segLen = buf.readUInt16BE(offset);
        if (segLen < 2 || offset + segLen > buf.length) break;

        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        const isSof = (marker >= 0xC0 && marker <= 0xC3) ||
                      (marker >= 0xC5 && marker <= 0xC7) ||
                      (marker >= 0xC9 && marker <= 0xCB) ||
                      (marker >= 0xCD && marker <= 0xCF);
        if (isSof && segLen >= 8) {
            const bits = buf[offset + 2];
            const height = buf.readUInt16BE(offset + 3);
            const width = buf.readUInt16BE(offset + 5);
            const components = buf[offset + 7];
            if (width > 0 && height > 0) {
                const colorSpace = components === 1 ? '/DeviceGray' : (components === 4 ? '/DeviceCMYK' : '/DeviceRGB');
                return { kind: 'jpeg', width, height, bits: bits || 8, colorSpace, data: buf };
            }
        }
        offset += segLen;
    }
    return null;
}

function paethPredictor(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
}

function parsePngInfo(buf) {
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (!buf || buf.length < 33) return null;
    if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4E || buf[3] !== 0x47) return null;

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 8;
    let colorType = 2;
    let interlace = 0;
    const idatChunks = [];
    let palette = null;

    while (offset + 12 <= buf.length) {
        const len = buf.readUInt32BE(offset);
        const type = buf.toString('ascii', offset + 4, offset + 8);
        const dataStart = offset + 8;
        const dataEnd = dataStart + len;
        if (dataEnd + 4 > buf.length) break;

        if (type === 'IHDR' && len >= 13) {
            width = buf.readUInt32BE(dataStart);
            height = buf.readUInt32BE(dataStart + 4);
            bitDepth = buf[dataStart + 8];
            colorType = buf[dataStart + 9];
            interlace = buf[dataStart + 12];
        } else if (type === 'PLTE') {
            palette = buf.subarray(dataStart, dataEnd);
        } else if (type === 'IDAT') {
            idatChunks.push(buf.subarray(dataStart, dataEnd));
        } else if (type === 'IEND') {
            break;
        }
        offset = dataEnd + 4;
    }

    if (!width || !height || !idatChunks.length || interlace !== 0) return null;
    if (![1, 2, 4, 8].includes(bitDepth)) return null;
    const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
    const channels = channelsMap[colorType];
    if (!channels) return null;

    const bitsPerPixel = channels * bitDepth;
    const stride = Math.ceil((width * bitsPerPixel) / 8);
    const filterBpp = Math.max(1, Math.ceil(bitsPerPixel / 8));
    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    if (raw.length < height * (stride + 1)) return null;

    // Unfilter PNG scanlines (supports 1/2/4/8-bit depth!)
    const pixels = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
        const filterType = raw[y * (stride + 1)];
        const srcRow = y * (stride + 1) + 1;
        const dstRow = y * stride;
        const prevRow = (y - 1) * stride;

        for (let x = 0; x < stride; x++) {
            const filt = raw[srcRow + x];
            const a = x >= filterBpp ? pixels[dstRow + x - filterBpp] : 0;
            const b = y > 0 ? pixels[prevRow + x] : 0;
            const c = (x >= filterBpp && y > 0) ? pixels[prevRow + x - filterBpp] : 0;

            let val;
            if (filterType === 0) val = filt;
            else if (filterType === 1) val = (filt + a) & 0xFF;
            else if (filterType === 2) val = (filt + b) & 0xFF;
            else if (filterType === 3) val = (filt + ((a + b) >> 1)) & 0xFF;
            else if (filterType === 4) val = (filt + paethPredictor(a, b, c)) & 0xFF;
            else return null;

            pixels[dstRow + x] = val;
        }
    }

    // Flatten onto white background if alpha channel exists, or unpack sub-byte palette/gray -> crisp RGB
    const rgb = Buffer.alloc(width * height * 3);
    let outIdx = 0;
    const maxSample = (1 << bitDepth) - 1;

    for (let y = 0; y < height; y++) {
        const rowStart = y * stride;
        for (let x = 0; x < width; x++) {
            if (bitDepth < 8) {
                const bitPos = x * bitDepth;
                const byteVal = pixels[rowStart + (bitPos >> 3)];
                const shift = 8 - bitDepth - (bitPos & 7);
                const sample = (byteVal >> shift) & maxSample;
                if (colorType === 3 && palette) {
                    const idx = sample * 3;
                    rgb[outIdx++] = palette[idx] || 0;
                    rgb[outIdx++] = palette[idx + 1] || 0;
                    rgb[outIdx++] = palette[idx + 2] || 0;
                } else {
                    const g = Math.round((sample / maxSample) * 255);
                    rgb[outIdx++] = g;
                    rgb[outIdx++] = g;
                    rgb[outIdx++] = g;
                }
            } else if (colorType === 2) {
                const p = rowStart + x * 3;
                rgb[outIdx++] = pixels[p];
                rgb[outIdx++] = pixels[p + 1];
                rgb[outIdx++] = pixels[p + 2];
            } else if (colorType === 6) {
                const p = rowStart + x * 4;
                const a = pixels[p + 3] / 255;
                const inv = 1 - a;
                rgb[outIdx++] = Math.round(pixels[p] * a + 255 * inv);
                rgb[outIdx++] = Math.round(pixels[p + 1] * a + 255 * inv);
                rgb[outIdx++] = Math.round(pixels[p + 2] * a + 255 * inv);
            } else if (colorType === 0) {
                const g = pixels[rowStart + x];
                rgb[outIdx++] = g;
                rgb[outIdx++] = g;
                rgb[outIdx++] = g;
            } else if (colorType === 4) {
                const p = rowStart + x * 2;
                const a = pixels[p + 1] / 255;
                const g = Math.round(pixels[p] * a + 255 * (1 - a));
                rgb[outIdx++] = g;
                rgb[outIdx++] = g;
                rgb[outIdx++] = g;
            } else if (colorType === 3 && palette) {
                const idx = pixels[rowStart + x] * 3;
                rgb[outIdx++] = palette[idx] || 0;
                rgb[outIdx++] = palette[idx + 1] || 0;
                rgb[outIdx++] = palette[idx + 2] || 0;
            }
        }
    }

    return {
        kind: 'png',
        width,
        height,
        bits: 8,
        colorSpace: '/DeviceRGB',
        data: zlib.deflateSync(rgb)
    };
}

function parseImageBuffer(buf) {
    return parseJpegInfo(buf) || parsePngInfo(buf);
}

/**
 * Build a multi-page PDF 1.4 Buffer from an array of image Buffers (JPEG or PNG).
 * @param {Buffer[]} imageBuffers
 * @param {{ layout?: 'fit' | 'a4', title?: string }} options
 * @returns {Buffer}
 */
function buildPdfFromImages(imageBuffers, options = {}) {
    const layout = options.layout === 'a4' ? 'a4' : 'fit';
    const parsed = [];
    for (const buf of imageBuffers) {
        const info = parseImageBuffer(buf);
        if (info) parsed.push(info);
    }
    if (!parsed.length) {
        throw new Error('NO_VALID_IMAGES');
    }

    // Object ID layout:
    // 1 = Catalog, 2 = Pages
    // For page i (0..N-1):
    //   imgId     = 3 + i * 3
    //   contentId = 4 + i * 3
    //   pageId    = 5 + i * 3
    const objects = [];
    const pageIds = [];

    for (let i = 0; i < parsed.length; i++) {
        pageIds.push(5 + i * 3);
    }

    objects.push({ id: 1, body: Buffer.from(`<< /Type /Catalog /Pages 2 0 R >>`) });
    objects.push({ id: 2, body: Buffer.from(`<< /Type /Pages /Count ${pageIds.length} /Kids [ ${pageIds.map(id => `${id} 0 R`).join(' ')} ] >>`) });

    const A4_W = 595.28;
    const A4_H = 841.89;
    const MARGIN = 24;

    for (let i = 0; i < parsed.length; i++) {
        const img = parsed[i];
        const imgId = 3 + i * 3;
        const contentId = 4 + i * 3;
        const pageId = 5 + i * 3;
        const imgName = `Im${i + 1}`;
        const filter = img.kind === 'jpeg' ? '/DCTDecode' : '/FlateDecode';

        const imgHeader = Buffer.from(
            `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} ` +
            `/ColorSpace ${img.colorSpace} /BitsPerComponent ${img.bits} ` +
            `/Filter ${filter} /Length ${img.data.length} >>\nstream\n`
        );
        const imgFooter = Buffer.from('\nendstream');
        objects.push({ id: imgId, body: Buffer.concat([imgHeader, img.data, imgFooter]) });

        let pageW, pageH, drawW, drawH, drawX, drawY;
        if (layout === 'a4') {
            pageW = A4_W;
            pageH = A4_H;
            const maxW = A4_W - MARGIN * 2;
            const maxH = A4_H - MARGIN * 2;
            const scale = Math.min(maxW / img.width, maxH / img.height);
            drawW = img.width * scale;
            drawH = img.height * scale;
            drawX = (pageW - drawW) / 2;
            drawY = (pageH - drawH) / 2;
        } else {
            // Auto-fit: crisp zero-border page matching exact photo aspect ratio
            pageW = 595.28;
            pageH = Math.max(120, (img.height / img.width) * pageW);
            drawW = pageW;
            drawH = pageH;
            drawX = 0;
            drawY = 0;
        }

        const contentStr = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/${imgName} Do\nQ\n`;
        const contentBuf = Buffer.from(contentStr);
        objects.push({
            id: contentId,
            body: Buffer.concat([
                Buffer.from(`<< /Length ${contentBuf.length} >>\nstream\n`),
                contentBuf,
                Buffer.from('endstream')
            ])
        });

        objects.push({
            id: pageId,
            body: Buffer.from(
                `<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)} ] ` +
                `/Resources << /XObject << /${imgName} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
            )
        });
    }

    // Assemble final PDF binary with exact byte offsets for xref table
    const chunks = [];
    const offsets = [0]; // obj 0 free head
    const header = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary');
    chunks.push(header);
    let cursor = header.length;

    objects.sort((a, b) => a.id - b.id);
    for (const obj of objects) {
        offsets[obj.id] = cursor;
        const prefix = Buffer.from(`${obj.id} 0 obj\n`);
        const suffix = Buffer.from('\nendobj\n');
        chunks.push(prefix, obj.body, suffix);
        cursor += prefix.length + obj.body.length + suffix.length;
    }

    const xrefStart = cursor;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= objects.length; id++) {
        xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer =
        `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n` +
        `startxref\n${xrefStart}\n%%EOF\n`;

    chunks.push(Buffer.from(xref + trailer));
    return Buffer.concat(chunks);
}

module.exports = { parseImageBuffer, buildPdfFromImages };

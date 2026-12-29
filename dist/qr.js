import qrcode from 'qrcode-generator';
/** An SVG path for `text` as a QR code, and its size in modules (quiet zone included). */
export function qrPath(text) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const margin = 4;
    let path = '';
    for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
            if (qr.isDark(row, col))
                path += `M${col + margin} ${row + margin}h1v1h-1z`;
        }
    }
    return { size: count + margin * 2, path };
}
//# sourceMappingURL=qr.js.map
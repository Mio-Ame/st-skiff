const typography = [
    'fontFamily','fontSize','fontWeight','fontStyle','fontVariant','fontStretch','lineHeight',
    'fontKerning','fontFeatureSettings','fontVariationSettings','letterSpacing','wordSpacing',
    'tabSize','textIndent','textTransform','textAlign','direction','unicodeBidi','whiteSpace',
    'overflowWrap','wordBreak','lineBreak','hyphens','paddingTop','paddingRight','paddingBottom','paddingLeft',
];

export function measureCaret(field, start, end=start, clientPoint) {
    const doc = field.ownerDocument;
    if (!field.clientWidth) return null;
    const mirror = doc.createElement('div');
    mirror.className = 'skiff-editor-mirror';
    mirror.setAttribute('aria-hidden','true');
    const style = doc.defaultView.getComputedStyle(field);
    for (const key of typography) mirror.style[key] = style[key];
    mirror.style.width = field.clientWidth + 'px';
    if (field.wrap === 'off') mirror.style.whiteSpace = 'pre';
    // Keep the entire value in a single text node so measuring inside a word does not change wrapping.
    const text = doc.createTextNode(field.value + '\u200b');
    mirror.append(text);
    doc.body.append(mirror);
    try {
        const bounds = mirror.getBoundingClientRect();
        const range = doc.createRange();
        const length = field.value.length;
        range.setStart(text, Math.min(start,length));
        range.setEnd(text, Math.min(end,length));
        if (clientPoint) {
            const rect = field.getBoundingClientRect();
            const x = clientPoint.x - rect.left - field.clientLeft + field.scrollLeft + bounds.left;
            const y = clientPoint.y - rect.top - field.clientTop + field.scrollTop + bounds.top;
            return Array.from(range.getClientRects()).some(r=>x>=r.left && x<=r.right && y>=r.top && y<=r.bottom);
        }
        let rect = range.getClientRects()[0];
        if (!rect) {
            range.setEnd(text, Math.min(start,length)+1);
            rect = range.getClientRects()[0];
        }
        return rect ? (rect.top+rect.bottom)/2 - bounds.top : null;
    } finally {
        mirror.remove();
    }
}

export function centerCaret(field) {
    const index = field.selectionDirection === 'backward' ? field.selectionStart : field.selectionEnd;
    const y = measureCaret(field,index);
    if (y !== null) field.scrollTop = y - field.clientHeight * .425;
}

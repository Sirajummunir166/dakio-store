'use client';
import { useRef, useEffect, useContext } from 'react';
import { send } from './bridge';
import { sx } from './theme';
import { sanitizeHtml } from '../../lib/theme/sanitizeHtml';
import { ImgCtx } from './ImageSlot';
import { canvasCopy } from './canvasCopy';

// Inline contenteditable text — one undo step per focus session (editStart on focus,
// prop commit on blur). Enter blurs unless multiline. In preview mode renders plain.
// `html`: for fields that may hold legacy rich-text markup (e.g. an imported
// catalog description) — preview renders it as sanitized HTML instead of
// literal text; edit mode is unaffected (still plain contentEditable, so a
// merchant can see and fix the raw markup).
// `ph`: builder only, a faint hint while the text is empty (an emptied
// headline or button otherwise shows as nothing or a blank box).
export default function Editable({ secId, k, value, style, multiline = false, preview = false, tag = 'div', onClick, html = false, ph }) {
  const ref = useRef(null);
  const { uiLang } = useContext(ImgCtx);
  const focused = useRef(false);

  useEffect(() => {
    // Sync external value only while not being edited (avoids caret jumps on state round-trips)
    if (ref.current && !focused.current && ref.current.innerText !== String(value ?? '')) {
      ref.current.innerText = String(value ?? '');
    }
  }, [value]);

  const Tag = tag;
  if (preview) {
    if (html) {
      return <Tag style={sx(style)} onClick={onClick} dangerouslySetInnerHTML={{ __html: sanitizeHtml(value) }} />;
    }
    return <Tag style={sx(style)} onClick={onClick}>{value}</Tag>;
  }

  const setRef = (el) => {
    ref.current = el;
    if (el && el.innerText !== String(value ?? '') && !focused.current) el.innerText = String(value ?? '');
  };

  return (
    <Tag
      ref={setRef}
      contentEditable="plaintext-only"
      // Which text this is: the canvas shows a link icon under a button's text (linkTarget.js).
      data-sid={secId}
      data-k={Array.isArray(k) ? k.join('.') : String(k)}
      data-ph={ph ? canvasCopy(ph, uiLang) : undefined}
      suppressContentEditableWarning
      style={sx(style + 'cursor:text;')}
      onClick={(e) => { e.stopPropagation(); onClick && onClick(e); }}
      onFocus={() => { focused.current = true; send('editStart'); }}
      onBlur={(e) => {
        focused.current = false;
        send('prop', { id: secId, key: k, val: (e.target.innerText || '').replace(/\n+$/, '') });
      }}
      onKeyDown={multiline ? undefined : (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }}
    />
  );
}

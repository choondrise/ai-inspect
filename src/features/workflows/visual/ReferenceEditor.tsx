import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import './referenceEditor.css';

// Keep the saved value plain text. Only complete, known references receive styling.
function segments(text: string, tokens: readonly string[]) {
  const parts: { value: string; marked: boolean; offset: number }[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = text.length;
    let match = '';
    for (const token of tokens) {
      if (!token) continue;
      const index = text.indexOf(token, cursor);
      if (index >= 0 && index < end) {
        end = index;
        match = token;
      }
    }
    if (end > cursor) parts.push({ value: text.slice(cursor, end), marked: false, offset: cursor });
    if (match) parts.push({ value: match, marked: true, offset: end });
    cursor = end + match.length;
  }
  return parts;
}
type Content = { text: string; tokens: readonly string[] };
export function ReferenceText({ text, tokens }: Content) {
  return (
    <>
      {segments(text, tokens).map(({ value, marked, offset }) =>
        marked ? (
          <mark className="source-reference" key={offset}>
            {value}
          </mark>
        ) : (
          value
        ),
      )}
    </>
  );
}

// Chromium can deliver multiline insertions as block elements instead of literal newlines.
function editorValue(root: HTMLElement) {
  return root.querySelector('div, p') ? root.innerText : (root.textContent ?? '');
}

function textOffset(root: HTMLElement, node: Node, offset: number) {
  const prefix = document.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(node, offset);
  return prefix.toString().length;
}

function selectionOffsets(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;
  const start = textOffset(root, range.startContainer, range.startOffset);
  return { start, end: start + range.toString().length };
}

function restore(root: HTMLElement, start: number, end: number) {
  const range = document.createRange();
  range.selectNodeContents(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = offset + (node.textContent?.length ?? 0);
    if (start >= offset && start <= next) range.setStart(node, start - offset);
    if (end <= next) {
      range.setEnd(node, end - offset);
      // Keep new typing outside the reference, even at the end of a wrapped line.
      if (start === end && end === next && node.parentElement?.matches('mark.source-reference')) {
        range.setStartAfter(node.parentElement);
        range.collapse(true);
      }
      break;
    }
    offset = next;
  }
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export type EditorHandle = { focus: () => void; insert: (token: string) => void };
type Props = Content & {
  ref: Ref<EditorHandle>;
  id: string;
  placeholder: string;
  invalid: boolean;
  dragging: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
};
export function ReferenceEditor({
  ref,
  id,
  text,
  tokens,
  placeholder,
  invalid,
  dragging,
  onChange,
  onBlur,
}: Props) {
  const field = useRef<HTMLDivElement>(null);
  const saved = useRef<{ start: number; end: number } | undefined>(undefined);
  const caret = useRef<number | undefined>(undefined);
  const composing = useRef(false);
  useImperativeHandle(ref, () => ({
    focus() {
      field.current?.focus();
    },
    insert(token) {
      const root = field.current;
      if (!root) return;
      const { start, end } = selectionOffsets(root) ??
        saved.current ?? { start: text.length, end: text.length };
      const before = text.slice(0, start);
      const after = text.slice(end);
      const prefix =
        before + (/\S$/.test(before) ? ' ' : '') + token + (/^\s|^[.,!?]/.test(after) ? '' : ' ');
      root.focus();
      caret.current = prefix.length;
      onChange(prefix + after);
    },
  }));
  // The browser owns editable children, including IME and external plain-text drops.
  // Rebuild only when the token boundaries change or an external edit replaces the value.
  useLayoutEffect(() => {
    const root = field.current;
    if (!root || composing.current) return;
    const parts = segments(text, tokens);
    const current = Array.from(root.childNodes).filter((node) => node.textContent);
    const rewrite =
      !!root.querySelector('mark:empty') ||
      current.length !== parts.length ||
      parts.some(
        ({ value, marked }, i) =>
          current[i]?.textContent !== value || current[i]?.nodeName !== (marked ? 'MARK' : '#text'),
      );
    if (rewrite) {
      const selection = selectionOffsets(root);
      root.replaceChildren(
        ...parts.map(({ value, marked }) => {
          if (!marked) return document.createTextNode(value);
          const mark = document.createElement('mark');
          mark.className = 'source-reference';
          mark.textContent = value;
          return mark;
        }),
      );
      if (selection && document.activeElement === root)
        restore(root, selection.start, selection.end);
      saved.current = undefined;
    }
    if (caret.current !== undefined) {
      restore(root, caret.current, caret.current);
      caret.current = undefined;
    }
  });
  return (
    <div
      id={id}
      role="textbox"
      aria-labelledby={id + '-label'}
      aria-multiline="true"
      aria-invalid={invalid}
      className="reference-editor"
      data-dragging={dragging}
      data-placeholder={placeholder}
      data-empty={!text}
      contentEditable="plaintext-only"
      ref={field}
      onBlur={(event) => {
        saved.current = selectionOffsets(event.currentTarget);
        onBlur();
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        onChange(editorValue(event.currentTarget));
      }}
      onInput={(event) => {
        if (!composing.current) onChange(editorValue(event.currentTarget));
      }}
      onDrop={(event) => {
        if (!dragging) return;
        const token = event.dataTransfer.getData('text/plain');
        if (!tokens.includes(token)) return;
        const root = event.currentTarget;
        const point = document.caretPositionFromPoint(event.clientX, event.clientY);
        if (!point || !root.contains(point.offsetNode)) return;
        event.preventDefault();
        const offset = textOffset(root, point.offsetNode, point.offset);
        root.focus();
        caret.current = offset + token.length;
        onChange(text.slice(0, offset) + token + text.slice(offset));
      }}
    />
  );
}

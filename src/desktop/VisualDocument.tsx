import { useId, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  DocumentEditorComponent,
  Inject,
  Selection,
  Search,
  SfdtExport,
  Optimized,
} from '@syncfusion/ej2-react-documenteditor';
import { SpreadsheetComponent, getRangeIndexes } from '@syncfusion/ej2-react-spreadsheet';
import type { Props } from '../features/workflows/visual/Content';
import { range, type Picked } from '../features/workflows/visual/selection';
import type { Doc } from './visualPlan';
import { useLanguage } from '../shared/language';
import { usePreviewGestures, type ZoomAction } from './PreviewNavigation';
import type { Reply } from './contract';
import {
  rememberPosition,
  restoreWorkbook,
  restoreScroll,
  surfaces,
  type ViewerPosition,
} from './viewerPosition';
export type { ViewerPosition } from './viewerPosition';
import { selectionKey, jumpTarget, revealWord, revealRange, type ViewerJump } from './viewerJump';
import './visualDocument.css';

type ViewerProps = Props & {
  doc: Doc & { data: NonNullable<Reply['preview']> };
  visible: boolean;
  jump?: ViewerJump | undefined;
  position: ViewerPosition;
  percent: number;
  zoom: (action: ZoomAction) => void;
  onDisplayed?: (id: string, success: boolean) => void;
  original?: Doc | undefined;
  offset?: number;
  move?: (n: number) => void;
};
function wordSelection(editor: DocumentEditorComponent, file: string): Picked | undefined {
  const s = editor.selection;
  if (!s || s.isEmpty || !s.text) return;
  const startOffset = s.isForward ? s.startOffset : s.endOffset;
  const endOffset = s.isForward ? s.endOffset : s.startOffset;
  const position = (index: string) => Number(index.split(';').at(-1)) || 0;
  return {
    file,
    label: s.text,
    startOffset,
    endOffset,
    x: position(startOffset),
    endX: position(endOffset),
    y: 0,
    endY: 0,
  };
}
// Imported formulas are display data only. Keep the cached value, or show
// the formula itself as literal text if the source omitted the cached value.
function spreadsheetContent(data: string, position: ViewerPosition): object {
  const parsed: unknown = JSON.parse(data, (key: string, value: unknown): unknown => {
    if (
      [
        '__proto__',
        'constructor',
        'prototype',
        'template',
        'dataSource',
        'hyperlink',
        'formControls',
        'ranges',
        'definedNames',
      ].includes(key)
    )
      return undefined;
    if (
      typeof value === 'object' &&
      value !== null &&
      'formula' in value &&
      typeof value.formula === 'string'
    ) {
      if (!('value' in value) || value.value == null)
        Object.assign(value, { value: value.formula });
      Reflect.deleteProperty(value, 'formula');
    }
    return value;
  });
  if (!parsed || typeof parsed !== 'object' || !('Workbook' in parsed)) throw new Error();
  restoreWorkbook(parsed.Workbook, position);
  return parsed;
}
function excelSelection(book: SpreadsheetComponent, file: string): Picked | undefined {
  const sheet = book.getActiveSheet();
  const address = sheet.selectedRange;
  if (!sheet.name || !address || address.includes(' ')) return;
  const [y, x, endY, endX] = getRangeIndexes(address);
  if (x === undefined || y === undefined || endX === undefined || endY === undefined) return;
  return range(sheet.name, x, y, endX, endY, file);
}

// EJ2 emits intermediate selections throughout a drag. Commit the final one
// only, so a source gesture cannot replace the target on its second event.
export function VisualDocument({
  doc,
  visible,
  position,
  file,
  review,
  active,
  jump,
  select,
  onDisplayed,
  percent,
  zoom,
}: ViewerProps) {
  const hr = useLanguage().locale === 'hr';
  const [missing, setMissing] = useState<number>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const word = useRef<DocumentEditorComponent>(null);
  const book = useRef<SpreadsheetComponent>(null);
  const scale = percent / 100;
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const inactive = useRef<HTMLDivElement>(null);
  const gestures = usePreviewGestures(visible ? host : inactive, zoom, () => {
    if (!visible || !ready) return;
    const area = surfaces(word.current, book.current);
    if (area) return { ...area, scale: word.current ? 1 : scale };
    return undefined;
  });
  const appliedScale = useRef(0);
  const viewport = useRef({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!ready || !visible || failed || appliedScale.current === scale) return;
    appliedScale.current = scale;
    if (word.current) word.current.zoomFactor = scale;
    if (book.current) {
      book.current.enableScaling = true;
      book.current.resize();
    }
  }, [ready, visible, failed, scale]);
  const opening = useRef(false);
  const pointer = useRef(false);
  const restoring = useRef(false);
  const restoreFrame = useRef(0);
  const commit = () => {
    if (
      !visible ||
      failed ||
      !ready ||
      review ||
      restoring.current ||
      !host.current?.getClientRects().length
    )
      return;
    const p = word.current
      ? wordSelection(word.current, file)
      : book.current
        ? excelSelection(book.current, file)
        : undefined;
    if (p) {
      position.active = selectionKey(p);
      select(p);
    }
  };
  useEffect(() => {
    if (!visible || failed || !ready || review) return;
    let frame = 0;
    function finish() {
      if (!pointer.current) return;
      frame = requestAnimationFrame(() => {
        pointer.current = false;
        commit();
      });
    }
    function cancel() {
      pointer.current = false;
      cancelAnimationFrame(frame);
    }
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', cancel, true);
    return () => {
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', cancel, true);
      cancelAnimationFrame(frame);
    };
  });
  useLayoutEffect(() => {
    const node = host.current;
    if (!node || !ready || !visible || failed) return;
    const editor = word.current,
      grid = book.current;
    pointer.current = false;
    restoring.current = true;

    if (editor && position.word) {
      const { start, end } = position.word;
      if (editor.selection.startOffset !== start || editor.selection.endOffset !== end)
        editor.selection.select(start, end);
    }
    restoreScroll(position, editor, grid);
    restoreFrame.current = requestAnimationFrame(() => {
      restoreScroll(position, editor, grid);
      restoring.current = false;
    });

    const observer = new ResizeObserver(() => {
      if (!node.isConnected) return;
      const { clientWidth: width, clientHeight: height } = node;
      if (viewport.current.width === width && viewport.current.height === height) return;
      viewport.current = { width, height };
      if (!width || !height) return;
      word.current?.resize();
      book.current?.resize();
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(restoreFrame.current);
      pointer.current = false;
      restoring.current = false;
      rememberPosition(position, editor, grid);
    };
  }, [ready, visible, failed, position]);
  useEffect(() => {
    if (ready && visible && !failed) onDisplayed?.(doc.id, true);
  }, [doc.id, visible, ready, failed, onDisplayed]);

  useEffect(() => {
    if (!visible || failed || !ready) return;
    const target = jumpTarget(file, position, active, jump);
    if (!target) return;
    // An explicit instruction jump takes precedence over a cached scroll offset.
    cancelAnimationFrame(restoreFrame.current);
    restoring.current = true;
    let cancel: (() => void) | undefined;
    let found = true;
    try {
      if (word.current) found = revealWord(word.current, target);
      if (book.current) {
        found = book.current.sheets.some((s) => s.name === target.sheet);
        if (found) cancel = revealRange(book.current, target);
      }
    } catch {
      found = false;
    }
    const frame = requestAnimationFrame(() => {
      if (!found && jump) setMissing(jump.sequence);
      restoring.current = false;
    });
    return () => {
      cancel?.();
      cancelAnimationFrame(frame);
      restoring.current = false;
    };
  }, [active, jump, ready, file, visible, failed, position]);
  function changed() {
    if (!pointer.current) commit();
  }
  function displayed() {
    if (!opening.current) return;
    opening.current = false;
    setReady(true);
  }
  function failure() {
    opening.current = false;
    setFailed(true);
    onDisplayed?.(doc.id, false);
  }
  function openWord() {
    try {
      if (!doc.data.data.trimStart().startsWith('{')) throw new Error();
      opening.current = true;
      word.current?.open(doc.data.data);
    } catch {
      failure();
    }
  }
  function openBook() {
    try {
      opening.current = true;
      book.current?.openFromJson(
        { file: spreadsheetContent(doc.data.data, position), triggerEvent: true },
        {
          ignoreFormula: true,
          ignoreValidation: true,
          ignoreChart: true,
          ignoreImage: true,
          ignoreShape: true,
          ignoreNote: true,
        },
      );
    } catch {
      failure();
    }
  }
  if (failed)
    return (
      <p role="alert">
        {hr ? 'Pregled dokumenta nije dostupan.' : 'This document could not be displayed.'}
      </p>
    );
  return (
    <div
      ref={host}
      className="visual-document"
      role="region"
      aria-label={doc.name}
      data-preview-ready={ready && visible && !failed}
      data-viewer={doc.data.format === 'sfdt' ? 'word' : 'sheet'}
      inert={!visible}
      onKeyUpCapture={(event) => {
        // Opening a workbook or changing sheets can emit a selection for A1.
        // Only a deliberate grid gesture should assign a target or source.
        if (
          book.current &&
          !event.altKey &&
          !event.ctrlKey &&
          event.target instanceof Element &&
          !event.target.closest('.e-sheet-tab-panel') &&
          [
            'ArrowDown',
            'ArrowUp',
            'ArrowLeft',
            'ArrowRight',
            'Home',
            'End',
            'PageUp',
            'PageDown',
            'Enter',
          ].includes(event.key)
        )
          commit();
      }}
      {...gestures}
      onPointerDownCapture={(e) => {
        gestures.onPointerDownCapture(e);
        pointer.current =
          e.button === 0 &&
          !!(
            word.current ||
            (e.target instanceof Element &&
              e.target.closest(
                '.e-cell,.e-header-cell,.e-row-header,.e-column-header,.e-select-all-cell',
              ))
          );
      }}
      onDropCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClickCapture={(e) => {
        if (e.target instanceof Element && e.target.closest('a')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {jump && missing === jump.sequence && jump.target.file === file && (
        <div className="visual-missing" role="status">
          {hr
            ? 'Točno mjesto nije pronađeno u ovom pregledu.'
            : 'Could not find this exact location in the preview.'}
        </div>
      )}
      {doc.data.format === 'sfdt' ? (
        <DocumentEditorComponent
          ref={word}
          id={'visual-word-' + id}
          height="100%"
          width="100%"
          isReadOnly={true}
          enableSelection={true}
          enableSearch={true}
          enableEditor={false}
          enableEditorHistory={false}
          enableFormField={false}
          enableComment={false}
          enableContextMenu={false}
          enableSpellCheck={false}
          enablePrint={false}
          enableAutoFocus={false}
          enableTrackChanges={false}
          created={openWord}
          documentChange={displayed}
          selectionChange={changed}
          requestNavigate={(e: { isHandled: boolean }) => {
            e.isHandled = true;
          }}
          beforeXmlHttpRequestSend={(e: { cancel: boolean }) => {
            e.cancel = true;
          }}
          documentLoadFailed={(e: { hideOpenFailedPopup?: boolean }) => {
            e.hideOpenFailedPopup = true;
            failure();
          }}
        >
          <Inject services={[Selection, Search, SfdtExport, Optimized]} />
        </DocumentEditorComponent>
      ) : (
        <div
          style={{
            width: 100 / scale + '%',
            height: 100 / scale + '%',
            transformOrigin: 'top left',
            transform: 'scale(' + scale + ')',
          }}
        >
          <SpreadsheetComponent
            ref={book}
            id={'visual-sheet-' + id}
            height="100%"
            width="100%"
            created={openBook}
            openComplete={displayed}
            showRibbon={false}
            showFormulaBar={false}
            allowEditing={false}
            allowUndoRedo={false}
            allowResizing={false}
            allowSave={false}
            allowPrint={false}
            allowInsert={false}
            allowDelete={false}
            allowAutoFill={false}
            allowSorting={false}
            allowFiltering={false}
            allowHyperlink={false}
            allowChart={false}
            allowImage={false}
            allowShape={false}
            allowFormControl={false}
            allowDataValidation={false}
            allowFindAndReplace={false}
            enableNotes={false}
            enableKeyboardShortcut={false}
            enableContextMenu={false}
            enableClipboard={false}
            calculationMode="Manual"
            actionBegin={(event: { action?: string; cancel?: boolean }) => {
              if (event.action && event.action !== 'gotoSheet') event.cancel = true;
            }}
            beforeHyperlinkClick={(e: { cancel: boolean }) => {
              e.cancel = true;
            }}
            beforeOpen={(e: { cancel: boolean }) => {
              e.cancel = true;
            }}
            openFailure={failure}
          />
        </div>
      )}
    </div>
  );
}

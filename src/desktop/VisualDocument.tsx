import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  DocumentEditorComponent,
  Inject,
  Selection,
  SfdtExport,
  Optimized,
} from '@syncfusion/ej2-react-documenteditor';
import { SpreadsheetComponent, getRangeIndexes } from '@syncfusion/ej2-react-spreadsheet';
import type { Props } from '../features/workflows/visual/Content';
import { range, columnLabel, type Picked } from '../features/workflows/visual/selection';
import type { Doc } from './visualPlan';
import { useLanguage } from '../shared/language';
import './visualDocument.css';

type ViewerProps = Props & {
  doc: Doc;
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
function spreadsheetContent(data: string): object {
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
export function VisualDocument({ doc, file, review, active, select, onDisplayed }: ViewerProps) {
  const hr = useLanguage().locale === 'hr';
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const word = useRef<DocumentEditorComponent>(null);
  const book = useRef<SpreadsheetComponent>(null);
  const opening = useRef(false);
  const pointer = useRef(false);
  const restoring = useRef(false);
  const selection = useRef<Picked | undefined>(undefined);
  const commit = () => {
    if (!ready || review || restoring.current) return;
    const p = word.current
      ? wordSelection(word.current, file)
      : book.current
        ? excelSelection(book.current, file)
        : undefined;
    if (p) {
      selection.current = p;
      select(p);
    }
  };
  useEffect(() => {
    if (!ready || review) return;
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
    if (!node || !ready) return;
    const observer = new ResizeObserver(() => {
      word.current?.resize();
      book.current?.resize();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready]);
  useEffect(() => {
    if (!ready || active?.file !== file || selection.current === active) return;
    restoring.current = true;
    const editor = word.current,
      grid = book.current;
    if (editor && active.startOffset && active.endOffset)
      editor.selection.select(active.startOffset, active.endOffset);
    if (grid && active.sheet) {
      const start = columnLabel(active.x) + (active.y + 1);
      const end = columnLabel(active.endX) + (active.endY + 1);
      grid.goTo(active.sheet + '!' + start);
      grid.selectRange(start + ':' + end);
    }
    const frame = requestAnimationFrame(() => {
      restoring.current = false;
    });
    return () => {
      cancelAnimationFrame(frame);
      restoring.current = false;
    };
  }, [active, ready, file]);
  function changed() {
    if (!pointer.current) commit();
  }
  function displayed() {
    if (!opening.current) return;
    opening.current = false;
    setReady(true);
    onDisplayed?.(doc.id, true);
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
        { file: spreadsheetContent(doc.data.data), triggerEvent: true },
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
      data-preview-ready={ready}
      onPointerDownCapture={(e) => {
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
      {doc.data.format === 'sfdt' ? (
        <DocumentEditorComponent
          ref={word}
          id="visual-word"
          height="100%"
          width="100%"
          isReadOnly={true}
          enableSelection={true}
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
          <Inject services={[Selection, SfdtExport, Optimized]} />
        </DocumentEditorComponent>
      ) : (
        <SpreadsheetComponent
          ref={book}
          id="visual-sheet"
          height="100%"
          width="100%"
          created={openBook}
          openComplete={displayed}
          select={changed}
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
      )}
    </div>
  );
}

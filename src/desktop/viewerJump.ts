import type { SpreadsheetComponent } from '@syncfusion/ej2-react-spreadsheet';
import type { DocumentEditorComponent } from '@syncfusion/ej2-react-documenteditor';
import { columnLabel, type Picked } from '../features/workflows/visual/selection';
import type { ViewerPosition } from './viewerPosition';

export type ViewerJump = { target: Picked; sequence: number };

export function selectionKey(p: Picked) {
  return JSON.stringify([
    p.sheet,
    p.x,
    p.y,
    p.endX,
    p.endY,
    p.startOffset,
    p.endOffset,
    p.occurrence,
    p.occurrence ? p.label : undefined,
  ]);
}

// Consume a click once per document, even across viewer eviction. A separate
// click on the same reference should bring it back into view after scrolling.
export function jumpTarget(
  file: string,
  position: ViewerPosition,
  active: Picked | undefined,
  jump: ViewerJump | undefined,
) {
  if (jump?.target.file === file && jump.sequence !== position.lastJump) {
    position.lastJump = jump.sequence;
    position.active = selectionKey(jump.target);
    return jump.target;
  }
  if (active?.file !== file) {
    delete position.active;
    return;
  }
  const key = selectionKey(active);
  if (key === position.active) return;
  position.active = key;
  return active;
}

export function revealWord(editor: DocumentEditorComponent, p: Picked) {
  if (p.occurrence) {
    const search = editor.search;
    const results = search.searchResults;
    const original = [editor.selection.startOffset, editor.selection.endOffset] as const;
    try {
      search.findAll(p.label, 'CaseSensitive');
      if (results.length < p.occurrence) {
        editor.selection.select(...original);
        return false;
      }
      results.index = p.occurrence - 1;
      if (editor.selection.text !== p.label) {
        editor.selection.select(...original);
        return false;
      }
      editor.documentHelper.scrollToPosition(
        editor.selection.start,
        editor.selection.start,
        true,
        true,
      );
      return true;
    } finally {
      results.clear();
    }
  }
  if (!p.startOffset || !p.endOffset) return false;
  const selection = editor.selection;
  selection.select(p.startOffset, p.endOffset);
  // A repeat selection need not fire a selectionChanged event, so explicitly
  // bring the first line into view even when the previous selection is intact.
  editor.documentHelper.scrollToPosition(selection.start, selection.start, true, true);
  return true;
}

export function revealRange(grid: SpreadsheetComponent, p: Picked): (() => void) | undefined {
  const index = grid.sheets.findIndex((s) => s.name === p.sheet);
  if (index < 0) return;
  const first = columnLabel(p.x) + (p.y + 1);
  const last = columnLabel(p.endX) + (p.endY + 1);
  const address = first + ':' + last;
  // EJ2 parses quoted sheet names in qualified addresses, stripping literal
  // apostrophes. Switch by exact index, then navigate using a local address.
  // openComplete can still report a detached scroller while rebuilding a
  // restored sheet. goTo needs the new scroller in the workbook's own DOM.
  const mounted = () => grid.element.contains(grid.getScrollElement());
  if (index === grid.activeSheetIndex && mounted()) {
    grid.goTo(address);
    return;
  }
  let pending = true;
  function cancel() {
    if (!pending) return;
    pending = false;
    if (!grid.isDestroyed) grid.removeEventListener('dataBound', reveal);
  }
  function reveal() {
    if (!pending || (!grid.isDestroyed && !mounted())) return;
    cancel();
    if (!grid.isDestroyed && grid.activeSheetIndex === index) grid.goTo(address);
  }
  grid.addEventListener('dataBound', reveal);
  if (index !== grid.activeSheetIndex) {
    grid.activeSheetIndex = index;
    grid.dataBind();
  }
  return cancel;
}

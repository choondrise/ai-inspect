import type { DocumentEditorComponent } from '@syncfusion/ej2-react-documenteditor';
import type { SpreadsheetComponent } from '@syncfusion/ej2-react-spreadsheet';

// Persist only viewport coordinates and selections, never widgets or document data.
export type ViewerPosition = {
  scroll?: { left: number; top: number };
  word?: { start: string; end: string };
  workbook?: {
    index: number;
    sheets: {
      selectedRange?: string | undefined;
      activeCell?: string | undefined;
      topLeftCell?: string | undefined;
      paneTopLeftCell?: string | undefined;
    }[];
  };
  active?: string;
  lastJump?: number;
};
type Editor = DocumentEditorComponent | null;
type Grid = SpreadsheetComponent | null;
export function surfaces(editor: Editor, grid: Grid) {
  const viewer = editor?.documentHelper?.viewerContainer;
  if (viewer) return { horizontal: viewer, vertical: viewer, scale: 1 };
  const vertical = grid?.getMainContent()?.parentElement;
  const horizontal = grid?.getScrollElement();
  if (horizontal && vertical) return { horizontal, vertical };
  return undefined;
}

export function rememberPosition(position: ViewerPosition, editor: Editor, grid: Grid) {
  if (editor?.isDestroyed || grid?.isDestroyed) return;
  const area = surfaces(editor, grid);
  if (area) position.scroll = { top: area.vertical.scrollTop, left: area.horizontal.scrollLeft };
  if (editor) {
    const s = editor.selection;
    if (s?.start && s.end) position.word = { start: s.startOffset, end: s.endOffset };
  }
  if (grid) {
    position.workbook = {
      index: grid.activeSheetIndex,
      sheets: grid.sheets.map(({ selectedRange, activeCell, topLeftCell, paneTopLeftCell }) => ({
        selectedRange,
        activeCell,
        topLeftCell,
        paneTopLeftCell,
      })),
    };
  }
}

// Restore the sheet before EJ2 constructs the virtualized rows and columns.
// goTo after mount would replace the stored viewport with the selected cell.
export function restoreWorkbook(workbook: unknown, position: ViewerPosition) {
  const prior = position.workbook;
  if (
    !prior ||
    !workbook ||
    typeof workbook !== 'object' ||
    !('sheets' in workbook) ||
    !Array.isArray(workbook.sheets)
  )
    return;
  if (workbook.sheets.length !== prior.sheets.length) return;
  Object.assign(workbook, { activeSheetIndex: prior.index });
  for (const [index, sheet] of workbook.sheets.entries()) {
    if (sheet && typeof sheet === 'object') Object.assign(sheet, prior.sheets[index]);
  }
}
export function restoreScroll(position: ViewerPosition, editor: Editor, grid: Grid) {
  const area = surfaces(editor, grid);
  if (!area || !position.scroll) return;
  area.horizontal.scrollLeft = position.scroll.left;
  area.vertical.scrollTop = position.scroll.top;
}

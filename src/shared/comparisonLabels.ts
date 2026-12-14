export const COMPARISON_LABELS = {
  Comparison: 'Usporedba',
  'Word body': 'Tekst dokumenta Word',
  'Word tables and cells': 'Tablice i ćelije u Wordu',
  'Word headers and footers': 'Zaglavlja i podnožja u Wordu',
  'Excel sheets and cells': 'Listovi i ćelije u Excelu',
  'Embedded images': 'Ugrađene slike',
  'Exact file bytes': 'Usporedba svih bajtova',
  'Reset to proposal': 'Vrati prijedlog',
  'Assistant proposal': 'Prijedlog asistenta',
  'Selected checks must pass for each output':
    'Odabrane provjere moraju proći za svaku izlaznu datoteku',
  'Selected checks passed': 'Odabrane provjere su prošle',
  'Selected checks failed': 'Odabrane provjere nisu prošle',
  'Review all files before publishing. Only the listed checks determine each content match.':
    'Pregledajte sve datoteke prije objave. Podudaranje sadržaja ovisi samo o navedenim provjerama.',
  'Word body excludes tables. Enable the table check to compare each cell in its original position.':
    'Tekst dokumenta ne obuhvaća tablice. Uključite provjeru tablica za usporedbu svake ćelije na izvornom položaju.',
  'Excel checks sheet order, cell addresses, values, formulas and merged cells.':
    'Excel provjerava redoslijed listova, adrese ćelija, vrijednosti, formule i spojene ćelije.',
  'Content checks ignore formatting, timestamps, blank Word paragraphs and cached page numbers. Select images to compare embedded files.':
    'Provjere sadržaja zanemaruju oblikovanje, vremenske oznake, prazne odlomke u Wordu i spremljene brojeve stranica. Odaberite slike za usporedbu ugrađenih datoteka.',
  'Files without a selected text or cell check require identical bytes.':
    'Ako za datoteku nije odabrana provjera teksta ili ćelija, svi bajtovi moraju biti jednaki.',
  'Different bytes': 'Različiti bajtovi',
  Differences: 'Razlike',
} as const;

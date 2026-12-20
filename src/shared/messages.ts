import { LABELS } from './labels';

// Translate trusted application feedback at display time. Never pass document
// names, chat turns, workflow metadata or server-authored review text here.
const messages = new Map<string, string>(
  Object.entries({
    ...LABELS,
    'The server does not accept this Excel format.': 'Poslužitelj ne prihvaća ovaj Excel format.',
    'Visual processing session changed.': 'Sesija vizualne obrade se promijenila.',
    'Select up to 128 files.': 'Odaberite najviše 128 datoteka.',
    'Visual processing inputs exceed 24 MiB.':
      'Ulazne datoteke za vizualnu obradu premašuju 24 MiB.',
    'Start visual processing again.': 'Ponovno pokrenite vizualnu obradu.',
    'No documents were returned. Refine the instructions.':
      'Nema izlaznih dokumenata. Doradite upute.',
    'Visual results must be DOCX, XLS, XLSM or XLSX files up to 24 MiB combined.':
      'Rezultati moraju biti DOCX, XLS, XLSM ili XLSX datoteke ukupne veličine do 24 MiB.',
    'Result verification failed.': 'Provjera rezultata nije uspjela.',
    'Review the current results first.': 'Prvo pregledajte trenutne rezultate.',
    'Approve results before downloading.': 'Odobrite rezultate prije preuzimanja.',
    'Enter a description.': 'Unesite opis.',
    'Use 80 characters or fewer.': 'Upotrijebite najviše 80 znakova.',
    'Enter a draft name.': 'Unesite naziv nacrta.',
    'Use up to 80 characters.': 'Upotrijebite najviše 80 znakova.',
    'Match every output to an uploaded reference or an approved assistant example.':
      'Za svaki rezultat odaberite prenesenu referentnu datoteku ili odobreni primjer asistenta.',
    'Choose at least one test file.': 'Odaberite barem jednu testnu datoteku.',
    'Choose one file per input in the listed order and format.':
      'Odaberite po jednu datoteku za svaki ulaz u navedenom redoslijedu i obliku.',
    'Connection failed.': 'Povezivanje nije uspjelo.',
    'Operation failed.': 'Radnja nije uspjela.',
    'Invalid installation settings or incompatible server response.':
      'Neispravne postavke instalacije ili nekompatibilan odgovor poslužitelja.',
    'Server identity could not be verified. Check the installation settings.':
      'Identitet poslužitelja nije potvrđen. Provjerite postavke instalacije.',
    'File or folder unavailable. Choose it again.':
      'Datoteka ili mapa nije dostupna. Odaberite je ponovno.',
    'A file already exists there. Choose another filename.':
      'Datoteka već postoji. Odaberite drugi naziv.',
    'Not enough space on this drive.': 'Nema dovoljno prostora na ovom disku.',
    'Access denied. Check file permissions.': 'Pristup je odbijen. Provjerite dozvole datoteke.',
    'Close the document or select another location.':
      'Zatvorite dokument ili odaberite drugo mjesto.',
    'The file is in use. Close it and retry.':
      'Datoteka je u upotrebi. Zatvorite je i pokušajte ponovno.',
    'Could not complete the request. Check the server connection and local files.':
      'Zahtjev nije izvršen. Provjerite vezu s poslužiteljem i lokalne datoteke.',
    'Another operation is in progress.': 'Druga je radnja u tijeku.',
    'Invalid installation file.': 'Neispravna instalacijska datoteka.',
    'Select the installation file provided by your administrator.':
      'Odaberite instalacijsku datoteku koju ste dobili od administratora.',
    'Changes saved on this device.': 'Izmjene su spremljene na ovom uređaju.',
    'No result ready.': 'Rezultat još nije spreman.',
    'An operation is already active.': 'Obrada je već u tijeku.',
    'Unexpected report output.': 'Neočekivani rezultat izrade izvještaja.',
    'Download stopped.': 'Preuzimanje je zaustavljeno.',
    'Unlock the operating system keychain to use this installation.':
      'Za upotrebu ove instalacije otključajte spremište ključeva operacijskog sustava.',
    'Select both files again.': 'Ponovno odaberite obje datoteke.',
    'Files share the newest modification time. Choose files manually.':
      'Više datoteka ima isto vrijeme zadnje izmjene. Odaberite ih ručno.',
    'An input changed. Select it again.': 'Ulazna datoteka se promijenila. Odaberite je ponovno.',
    'Incomplete file. Select it again.': 'Datoteka nije potpuna. Odaberite je ponovno.',
    'Unexpected download size.': 'Neočekivana veličina preuzete datoteke.',
    'Download verification failed. Save again.':
      'Provjera preuzete datoteke nije uspjela. Ponovno je spremite.',
    'Multiple inputs have the same file type. Choose files manually to confirm their roles.':
      'Više je ulaznih datoteka iste vrste. Ručno ih odaberite kako biste potvrdili njihove uloge.',
    'Choose files manually. A matching document is unavailable.':
      'Odgovarajući dokument nije dostupan. Odaberite datoteke ručno.',
    'Select up to 128 files at once.': 'Odaberite najviše 128 datoteka odjednom.',
    'Choose supported, nonempty documents.': 'Odaberite podržane dokumente koji nisu prazni.',
    'Choose a file for each role.': 'Odaberite datoteku za svaku ulogu.',
    'Choose the files again.': 'Ponovno odaberite datoteke.',
    'Match each output to a reference.': 'Svakom rezultatu pridružite referentnu datoteku.',
    'Examples exceed the workflow size limit.':
      'Primjeri premašuju dopuštenu veličinu za ovaj postupak.',
    'Example verification failed.': 'Provjera primjera nije uspjela.',
    'No files available.': 'Nema dostupnih datoteka.',
    'Unknown file.': 'Nepoznata datoteka.',
    'Archive exceeds the workflow size limit.':
      'Arhiva premašuje dopuštenu veličinu za ovaj postupak.',
    'Archive verification failed.': 'Provjera arhive nije uspjela.',
    'This result is no longer available.': 'Ovaj rezultat više nije dostupan.',
    'Start a new chat.': 'Započnite novi razgovor.',
    'This conversation has reached the server limit. Start a new chat.':
      'Razgovor je dosegnuo ograničenje poslužitelja. Započnite novi razgovor.',
    'Workflow changed. Refresh workflows.': 'Postupak se promijenio. Osvježite popis postupaka.',
    'Workflow deleted.': 'Postupak je izbrisan.',
    'Changes saved.': 'Izmjene su spremljene.',
    'Unexpected clarification.': 'Neočekivani zahtjev za pojašnjenjem.',
    'Generate examples first.': 'Najprije izradite primjere.',
    'Set up trial first.': 'Najprije pripremite probu.',
    'Trial files changed. Run a new trial.':
      'Datoteke za probu su promijenjene. Pokrenite novu probu.',
    'Review a completed trial first.': 'Najprije pregledajte dovršenu probu.',
    'Workflow published.': 'Postupak je objavljen.',
    'Server certificate changed. Contact the installer.':
      'Certifikat poslužitelja se promijenio. Obratite se osobi koja je instalirala aplikaciju.',
    'Server timeout. Check the connection.':
      'Isteklo je vrijeme čekanja na poslužitelj. Provjerite vezu.',
    'Authentication required. Check the installation settings.':
      'Potrebna je provjera identiteta. Provjerite postavke instalacije.',
    'Server busy or request changed. Refresh workflows.':
      'Poslužitelj je zauzet ili se zahtjev promijenio. Osvježite popis postupaka.',
    'This result has expired.': 'Ovaj je rezultat istekao.',
    'These files exceed the server limit.': 'Ove datoteke premašuju ograničenje poslužitelja.',
    'Check the workbook, template and date.': 'Provjerite radnu knjigu, predložak i datum.',
    'The server is out of working space.': 'Na poslužitelju nema dovoljno prostora za obradu.',
    'The server could not complete the request.': 'Poslužitelj nije uspio izvršiti zahtjev.',
    'Unexpected response size.': 'Neočekivana veličina odgovora.',
    'The server needs an update or its report worker is unavailable.':
      'Poslužitelj treba ažurirati ili usluga izrade izvještaja nije dostupna.',
    'The server could not confirm document isolation. Processing stopped. Contact the server operator.':
      'Poslužitelj nije mogao potvrditi izolaciju dokumenta. Obrada je zaustavljena. Obratite se administratoru poslužitelja.',
    'The isolated worker ran out of memory.': 'U izoliranom okruženju ponestalo je memorije.',
    'Sign in to ChatGPT on the server to use authoring. Saved workflows remain available.':
      'Za izradu postupaka prijavite se u ChatGPT na poslužitelju. Spremljeni postupci i dalje su dostupni.',
    'The required Codex model is unavailable for this account. Check server access.':
      'Potreban model Codexa nije dostupan ovom računu. Provjerite pristup poslužitelju.',
    'The server could not verify Codex access. Try again later.':
      'Poslužitelj nije uspio provjeriti pristup Codexu. Pokušajte kasnije.',
    'Codex access changed. Check the connected account before retrying.':
      'Pristup Codexu se promijenio. Provjerite povezani račun prije ponovnog pokušaja.',
    'Preparation stopped because the same failing solution was proposed twice. Refine the workflow in chat.':
      'Priprema je zaustavljena jer je dvaput predloženo isto neuspješno rješenje. Doradite postupak u razgovoru.',
    'The draft failed its checks after three attempts. Review the inputs and refine the workflow in chat.':
      'Nacrt ni nakon tri pokušaja nije prošao provjere. Pregledajte ulazne datoteke i doradite postupak u razgovoru.',
    'The server needs more available memory. Try again later.':
      'Poslužitelju je potrebno više slobodne memorije. Pokušajte kasnije.',
    'Processing stopped to protect the server’s memory reserve.':
      'Obrada je zaustavljena kako bi se sačuvala memorijska rezerva poslužitelja.',
    'The document operation exceeded its time limit.':
      'Obrada dokumenta premašila je vremensko ograničenje.',
    'The document operation exceeded its memory limit.':
      'Obrada dokumenta premašila je memorijsko ograničenje.',
    'The operation requested access outside its allowed scope.':
      'Radnja je zatražila pristup izvan dopuštenog opsega.',
    'The server restarted. The task was interrupted and was not resubmitted.':
      'Poslužitelj se ponovno pokrenuo. Zadatak je prekinut i nije ponovno poslan.',
    'A workflow check failed. Review the input files and workflow requirements.':
      'Provjera postupka nije uspjela. Pregledajte ulazne datoteke i uvjete postupka.',
    'Server status unknown. Refresh workflows and check the job before running again.':
      'Stanje poslužitelja nije poznato. Osvježite popis postupaka i provjerite zadatak prije ponovnog pokretanja.',
    'Invalid output manifest.': 'Neispravan popis izlaznih datoteka.',
    'Refresh workflows. This project is unavailable.':
      'Osvježite popis postupaka. Ovaj projekt nije dostupan.',
    'Insufficient server capacity for the selected files.':
      'Poslužitelj nema dovoljno kapaciteta za odabrane datoteke.',
    'Comparison unavailable. Refresh workflows.':
      'Usporedba nije dostupna. Osvježite popis postupaka.',
    'File contents changed. Reselect inputs.':
      'Sadržaj datoteke se promijenio. Ponovno odaberite ulazne datoteke.',
    'Run cancelled.': 'Pokretanje je otkazano.',
    'The job finished before it could be stopped.':
      'Zadatak je dovršen prije nego što je mogao biti zaustavljen.',
    'Cancellation could not be confirmed. Refresh before running again.':
      'Prekid nije potvrđen. Osvježite popis prije ponovnog pokretanja.',
    'Another workflow is running.': 'Drugi je postupak u tijeku.',
    'The job did not start. Refresh workflows.':
      'Zadatak se nije pokrenuo. Osvježite popis postupaka.',
    'Report failed. Check the workbook, template and project.':
      'Izrada izvještaja nije uspjela. Provjerite radnu knjigu, predložak i projekt.',
    'The server could not complete this task. Check the inputs and server account.':
      'Poslužitelj nije dovršio zadatak. Provjerite ulazne datoteke i račun poslužitelja.',
    'Upload stopped.': 'Prijenos je zaustavljen.',
  }),
);

export function croatianMessage(text: string) {
  const fixed = messages.get(text);
  if (fixed) return fixed;
  return text
    .replace(/^Choose a (\.[a-z]+) file\.$/i, 'Odaberite datoteku vrste $1.')
    .replace(/^Choose a (\.[a-z]+) file for /i, 'Odaberite datoteku vrste $1 za ')
    .replace(/^Select a nonempty (\.[a-z]+) file\.$/i, 'Odaberite nepraznu datoteku vrste $1.')
    .replace(
      /^Use a file name ending in (\.[a-z]+)\.$/i,
      'Upotrijebite naziv datoteke koji završava na $1.',
    )
    .replace(
      /^No matching (\.[a-z]+) file\. Choose files manually\.$/i,
      'Nema odgovarajuće datoteke vrste $1. Odaberite datoteke ručno.',
    )
    .replace(/^Choose a reference for /, 'Odaberite referentnu datoteku za ')
    .replace(
      /^Saved (\d+) of (\d+)\. (Not saved: )?/u,
      (_, saved: string, total: string, missing: string | undefined) =>
        'Spremljeno ' + saved + ' od ' + total + '. ' + (missing ? 'Nije spremljeno: ' : ''),
    );
}

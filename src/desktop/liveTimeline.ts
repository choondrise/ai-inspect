import type { ProgressStage, Status } from './contract';
import type { ActivityTimeline } from '../shared/ActivityFeedback';
import { completion, type WaitScreen } from '../shared/railSettings';

type Copy = readonly [string, string];
type Translation = readonly [string, string, string, string];
const labels: Record<ProgressStage, Translation> = {
  initializing: [
    'Starting',
    'Pokretanje',
    'The server is preparing the workspace.',
    'Poslužitelj priprema radni prostor.',
  ],
  'reading-documents': [
    'Checking inputs',
    'Provjera ulaza',
    'The server is reading the structure of the supplied files.',
    'Poslužitelj čita strukturu dostavljenih datoteka.',
  ],
  planning: [
    'Planning the steps',
    'Planiranje koraka',
    'I’m working out how to apply your instructions.',
    'Razrađujem kako primijeniti vaše upute.',
  ],
  'processing-documents': [
    'Processing files',
    'Obrada datoteka',
    'The server is processing the supplied files.',
    'Poslužitelj obrađuje dostavljene datoteke.',
  ],
  repairing: [
    'Revising the approach',
    'Dorada postupka',
    'An earlier attempt needs a correction. I’m revising the steps before trying again.',
    'Prethodni pokušaj zahtijeva ispravak. Dorađujem korake prije novog pokušaja.',
  ],
  'checking-result': [
    'Checking the result',
    'Provjera rezultata',
    'I’m checking the result against your instructions.',
    'Provjeravam odgovara li rezultat vašim uputama.',
  ],
  comparing: [
    'Comparing results',
    'Usporedba rezultata',
    'The server is applying your selected checks to the outputs and their references.',
    'Poslužitelj uspoređuje izlazne i referentne datoteke prema odabranim provjerama.',
  ],
  summarizing: [
    'Preparing a summary',
    'Priprema sažetka',
    'The assistant is summarizing the result.',
    'Asistent sažima rezultat.',
  ],
  'reading-images': [
    'Reading images',
    'Pregled slika',
    'The assistant is examining the images for this request.',
    'Asistent pregledava slike za ovaj zahtjev.',
  ],
  trial: [
    'Testing the workflow',
    'Testiranje automatizacije',
    'The server is running the draft on the example inputs.',
    'Poslužitelj pokreće nacrt na primjerima ulaznih datoteka.',
  ],
  responding: [
    'Preparing a reply',
    'Priprema odgovora',
    'I’m preparing a response to your message.',
    'Pripremam odgovor na vašu poruku.',
  ],
};

function eventCopy(screen: WaitScreen, stage: ProgressStage, hr: boolean): Copy {
  if (screen === 'setupWait' && stage === 'planning')
    return hr
      ? ['Izrada automatizacije', 'Pripremam korake i provjere za buduća pokretanja.']
      : ['Building the workflow', 'I’m preparing reusable steps and checks for future runs.'];
  if (screen === 'setupWait' && stage === 'checking-result')
    return hr
      ? ['Provjera primjera', 'Provjeravam može li automatizacija ponoviti primjer.']
      : ['Checking the example', 'I’m checking whether the workflow can reproduce the example.'];
  if (screen === 'reviewWait' && stage === 'processing-documents')
    return hr
      ? ['Izrada izlaznih datoteka', 'Poslužitelj pokreće nacrt s probnim ulazima.']
      : ['Generating outputs', 'The server is running the draft on your test inputs.'];
  const [title, localTitle, text, localText] = labels[stage];
  return hr ? [localTitle, localText] : [title, text];
}

function nextSteps(screen: WaitScreen, stage: ProgressStage | undefined, hr: boolean) {
  if (screen === 'replyWait') return [];
  if (screen === 'reviewWait')
    return [
      ...(!stage || stage === 'initializing' || stage === 'reading-documents'
        ? [hr ? 'Izrada izlaznih datoteka' : 'Generate outputs']
        : []),
      ...(stage !== 'comparing' ? [hr ? 'Usporedba rezultata' : 'Compare results'] : []),
      hr ? 'Pregled rezultata' : 'Review results',
    ];
  return [
    ...(!stage || stage === 'initializing' || stage === 'planning' || stage === 'repairing'
      ? [hr ? 'Testiranje automatizacije' : 'Test the workflow']
      : []),
    ...(stage !== 'checking-result'
      ? [hr ? 'Provjera primjera' : 'Check against the example']
      : []),
    hr ? 'Odabir probnih datoteka' : 'Choose test files',
  ];
}

function localCopy(status: Status | undefined, hr: boolean): Copy {
  switch (status?.stage) {
    case 'uploading':
      return hr
        ? ['Prijenos datoteka', 'Šaljem odabrane datoteke na poslužitelj.']
        : ['Uploading files', 'Sending the selected files to your server.'];
    case 'stopping':
      return hr
        ? ['Zaustavljanje', 'Čekam potvrdu poslužitelja.']
        : ['Stopping', 'Waiting for the server to confirm cancellation.'];
    case 'running':
      return hr
        ? ['Obrada je u tijeku', 'Čekam sljedeću obavijest poslužitelja.']
        : ['In progress', 'Waiting for the next update from the server.'];
    default:
      return hr
        ? ['Slanje zahtjeva', 'Čekam odgovor poslužitelja.']
        : ['Starting request', 'Waiting for the server to respond.'];
  }
}

export function liveTimeline(
  screen: WaitScreen,
  status: Status | undefined,
  elapsed: number,
  done: boolean,
  hr: boolean,
): ActivityTimeline {
  const events = status?.progress ?? [];
  const rows: ActivityTimeline['current'][] = events.map((event) => {
    const [title, text] = eventCopy(screen, event.stage, hr);
    return { id: event.seq, at: event.at, title, text };
  });
  const stopping = status?.stage === 'stopping';
  if (done || stopping || !rows.length) {
    const [title, text] = done ? completion[screen][hr ? 'hr' : 'en'] : localCopy(status, hr);
    rows.push({
      id: done ? -2 : stopping ? -1 : 0,
      at: done || stopping ? elapsed : 0,
      title,
      text,
    });
  }
  const current = rows.pop()!;
  return {
    source: screen === 'reviewWait' ? 'server' : 'codex',
    done,
    current,
    history: screen === 'replyWait' ? rows.slice(-2) : rows,
    upcoming: done || stopping ? [] : nextSteps(screen, events.at(-1)?.stage, hr),
  };
}

import { completion } from '../../shared/railSettings';
import type { Message } from './Authoring';
import type { ActivityTimeline } from '../../shared/ActivityFeedback';
import type { WaitScreen } from '../../shared/railSettings';

// Only the offline review advances by time. Live clients need confirmed job events.
const samples = {
  replyWait: [
    [
      0,
      'Reading your request',
      'Čitanje zahtjeva',
      'I’m reading your request in the context of this conversation.',
      'Čitam vaš zahtjev u kontekstu razgovora.',
    ],
    [
      6,
      'Planning a reply',
      'Priprema odgovora',
      'I’m working out the steps and how to verify the result. I’ll summarize them here.',
      'Razrađujem korake i način provjere rezultata. Ovdje ću ih sažeti.',
    ],
    [
      11,
      'Organizing the steps',
      'Razvrstavanje koraka',
      'I’m separating the actions from the checks so you can review each part.',
      'Odvajam radnje od provjera kako biste mogli pregledati svaki dio.',
    ],
    [
      16,
      'Drafting the reply',
      'Pisanje odgovora',
      'I’m putting the steps in order and adding a check for each result.',
      'Slažem korake po redu i dodajem provjeru svakog rezultata.',
    ],
    [
      22,
      'Checking the steps',
      'Provjera koraka',
      'I’m checking the proposed steps against your instructions before replying.',
      'Prije odgovora provjeravam odgovaraju li predloženi koraci vašim uputama.',
    ],
  ],
  setupWait: [
    [
      0,
      'Building the workflow',
      'Izrada automatizacije',
      'I’m turning the agreed steps into a reusable workflow. I’ll test it on the example next.',
      'Pretvaram dogovorene korake u automatizaciju. Zatim ću je isprobati na primjeru.',
    ],
    [
      5,
      'Preparing checks',
      'Priprema provjera',
      'I’m selecting checks that fit the expected outputs.',
      'Odabirem provjere za očekivane izlazne datoteke.',
    ],
    [
      9,
      'Preparing the example',
      'Priprema primjera',
      'I’m separating the test inputs from the example outputs.',
      'Odvajam probne ulaze od primjera izlaznih datoteka.',
    ],
    [
      12,
      'Testing the workflow',
      'Testiranje automatizacije',
      'I’m running the workflow on the example inputs.',
      'Pokrećem automatizaciju na primjerima ulaznih datoteka.',
    ],
    [
      18,
      'Checking the example',
      'Provjera primjera',
      'I’m comparing the test result with the original example.',
      'Uspoređujem rezultat testa s izvornim primjerom.',
    ],
    [
      60,
      'Revising the workflow',
      'Dorada automatizacije',
      'The first test didn’t pass. I’m revising the workflow before trying again.',
      'Prvi test nije uspio. Dorađujem automatizaciju prije novog pokušaja.',
    ],
    [
      80,
      'Testing again',
      'Ponovno testiranje',
      'I’m testing the revised workflow against the same example.',
      'Testiram dorađenu automatizaciju na istom primjeru.',
    ],
  ],
  reviewWait: [
    [
      0,
      'Receiving test files',
      'Zaprimanje probnih datoteka',
      'The server is receiving the inputs and references you selected.',
      'Poslužitelj zaprima odabrane ulazne i referentne datoteke.',
    ],
    [
      3,
      'Checking inputs',
      'Provjera ulaza',
      'The server is checking the inputs against the workflow requirements.',
      'Poslužitelj provjerava odgovaraju li ulazne datoteke zahtjevima automatizacije.',
    ],
    [
      6,
      'Generating outputs',
      'Izrada izlaznih datoteka',
      'The server is running the draft on your test inputs. It will compare the outputs with your references.',
      'Poslužitelj pokreće nacrt s probnim ulazima. Usporedit će rezultate s vašim referentnim datotekama.',
    ],
    [
      10,
      'Checking outputs',
      'Provjera izlaznih datoteka',
      'The server is checking that the workflow produced the expected files.',
      'Poslužitelj provjerava je li automatizacija izradila očekivane datoteke.',
    ],
    [
      14,
      'Comparing results',
      'Usporedba rezultata',
      'The outputs are ready. The server is applying your selected checks before showing any differences.',
      'Izlazne datoteke su spremne. Poslužitelj provodi odabrane provjere prije prikaza razlika.',
    ],
  ],
} as const;

// Only predictable milestones belong in the plan. Repairs enter history on receipt.
function planned(screen: WaitScreen, at: number, hr: boolean) {
  if (screen === 'replyWait') return [];
  if (screen === 'reviewWait')
    return [
      ...(at < 6 ? [hr ? 'Izrada izlaznih datoteka' : 'Generate outputs'] : []),
      ...(at < 14 ? [hr ? 'Usporedba rezultata' : 'Compare results'] : []),
      hr ? 'Pregled rezultata' : 'Review results',
    ];
  return [
    ...(at < 12 ? [hr ? 'Testiranje automatizacije' : 'Test the workflow'] : []),
    ...(at === 60 ? [hr ? 'Ponovno testiranje' : 'Test again'] : []),
    ...(at < 18 || at >= 60 ? [hr ? 'Provjera primjera' : 'Check against the example'] : []),
    hr ? 'Odabir probnih datoteka' : 'Choose test files',
  ];
}

export function simulatedTimeline(
  screen: WaitScreen,
  seconds: number,
  hr: boolean,
  done = false,
  scale = 1,
): ActivityTimeline {
  const events: ActivityTimeline['current'][] = samples[screen]
    .filter(([at]) => at <= seconds)
    .map(([at, title, localTitle, en, local]) => ({
      at: Math.floor(at / scale),
      title: hr ? localTitle : title,
      text: hr ? local : en,
    }));
  if (done) {
    const [title, text] = completion[screen][hr ? 'hr' : 'en'];
    events.push({ at: Math.floor(seconds / scale), title, text });
  }
  const current = events.pop();
  if (!current) throw new RangeError('Preview time must start at zero');
  return {
    source: screen === 'reviewWait' ? 'server' : 'codex',
    current,
    history: screen === 'replyWait' ? events.slice(-2) : events,
    done,
    upcoming: done
      ? []
      : planned(screen, samples[screen].filter(([at]) => at <= seconds).at(-1)?.[0] ?? 0, hr),
  };
}

export function exampleConversation(hr: boolean): Message[] {
  return [
    {
      role: 'You',
      text: hr
        ? 'Možeš li sažeti korake i objasniti kako ćemo provjeriti rezultat?'
        : 'Can you summarize the steps and explain how we’ll verify the result?',
    },
    {
      role: 'Assistant',
      text: hr
        ? 'Provjerit ćemo ulaze, izraditi izlazne datoteke i usporediti ih s vašim primjerima. Odaberite probne datoteke i provjere u postavkama probe.'
        : 'We’ll check the inputs, generate the outputs and compare them with your examples. In trial setup, choose your test files and the checks to apply.',
    },
  ];
}

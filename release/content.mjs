// Parallel sections keep the same navigation and retention terms in both languages.
export const english = {
  code: 'en',
  language: 'English',
  support: 'Support',
  privacy: 'Privacy policy',
  skip: 'Skip to content',
  navigation: 'Help and privacy',
  draft: 'Draft for review. Publisher and data protection details still need approval.',
  unavailable: 'Public contact pending',
  contact: 'Contact the developer',
  supportIntro:
    'Start with the connection file from your administrator. You can run existing workflows without signing in to ChatGPT.',
  help: [
    [
      'Connect to your server',
      'Choose Configure connection and open the file your administrator gave you. Keep this file private. If the certificate changes or you cannot connect, ask the administrator to check the server before replacing the file.',
    ],
    [
      'Find a workflow',
      'Choose Refresh workflows beside the search box. If the list is still empty, clear your search and use Settings → Check connection. Ask your administrator which workflows are available on this server.',
    ],
    [
      'Save a result',
      'Choose Save or Save all and select a writable destination. Save finished files within 24 hours. If Word or Excel has locked the destination, close the file or choose another name. Review the saved documents before using them.',
    ],
    [
      'Get help with authoring',
      'Choose Settings → Check account to verify access. Your administrator can confirm whether your server supports AI authoring. Use Settings → Replay walkthrough for a guided example.',
    ],
  ],
  report: 'Report inappropriate AI content',
  how: 'Email the developer with the subject “AI Inspect · Inappropriate AI content”. Include the app version from Settings, the approximate time and a brief description of the concern. For technical help, describe the last step that worked and what you expected next.',
  warning:
    'Leave out names, private documents, chat transcripts, passwords, codes and connection files. The email link opens your mail app. You decide what to send.',
  privacyIntro:
    'You select the files to process. AI Inspect sends them to your configured server. Using AI authoring can also share document contents with OpenAI.',
  sections: [
    [
      'On your computer',
      'AI Inspect reads selected files and can check filenames and modification times in a folder you choose to suggest recent files. It stores connection details, folder preferences and local workflow edits using operating system encryption. Keep the original connection file secure. You control the files you save and any copies your storage provider syncs.',
    ],
    [
      'On your configured server',
      'The desktop uses authenticated HTTPS to send file information, selected documents, instructions and workflow settings for processing and verification. The server stores inputs, outputs, job records and trial evidence. Its operator and hosting provider may have administrative access. Publishing shares the workflow with users of that server.',
    ],
    [
      'When you use AI',
      'The server uses OpenAI to answer questions, prepare workflows and help repair them. This can involve messages, attachments, earlier examples, failed inputs and execution feedback. The connected AI account credentials stay on the server. Review your organisation’s rules and the account’s data controls before sending anything. Only share material you are authorised to use. Check generated results yourself.',
    ],
    [
      'What expires',
      'Server cleanup normally covers idle uploads after one hour, routine jobs and idle authoring after 24 hours, failed or interrupted jobs and unpublished trials or preparation after 48 hours, and job events after 30 days. Cancelled files are eligible for cleanup once work stops. Active transfers, related trials, conversations or repairs can extend these periods.',
    ],
    [
      'What stays',
      'Deleting a draft clears its local session content. Server records follow their own cleanup schedule. The server keeps a small receipt to prevent duplicate execution. Published versions and supporting examples can remain archived after catalog deletion, with no automatic expiry. Contact the operator about removing archived material or replacing stored credentials.',
    ],
    [
      'This site and support',
      'These pages contain no tracking scripts, cookies or upload forms. The host can receive your IP address and request metadata when serving a page. If you email support, the developer and mail providers process your address and what you send to answer your request or investigate reported content.',
    ],
    [
      'Your choices and rights',
      'Ask your organisation about data held on its server. For help or questions about support records, email the developer. You can request access, correction, deletion, restriction or portability and object where applicable. You can withdraw consent where processing relies on it and complain to your local data protection authority.',
    ],
  ],
  operator: 'Who is responsible and how data is handled',
  pending:
    'Awaiting the operator’s approved contact details, legal grounds, service providers, transfer arrangements and retention terms.',
};

export const croatian = {
  code: 'hr',
  language: 'Hrvatski',
  support: 'Podrška',
  privacy: 'Pravila privatnosti',
  skip: 'Prijeđi na sadržaj',
  navigation: 'Pomoć i privatnost',
  draft: 'Nacrt za pregled. Podatke o izdavaču i zaštiti podataka još treba odobriti.',
  unavailable: 'Kontakt još nije potvrđen',
  contact: 'Obratite se razvojnom timu',
  supportIntro:
    'Za početak je potrebna datoteka za povezivanje koju ćete dobiti od administratora. Postojeće postupke možete pokretati bez prijave u ChatGPT.',
  help: [
    [
      'Povezivanje s poslužiteljem',
      'Odaberite Postavi vezu i otvorite datoteku koju ste dobili od administratora. Čuvajte je na sigurnom. Ako se certifikat promijeni ili veza ne radi, prije zamjene datoteke zatražite da administrator provjeri poslužitelj.',
    ],
    [
      'Pronalaženje postupka',
      'Uz polje za pretraživanje odaberite Osvježi postupke. Ako je popis i dalje prazan, očistite polje i odaberite Postavke → Provjeri vezu. Pitajte administratora koji su postupci dostupni na poslužitelju.',
    ],
    [
      'Spremanje rezultata',
      'Odaberite Spremi ili Spremi sve pa odaberite mapu u koju možete pisati. Spremite rezultate u roku od 24 sata. Ako Word ili Excel drži datoteku otvorenom, zatvorite je ili odaberite drugi naziv. Prije uporabe pregledajte spremljene dokumente.',
    ],
    [
      'Pomoć pri izradi',
      'Odaberite Postavke → Provjeri račun za provjeru pristupa. Administrator može potvrditi podržava li poslužitelj izradu postupaka uz pomoć umjetne inteligencije. Za vođeni primjer odaberite Postavke → Ponovno pokreni vodič.',
    ],
  ],
  report: 'Prijava neprimjerenog sadržaja umjetne inteligencije',
  how: 'Pošaljite razvojnom timu poruku e-pošte s predmetom „AI Inspect · Neprimjeren sadržaj umjetne inteligencije”. Navedite verziju aplikacije iz Postavki, približno vrijeme i kratak opis problema. Za tehničku pomoć opišite posljednji uspješan korak i što ste nakon njega očekivali.',
  warning:
    'Izostavite imena, privatne dokumente, razgovore, lozinke, kodove i datoteke za povezivanje. Poveznica otvara aplikaciju za e-poštu. Vi odlučujete što ćete poslati.',
  privacyIntro:
    'Vi birate datoteke za obradu. AI Inspect ih šalje na vaš poslužitelj. Pri izradi postupaka uz pomoć umjetne inteligencije i OpenAI može primiti sadržaj dokumenata.',
  sections: [
    [
      'Na računalu',
      'AI Inspect čita odabrane datoteke i može provjeriti nazive i vrijeme izmjene u odabranoj mapi radi predlaganja najnovijih datoteka. Podatke za povezivanje, odabir mapa i lokalne izmjene postupaka pohranjuje uz šifriranje operacijskog sustava. Zaštitite izvornu datoteku za povezivanje. Vi upravljate spremljenim datotekama i kopijama koje sinkronizira pružatelj usluge pohrane.',
    ],
    [
      'Na vašem poslužitelju',
      'Aplikacija za obradu i provjeru šalje podatke o datotekama, odabrane dokumente, upute i postavke postupka putem HTTPS veze s provjerom autentičnosti. Poslužitelj pohranjuje ulazne i izlazne datoteke, zapise o obradi i dokaze o probi. Administrator i pružatelj usluge smještaja mogu imati administrativni pristup. Objavljeni postupak dostupan je korisnicima tog poslužitelja.',
    ],
    [
      'Pri uporabi umjetne inteligencije',
      'Poslužitelj upotrebljava usluge tvrtke OpenAI za odgovore, pripremu i popravak postupaka. Obrada može obuhvatiti poruke, privitke, ranije primjere, ulazne datoteke neuspjelih obrada i povratne informacije o izvršavanju. Vjerodajnice povezanog računa ostaju na poslužitelju. Prije slanja provjerite pravila svoje organizacije i postavke privatnosti računa. Dijelite samo sadržaj za čiju uporabu imate ovlaštenje. Provjerite dobivene rezultate.',
    ],
    [
      'Rokovi čuvanja',
      'Poslužitelj u pravilu uklanja neaktivne prijenose nakon jednog sata, uobičajene obrade i neaktivne razgovore nakon 24 sata, neuspjele i prekinute obrade te neobjavljene probe i pripreme nakon 48 sati, a zapise o događajima nakon 30 dana. Datoteke otkazanih obrada mogu se ukloniti po zaustavljanju. Aktivni prijenosi, povezane probe, razgovori i popravci mogu produljiti te rokove.',
    ],
    [
      'Podaci koji ostaju',
      'Brisanjem nacrta uklanja se njegov lokalni sadržaj. Za zapise na poslužitelju vrijede zasebni rokovi. Poslužitelj čuva kratku potvrdu radi sprječavanja ponovnog izvršavanja. Objavljene verzije i pripadajući primjeri mogu ostati u arhivi bez automatskog isteka i nakon brisanja iz kataloga. Za uklanjanje arhiviranog sadržaja ili zamjenu vjerodajnica obratite se administratoru.',
    ],
    [
      'Ove stranice i podrška',
      'Ove stranice ne sadrže skripte za praćenje, kolačiće ni obrasce za prijenos datoteka. Pri otvaranju stranice pružatelj usluge smještaja može primiti vašu IP adresu i podatke o zahtjevu. Ako se obratite podršci, razvojni tim i pružatelji usluge e-pošte obrađuju vašu adresu i sadržaj poruke radi odgovora ili provjere prijavljenog sadržaja.',
    ],
    [
      'Vaš izbor i prava',
      'Za podatke na poslužitelju obratite se svojoj organizaciji. Za pomoć ili pitanja o zapisima podrške pošaljite poruku razvojnom timu. Možete zatražiti pristup, ispravak, brisanje, ograničenje obrade ili prenosivost te uložiti prigovor kad je to primjenjivo. Ako se obrada temelji na privoli, možete je povući. Možete podnijeti pritužbu nadležnom tijelu za zaštitu osobnih podataka.',
    ],
  ],
  operator: 'Odgovornost i obrada podataka',
  pending:
    'Čeka se potvrda podataka za kontakt, pravnih osnova, pružatelja usluga, uvjeta prijenosa i rokova čuvanja.',
};

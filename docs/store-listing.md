# AI Inspect Store listing and reviewer notes

Use the approved name in both languages. These are drafts for a public listing. Verify server availability, separate costs, access instructions and the support contacts before submission. Leave the first release's What's new field empty. Enter website addresses in their designated fields. See [Microsoft's listing guidance](https://learn.microsoft.com/windows/apps/publish/publish-your-app/msix/add-and-edit-store-listing-info).

## Partner Center fields

- Publisher display name is **Code Inspect**. Match the verified Partner Center identity before packaging.
- Choose **Free** for the public download. Server access and AI subscriptions are separate.
- Planned support URL is `https://www.codeinspect.hr/ai-inspect/`.
- Planned privacy URL is `https://www.codeinspect.hr/ai-inspect/privacy.html`.
- Verify both pages are live before submission. Use the monitored mailbox from `AI_INSPECT_SUPPORT_EMAIL`.

## English

### Short description

Run document workflows on your organisation’s AI Inspect server. Create new ones with generative AI and check their results against examples. Requires a server connection file.

### Description

AI Inspect is free to download. You need access to a dedicated AI Inspect server. Before installing, ask your administrator for a connection file. Internet access is required. Server services and AI subscriptions may cost extra.

Turn recurring document work into a repeatable process. For example, choose an Excel workbook and a previous Word report, confirm the date and run your organisation’s reporting workflow. Save the result where you choose and check it before sharing.

You can run existing workflows without signing in to ChatGPT. Optional authoring uses live generative AI from OpenAI and requires server support and a connected ChatGPT account with Codex access. Prompts and document contents can be shared with OpenAI. Use only material you are authorised to process.

Describe a task, refine an example and run a separate trial against expected files. Review the differences and approve the workflow before publishing it to your team’s server. AI can make mistakes. Automated checks only cover the rules you select.

### Features

- Select files manually or confirm recent suggestions from a saved folder.
- Compare generated files with expected results before publication.
- Work in English or Croatian and replay the guided tour.

## Hrvatski

### Kratak opis

Pokrećite postupke obrade dokumenata na poslužitelju AI Inspect svoje organizacije. Izradite nove uz pomoć generativne umjetne inteligencije i provjerite rezultate na primjerima. Potrebna je datoteka za povezivanje.

### Opis

Aplikaciju AI Inspect možete besplatno preuzeti. Za uporabu je potreban pristup namjenskom poslužitelju AI Inspect. Prije instalacije zatražite datoteku za povezivanje od administratora. Potrebna je internetska veza. Usluge poslužitelja i pretplate za umjetnu inteligenciju mogu se dodatno naplaćivati.

Pojednostavnite poslove s dokumentima koje često ponavljate. Primjerice, odaberite radnu knjigu programa Excel i prethodni izvještaj u Wordu, potvrdite datum i pokrenite postupak izrade izvještaja svoje organizacije. Spremite rezultat na željeno mjesto i provjerite ga prije dijeljenja.

Postojeće postupke možete pokretati bez prijave u ChatGPT. Neobavezna izrada postupaka upotrebljava generativnu umjetnu inteligenciju tvrtke OpenAI u stvarnom vremenu. Potrebni su podrška poslužitelja i povezan račun za ChatGPT s pristupom alatu Codex. Upiti i sadržaj dokumenata mogu se poslati tvrtki OpenAI. Obrađujte samo materijale za koje imate ovlaštenje.

Opišite zadatak, doradite primjer i provedite zasebnu probu s očekivanim datotekama. Pregledajte razlike i odobrite postupak prije objave na poslužitelju svojeg tima. Umjetna inteligencija može pogriješiti. Automatske provjere obuhvaćaju samo odabrana pravila.

### Značajke

- Ručno odaberite datoteke ili potvrdite prijedloge nedavnih datoteka iz spremljene mape.
- Usporedite izrađene datoteke s očekivanim rezultatima prije objave.
- Odaberite hrvatski ili engleski i po potrebi ponovno pokrenite vodič.

## Certification notes template

Use the following in the private certification field only. Replace the three placeholders there. Provide working access throughout review and retests under [Store policy 10.3](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#103-product-is-testable). Rehearse on an isolated server with a clean Windows profile. Never include a client's connection file or personal AI credentials. Disclose generative AI separately in Partner Center.

> Obtain the evaluation connection file at [secure review access] and the synthetic examples at [review kit]. Contact [monitored support email] if access fails. The evaluation server must have a working, authorised AI session for the authoring test.
>
> The full-trust desktop process provides native file dialogs, local folder suggestions, OS-protected connection settings and authenticated HTTPS to the configured server. It sends selected files to the server for processing. Authoring uses live generative AI from OpenAI.
>
> 1. Choose Configure connection and import the evaluation file. Complete or skip the walkthrough.
> 2. Run Weekly inspection report · WE-KR with Progress.xlsx, Prior report.docx and 27 November 2026. Save to an empty folder. Open the result in Word and compare with Expected report.docx. Expect WI/150/10-2026, 27.11.2026 and 50% for tank welding. Photos are outside this test.
> 3. In Authoring attach Names.txt and send “Create one UTF-8 text file called Uppercase.txt containing each line in uppercase. Preserve LF line endings and the final newline. No extra text in the file.” Check for RUBY and SILVER. Open Report response on the assistant reply to inspect the reporting instructions.
> 4. Choose Set up trial, select Trial.txt and use Expected.txt as a custom reference. Generate and compare. Expect AMBER and PINE. Review any discrepancy. Publish only to the disposable evaluation server.
> 5. Open Settings → Help and privacy. Verify the developer contact and privacy notice. Replay the walkthrough and try both languages.

After review, revoke the evaluation credentials, sign out the evaluation account and retire its data under the approved retention policy. Record the package digest, server release, reviewer journey result and revocation privately.

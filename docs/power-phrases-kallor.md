# Power Phrases — källor och verifiering

Underlag för `lib/power-phrases.ts`. Varje faktapåstående i biblioteket ska gå att spåra hit. Det som inte finns i listan under "Verifierat" ska inte användas som fakta.

## Verifierat (primärkälla öppnad)

| Källa | Vad som verifierades | Hämtad |
|---|---|---|
| Konsumentverket, "Utsatt för ID-stöld – gör så här" (konsumentverket.se/konsumentratt/utsatt-for-id-stold/) | Checklistan i åtta steg: anmäl till polisen, kontakta banken, spärra personnummer hos kreditupplysningsföretagen, spärra id-kort eller körkort, bestrid felaktiga krav, kontakta Skatteverket, kontakta Svensk adressändring, budget- och skuldrådgivning. Polisen nås på 114 14 eller närmaste polisstation. Sidan är granskad 25 mars 2026. | 2026-11-29 |
| Konsumentverket, "Bestrida faktura" (konsumentverket.se/konsumentratt-process/bestrida-faktura/) | Har du inte köpt något av företaget är du inte skyldig att betala, men du måste meddela företaget skriftligen. | 2026-11-29 |
| Skatteverket, "Identitetsintrång" (skatteverket.se/privat/folkbokforing/identitetsintrang...) | Definition: obehörig användning av legitimation, lösenord, personnummer eller mobilt BankID för att beställa varor eller ta lån. Spärr av obehörig adressändring görs i e-tjänst med e-legitimation. Svensk Adressändrings Adresslås beskrivs som en gratistjänst som spärrar obehörig eftersändning eller lagring av post. Vid obehörig adressändring: kontakta Skatteupplysningen 0771-567 567 och anmäl till polisen. | 2026-11-29 |
| Polisen, "Anmäl brott" (polisen.se/utsatt-for-brott/polisanmalan/) | Ring 112 vid pågående brott. För andra brott och tips ska man i första hand använda e-tjänsterna på polisen.se. | 2026-11-29 |
| Konsumenternas, "Vad ingår i en hemförsäkring?" (konsumenternas.se/forsakringar/boendeforsakringar/hemforsakringar/vad-ingar/, 2020) | ID-skydd ingår i de flesta hemförsäkringar men inte i alla. Det består av rådgivning per telefon, assistans och rättsskydd. I de flesta fall ersätts inte kostnader eller ekonomiska förluster. Inget ID-skydd kan förhindra ID-stöld. Separat ID-skydd finns hos vissa mindre aktörer. | 2026-11-29 |

Konflikterna från tidigare sökningar är lösta enligt primärkällorna:

- **Anmälan till polisen:** både telefon (114 14) och webb är giltiga. Polisen säger att e-tjänsterna ska användas i första hand. Formuleringarna nämner båda.
- **Bedrägerispärr hos kreditupplysningsföretag:** Konsumentverket beskriver spärr av personnummer som ett steg efter ID-stöld. Biblioteket säger "har någon tagit kredit i ditt namn", inte "är du utsatt".

## Ej verifierat (ska inte användas som fakta)

- **IMY:s sidor om personuppgifter och bedrägerispärr.** IMY:s sida om kreditupplysning (imy.se/verksamhet/kreditupplysning/) öppnades och innehåller ingen bedrägerispärr. Sidan om privatpersoner är inte öppnad ännu.
- **Polisens sida om identitetsbedrägeri.** Den direkta sidan gav fel vid hämtning. Den är bara känd via länken från Skatteverket.
- **Svensk Adressändring** som egen källa. Gratistjänsten är bekräftad via Skatteverket men inte på Svensk Adressändrings egen sida, som inte kunde hämtas.
- **Personnummer som "offentlig uppgift".** Inte verifierat. Raden fo-08 säger i stället att det ofta räcker med personnumret för att kunna börja en ID-kapning, vilket Konsumenternas stöder.
- **ViPos erbjudande, pris, ångerrätt, bevakning och ersättningsnivåer.** Inga ViPo-villkor har hämtats. Rader med `vipo: true` ska stämmas av mot ViPos produktvillkor innan de används.
- **Statistik i ViPo-manuset** ("80 %", "75k", "3 miljoner", "inom 5–6 år", "Sveriges vanligaste brott", "149 kr"). Får inte användas här.

## Öppna punkter

1. Hämta ViPos produktvillkor eller faktablad och stäm av alla `vipo: true`-rader.
2. Öppna IMY:s sida för privatpersoner om personuppgifter.
3. Öppna Polisens sida om identitetsbedrägeri när den går att nå.

vreau sa generezi o intergrare in home assistant care ar avea un configurator pentru a selecta modul in care incarc masina electrica in casa mea, avand un charger smart si smart meter (in cazul meu e shelly mono sau 3 phase).
- am un exemplu cu un git configurat deja pentru ceva despre o masina (doar idei de setup), acest repo trebuie sa fie pushed pe acelasi github account (vezi exemplul pentru cum am deploit ha_volvo_visual_stats/.github/copilot-instructions.md)

# requirements
- trebuie sa am un configurator ca in docs/examples/image.png (luat de la V2C), unde utilizatorul poate pune rapid pe dashboard acest widget, in care va putea selecta multiple intervale pentru a incarca bateria. slider-ul ar fi bateria de la 0 la 100%, user-ul ar selecta un interval de procente, si va specifica in ce mod vrea sa se incarce masina in acel interval al bateriei. 
exemplu real pe care il voi folosi: 
  - 0-30% - fast charge
  - 30-60% - min cu 8A, PV + Min Power (vezi exemplu docs/examples/image-info.png)
  - 60-80% - min cu 6A, PV + Min Power (vezi exemplu docs/examples/image-info.png)
  - 80-90% - FV Exclusive
  - 90-100% - No power

pentru inceput, vreau sa putem configura rapid masina pe care o am, si statia ce o folosesc si smart metter-ul disponibil.

- in trebuie sa mearga 100% toate functiile pentru integrarile ce le am: 
1) Volvo XC 40 Electric sau MG 4 Urban
2) Statie V2C sau TOP AC Shelly
3) Shelly smart metters

ideal dupa instalare sa user-ul sa poata alege o entitate sau ce e nevoie pentru a configura rapid ce entitati are sau sa le schimbe pe parcurs, iar sensorii suplimentari sa fie depistati automat:
exemple 
- baterie masina - strict necesar
- start/stop charging de la masina, daca e cazul atunci cand masina nu ar porni automat incarcarea daca cablul era deja acolo (mg_mg4_ev_urban_charging)
- statia cu cati Amperi se incarca, si daca putem configura limita (number.v2c_trydan_charger_min_intensity sau ev_charger_curent_limit (de la top ac shelly)
- pentru V2C in cazul real folosesc si switch.evse_dynamic_intensity_modulation
- verifica docs/yamls pentru exemple de configurari si automations existente


# cerințe adăugate pe parcurs

Tot ce am cerut după varianta inițială, în ordinea în care a apărut.

## instalare și documentație
- instalarea se face din Marketplace-ul din Home Assistant; README-ul descrie doar această variantă (fără HACS și fără versiuni vechi de Home Assistant)
- proiectul este personal și repo-ul este public: instrucțiunile pentru asistenți (AGENTS.md, plus trimiteri pentru Claude și Copilot) nu conțin nimic legat de RWS și nimic specific calculatorului meu
- nu se face niciun commit fără acordul meu; vreau să fiu întrebat înainte de fiecare commit
- la fiecare funcționalitate nouă pe care o cer, la final se rezumă în acest fișier ce am cerut, ca cerințe, în română

## stația V2C
- pe fiecare interval pot alege și modul de încărcare al stației (select.outside_v2c_trydan_charger_charge_mode: monofazat / trifazat / mixt); selectorul stă în stânga curentului minim
- adresa IP a stației nu se cere de la utilizator: se ia automat (de exemplu din sensor.v2c_trydan_charger_ip_address), ideal identificată la configurare

## card
- un interval nu poate fi mai mic de 5%; un interval de 5% trebuie să poată fi selectat cu click, nu doar cu tab, iar punctul de care trag o limită trebuie să fie suficient de mare
- puterea curentă a stației se afișează în timp real ca badge (de exemplu „1.2 kW”), generic pentru orice stație; badge-ul stă sus, între numele mașinii și badge-ul modului activ
- textul din intervale este pe două rânduri: „PV +” și dedesubt „min 6A” (fără spațiu între număr și A); pe un interval îngust se afișează scurt „PV” și „6A”, astfel încât textul să fie vizibil din prima
- eticheta „PV + minimum power” se scurtează la „PV + min power”
- textul din badge-ul cu puterea stației își schimbă culoarea când stația consumă curent: verde dacă încarcă doar din PV (var(--state-sensor-battery-high-color)), galben dacă încarcă și din rețea (var(--state-active-color))
- intervalul „Fast charge” arată și cât e maximul, la fel cum „PV + min” arată minimul: „max n kW” (de exemplu 7 kW, sau 11 kW pe trifazat), ori ce a setat utilizatorul
- butoanele de editare, ștergere și adăugare stau jos în stânga, sub bară, în locul textului despre drag/drop
- textul „4 of 10 ranges” dispare; în locul lui este un „i” care dă mai multe detalii: cum se face drag/drop, câte intervale sunt posibile și ce fac iconițele de editare / ștergere / adăugare

## profile
- pot avea mai multe profile de încărcare și pot comuta între ele (de exemplu un profil „Safe & Eco” și unul pentru încărcare rapidă până la 100%), fără să rescriu intervalele profilului anterior
- la schimbarea profilului sunt întrebat pe ce perioadă să fie activ: permanent, 1h, 2h, 4h, 8h, 12h sau 24h; dacă aleg un număr de ore, după acel timp se revine la profilul anterior
- ora de revenire se salvează în siguranță, astfel încât să reziste la un restart de Home Assistant

## programul stației și ore
- pe fiecare interval pot alege ca stația să își urmeze propriul program (cel din aplicația V2C, sau al stației care are așa ceva), ca înainte, când programul din V2C încărca „FV + minim” doar până la ora 21
- sau pot alege eu, pe fiecare interval, între ce ore este activ: o oră de start și o oră de stop, fiecare putând fi o oră fixă, răsăritul sau apusul soarelui
- când intervalul activ e în afara orelor lui, în loc de „Outside active hours” cardul arată când pornește: „Scheduled at 07:30”; pentru răsărit/apus se afișează ora reală, dacă o știm
- pentru a seta mai rapid orele active, lista are direct și opțiunea „Sunrise – Sunset”, care setează dintr-o dată startul și stopul, fără să le aleg manual pe fiecare

## dezactivare rapidă
- vreau un mod rapid de a opri folosirea profilelor, pentru când las stația să fie configurată manual
- la dezactivare, stația revine la setările pe care le avea înainte (ce avea utilizatorul la origine)
- „Dezactivat” apare în lista de profile, ca un profil, și pot comuta pe el la fel ca pe celelalte; folosește același mecanism ca întrerupătorul „follow charging plan”

## marjă de consum din rețea pe modurile PV
- pe fiecare interval „PV + min” sau „PV exclusiv” pot seta o marjă în W, între −1000 și +1000 (ca să acopere și trifazatul): pozitivă = cât am voie să iau din rețea, ca să consum și ultimul amper produs de panouri în loc să-l injectez (ex.: injectez 100 W și accept să iau 120 W din rețea ca să urc un amper); negativă = cât las mereu la export
- unde stația poate face singură acest lucru, o las pe ea: la V2C pe „PV exclusiv” marja este deviația de putere a stației (Power Deviation, vezi docs/examples/pw-exclusive-power-deviation-w.png)
- unde stația nu poate (V2C pe „PV + min”, TOP AC), schimbarea amperajului o face integrarea
- la V2C nu vreau să stric puterea contractată: stația o ține în același câmp ca deviația, deci o dau eu în Configure și se pune înapoi la ieșirea din „PV exclusiv”; fără ea nu se scrie nimic în acel câmp
- vreau să știu cine modulează intensitatea: la V2C stația (din contorul ei), la TOP AC integrarea (din smart meter)

## card mai aerisit
- profilul activ are deja bulina verde, deci textul „activ” de lângă nume dispare
- explicația de la „Allowed from grid” nu mai e mereu vizibilă: stă în spatele unui „i” de lângă câmp
- valorile din lista „Charge mode” sunt mai scurte (ex.: „1 phase”, „3 phase”)
- explicația de sub „Active hours” dispare, e inutilă

## diagnoză: ce știm de la stație și ce i-am trimis
- pe lângă „Charging mode” și „Target current”, vreau senzori pe dispozitivul integrării care să-mi spună:
  - cine face modularea intensității: stația, integrarea sau nimeni
  - ce regim am trimis spre stație și cu ce valori (ex.: intensitatea pe care o trimitem când modulează integrarea, intensitatea minimă, modul PV scris în stație)
  - ce setări am citit de la stație (ex.: modul PV, puterea contractată, intensitatea minimă și maximă, pauza modulării) și ce entități și opțiuni folosește integrarea
- valorile cele mai importante le vreau ca senzori separați, nu doar ca atribute, ca să le văd ușor: modul PV în care e stația, puterea contractată / deviația din stație și dacă stația a preluat ce i-am trimis
- scop: când stația nu face ce cere planul (ex.: pe „PV + min” se oprește când pornește un consumator mare), să văd imediat de unde vine diferența
- formularul de configurare nu mă lasă să aleg din greșeală comutatorul „Pause dynamic control modulation” în locul lui „Dynamic intensity modulation”

## senzorul bateriei indisponibil și retușuri pe card
- când senzorul bateriei mașinii nu răspunde (Unavailable), folosim temporar ultima valoare cunoscută, fără limită de timp și inclusiv după un restart; planul se aplică în continuare cu ea
- pe card, valoarea veche a bateriei apare cu gri
- sus în dreapta, pentru „PV + min”, scriem întâi minimul, apoi PV (ex.: „6A + PV”, „8A + PV”), ca să văd dintr-o privire valoarea minimă
- la „Activate … for”: „Until I change it” arată diferit de butoanele cu ore (el e „pentru totdeauna”); „Until I change it” și „Cancel” stau pe primul rând, cu „Cancel” mereu la dreapta și cu borderul lui obișnuit, iar orele pe rândul de dedesubt
- butoanele cu ore sunt 1, 2, 3, 6, 12 și 24 h, rotunde, ca niște ceasuri: peste borderul gri, partea parcursă e colorată cu albastrul lui „Until I change it”, pornind de la ora 12 (1 h = 1/12 din cerc, 6 h = jumătate, 12 h = tot cercul); 24 h arată diferit de celelalte
- lângă „Split” și „Delete range” vreau și un buton „Close”, ca să pot închide ușor și după ce am dat scroll
- bulinele cu procente de sub limite sunt cu 5 px mai înguste, ca două limite la 10 % una de alta să încapă alături, fără ca una să coboare, și pe un ecran mai mic

# TODO

- de verificat acasă, pe stația V2C: câmpul ContractedPower din /RealTimeData (nume, unitate, valoare) pe „PV exclusiv” și pe alt mod, și semnul lui house_power ziua, cu export

vreau sa generezi o intergrare in home assistant care ar avea un configurator pentru a selecta modul in care incarc masina electrica in casa mea, avand un charger smart si smart meter (in cazul meu e shelly mono sau 3 phase).
- am un exemplu cu un git configurat deja pentru ceva despre o masina (doar idei de setup), acest repo trebuie sa fie pushed pe acelasi github account (vezi exemplul pentru cum am deploit /Users/nmatei/Products/ha_volvo_visual_stats/.github/copilot-instructions.md)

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
- pentru V2C in cazul real folosesc si switch.evse_192_168_68_121_dynamic_intensity_modulation
- verifica docs/yamls pentru exemple de configurari si automations existente


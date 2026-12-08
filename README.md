# Bon podarunkowy - generator

Narzędzie do wystawiania imiennych bonów podarunkowych dla studiów i salonów w Poznaniu i Pradze. Każde studio ma osobną stronę i widzi tylko swoje bony:

- **Permanent Guru** (permanentguru.com) - https://alporokh.github.io/bon-podarunkowy/permanentguru/ - bon na zabieg, ważny 6 miesięcy
- **Massage 4 You** (massage-4-you.com) - https://alporokh.github.io/bon-podarunkowy/massage-4-you/ - voucher na zabieg lub kwotę, z opcjonalnymi życzeniami (do 220 znaków, drukowane na bonie po prawej), z logo studia ze strony i PDF do druku
- **COSTAS Salon Urody** (costas.pl) - https://alporokh.github.io/bon-podarunkowy/costas/ - bon na dowolny zabieg z cennika i/lub dowolną kwotę, domyślnie ważny 6 miesięcy (regulamin salonu nie podaje okresu, datę można zmienić)
- **Massage 4 Beauty** (beautymassage.cz, Praga) - https://alporokh.github.io/bon-podarunkowy/massage-4-beauty/ - dárkový poukaz na masaż i/lub kwotę w Kč, ważny 12 miesięcy, strona po czesku

Strona główna (`/bon-podarunkowy/`) nie linkuje do żadnego studia.

## Jak używać

1. Numer bonu podpowiada się sam (`PG-2026-001`, `M4Y-2026-001`, `CST-2026-001`, …) - przycisk **Nowy** daje kolejny wolny numer. Można go też wpisać ręcznie.
2. Wpisz imię i nazwisko osoby obdarowanej, zabieg (lub kwotę) i ewentualnie popraw datę ważności.
3. **Pobierz JPEG** - zapisuje bon (2400 × 1500 px).
   **Pobierz PDF do druku** (Massage 4 You) - czarno-biała wersja na białym tle (podwójna ramka, logo, sylwetka z logo jako delikatny cień), A4 poziomo, bon 240 mm szerokości na środku ze znacznikami cięcia, do wydrukowania w domu. Jeśli wpisano życzenia, PDF ma 2 strony: 1 - z życzeniami, 2 - bez życzeń (klient drukuje wybraną).
   Pole „Pokaż wersję do druku” przełącza podgląd na wersję czarno-białą; JPEG i wysyłka zawsze używają wersji kolorowej.
4. **Wyślij klientowi** - na telefonie otwiera systemowe udostępnianie z dołączonym plikiem (WhatsApp, Messenger, Gmail…). Na komputerze pobiera plik, kopiuje obraz do schowka i otwiera gotową wiadomość e-mail / WhatsApp do wklejenia.

Lista „Ostatnio wystawione bony” i licznik numerów są zapisywane tylko w przeglądarce, na danym urządzeniu, osobno dla każdego studia.

## Technicznie

Statyczne strony, bez zależności:

- `permanentguru/index.html`, `massage-4-you/index.html`, `costas/index.html`, `massage-4-beauty/index.html` - konfiguracja studia (opcjonalnie też teksty interfejsu `ui`, waluta `currency` i format daty `formatDate`) (lista zabiegów, dane kontaktowe, treść wiadomości) i rysowanie bonu
- `assets/voucher.js`, `assets/voucher.css` - wspólna logika formularza, eksport i wygląd narzędzia

Bon jest rysowany na `<canvas>` w kolorach i fontach stron:

- Permanent Guru: magenta `#971756` / `#6E0F3E`, krem `#FAF4EE`, Georgia + Lora, motyw kwiatu
- Massage 4 You: zieleń `#2E4B37` / `#3E5A46`, akcent złoty, Cormorant Garamond + Jost, logo-sygnet
- COSTAS: leśna zieleń `#18301F` → `#244833` → `#2E5A40`, krem `#FAF8EF`, szałwia `#B9D0B4`, DM Serif Display + DM Sans (jak na costas.pl), logo z koroną (SVG ze strony) i korona jako delikatny cień
- Massage 4 Beauty: szałwiowa zieleń `#26302A` → `#3E5138`, kość słoniowa `#F4F1EA`, Cormorant Garamond + Jost, podpis Liudmyly (SVG) jako logo

Fonty są hostowane lokalnie w `assets/fonts` (z polskimi znakami). Strony mają `noindex` - to narzędzie wewnętrzne.

Hosting: GitHub Pages (gałąź `main`, katalog główny).

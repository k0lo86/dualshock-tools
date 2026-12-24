🌐 [English](README.md) | **Polski**

# DualShock Calibration GUI

Przeglądarkowe narzędzie do kalibracji kontrolerów PlayStation DualShock 4, DualSense oraz DualSense Edge wykorzystujące WebHID API.

Wersja online tego projektu jest dostępna pod adresem [https://gamepad.k0lo.pl](https://gamepad.k0lo.pl).

Instalacja nie jest wymagana: wystarczy otworzyć stronę w przeglądarce obsługującej WebHID.

## Funkcje

- Łączenie z kontrolerem przez WebHID API
- Kalibracja środka i zakresu drążków
- Testowanie i wizualizacja wejść
- Wyświetlanie stanu baterii
- Wsparcie wielojęzyczne (20+ języków)
- Funkcje Progressive Web App (PWA)

## Docker

Dostępny jest gotowy obraz Dockera umożliwiający uruchomienie DualShock Tools bez instalowania zależności.

Instrukcje instalacji i użycia znajdziesz w [przewodniku Docker](DOCKER.pl.md).

## Współtworzenie

Chcesz pomóc w rozwoju projektu? Przeczytaj [CONTRIBUTING.pl.md](CONTRIBUTING.pl.md), aby zapoznać się z zasadami zgłaszania zmian i pull requestów.

## Programowanie (Development)

### Wymagania wstępne

- Node.js w wersji 20 lub nowszej (zalecana v26 — zobacz `.nvmrc`). Starsze wersje (14, 16, 18) nie zbudują projektu — narzędzia budowania wymagają Node 20+.
- npm lub yarn
- Nowoczesna przeglądarka z obsługą WebHID (Chrome/Edge)

Jeśli używasz [nvm](https://github.com/nvm-sh/nvm), uruchom `nvm install && nvm use` w katalogu głównym projektu, aby użyć wersji z `.nvmrc`.

### Pierwsze kroki

1. **Zainstaluj zależności:**

   ```bash
   npm install
   ```

2. **Zbuduj aplikację:**

   ```bash
   npm run build
   ```

3. **Uruchom serwer deweloperski:**

   ```bash
   npm run start
   ```

   Aplikacja będzie dostępna pod adresem `http://localhost:8080`. WebHID działa tutaj, ponieważ `localhost` jest traktowany jako bezpieczny kontekst (secure context).

### Docker

Alternatywnie możesz zbudować i uruchomić aplikację bez instalowania Node.js:

```bash
docker compose up --build
```

Aplikacja będzie dostępna pod adresem `http://localhost:8080`.

### Skrypty deweloperskie

- `npm run build` – buduje aplikację w trybie deweloperskim
- `npm run build:prod` – buduje aplikację w trybie produkcyjnym
- `npm run clean` – czyści katalog `dist`
- `npm run serve` – serwuje zbudowaną aplikację po HTTP pod `http://localhost:8080` (WebHID działa na localhost)
- `npm run start` – buduje i serwuje aplikację
- `npm run dev:full` – buduje, obserwuje zmiany i serwuje z automatycznym przeładowaniem
- `npm run watch` – obserwuje zmiany w plikach i automatycznie przebudowuje

### Praca w trybie deweloperskim

Do aktywnego rozwoju z automatycznym przebudowywaniem:

```bash
npm run dev:full
```

To polecenie:

1. Zbuduje aplikację
2. Uruchomi obserwowanie zmian w plikach
3. Udostępni aplikację pod adresem `http://localhost:8080`
4. Automatycznie przebuduje projekt po zmianie plików

### Ważne uwagi

- **WebHID i bezpieczny kontekst**: WebHID wymaga bezpiecznego kontekstu. `localhost` jest uznawany za bezpieczny, więc lokalny serwer HTTP (`http://localhost:8080`) działa bez certyfikatów. Dostęp z innego urządzenia wymaga HTTPS — w tym celu użyj wersji produkcyjnej.
- **Obsługa kontrolerów**: działa wyłącznie w przeglądarkach obsługujących WebHID (Chrome, Edge, Opera).

### Struktura projektu

- `js/` – pliki źródłowe JavaScript
- `scss/` – pliki źródłowe SCSS
- `templates/` – szablony HTML
- `lang/` – pliki tłumaczeń
- `assets/` – zasoby SVG
- `dist/` – zbudowana aplikacja (generowana automatycznie)

### System budowania

Projekt używa narzędzia Gulp do budowania:

- Pakowanie JavaScript za pomocą Rollup
- Łączenie i minifikacja SCSS
- Przetwarzanie i minifikacja HTML
- Optymalizacja zasobów
- Oddzielne buildy deweloperskie i produkcyjne

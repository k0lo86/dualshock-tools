🌐 [English](DEVELOPMENT.md) | **Polski**

# Przewodnik deweloperski

## Wymagania

- **Node.js v20 lub nowszy** (zalecany v26). Narzędzia budowania (Gulp 5, Rollup 4, yargs-parser) wymagają Node 20+; starsze wersje kończą się błędem alokacji WASM lub błędem wersji `yargs-parser`. Jeśli używasz [nvm](https://github.com/nvm-sh/nvm), uruchom `nvm install && nvm use`, aby wybrać wersję przypiętą w `.nvmrc`.

## Szybki start

```bash
# Użyj przypiętej wersji Node (wymaga nvm)
nvm install && nvm use

# Zainstaluj zależności
npm install

# Uruchom środowisko deweloperskie z auto-przeładowaniem
npm run dev:full
```

Otwórz `http://localhost:8080` w przeglądarce (Chrome lub Edge). WebHID działa przez HTTP na `localhost`.

## Dostępne skrypty

| Skrypt                | Opis                                                                        |
| --------------------- | --------------------------------------------------------------------------- |
| `npm run build`       | Buduje wersję deweloperską (z mapami źródeł / source maps)                  |
| `npm run build:prod`  | Buduje wersję produkcyjną (zminifikowaną i zoptymalizowaną)                 |
| `npm run clean`       | Czyści katalog `dist`                                                       |
| `npm run serve`       | Serwuje zbudowaną aplikację po HTTP pod `localhost:8080` (WebHID działa)    |
| `npm run start`       | Buduje i serwuje aplikację po HTTP pod `localhost:8080`                     |
| `npm run dev:full`    | **Zalecane**: buduje, obserwuje zmiany i serwuje z auto-przeładowaniem      |
| `npm run watch`       | Obserwuje pliki i przebudowuje po zmianach                                  |

## Przepływ pracy (Workflow)

### Do aktywnego programowania

```bash
npm run dev:full
```

Uruchamia kompletne środowisko deweloperskie:

- Buduje aplikację
- Obserwuje zmiany w plikach
- Serwuje po HTTP na `http://localhost:8080`
- Automatycznie przebudowuje po zapisaniu plików

### Do testowania zbudowanej wersji

```bash
npm run start
```

Buduje projekt jednorazowo i uruchamia serwer.

### Docker

Aby zbudować i uruchomić projekt bez instalowania Node.js:

```bash
docker compose up --build
```

Następnie otwórz `http://localhost:8080`. Kontener buduje paczkę produkcyjną i serwuje ją po HTTP; WebHID nadal działa, ponieważ przeglądarka widzi `localhost`, który jest bezpiecznym kontekstem. (Docker na Windows/macOS również tu działa — kontroler komunikuje się z przeglądarką, nie z kontenerem.)

## Ważne uwagi

### WebHID i bezpieczne konteksty

WebHID API wymaga bezpiecznego kontekstu. `localhost` jest uznawany za bezpieczny, więc serwer HTTP (`http://localhost:8080`) działa lokalnie bez żadnych certyfikatów. Otwarcie aplikacji z innego urządzenia wymaga HTTPS — użyj wtedy wersji produkcyjnej.

### Zgodność przeglądarek

- **Chrome/Edge**: pełna obsługa WebHID ✅
- **Firefox**: brak obsługi WebHID ❌
- **Safari**: brak obsługi WebHID ❌

## Struktura plików

```
├── js/                 # Pliki źródłowe JavaScript
│   ├── core.js        # Główny punkt wejścia aplikacji
│   ├── controllers/   # Klasy specyficzne dla kontrolerów
│   └── modals/        # Obsługa okien modalnych
├── css/               # Pliki źródłowe CSS
├── templates/         # Szablony HTML
├── lang/              # Pliki JSON z tłumaczeniami
├── assets/            # Zasoby SVG
├── dist/              # Zbudowana aplikacja (generowana automatycznie)
└── dev-server.js      # Własny serwer deweloperski
```

## Proces budowania

System budowania korzysta z Gulpa w następujących krokach:

1. **JavaScript**: pakowany przez Rollup, wspiera moduły ES
2. **CSS**: łączony i opcjonalnie minifikowany
3. **HTML**: przetwarzany i opcjonalnie minifikowany
4. **Zasoby (Assets)**: kopiowane do `dist`, pliki SVG mogą być osadzane (inline) w produkcji
5. **Języki**: pliki JSON kopiowane i opcjonalnie minifikowane

### Wersja deweloperska vs produkcyjna

| Funkcja                | Deweloperska | Produkcyjna |
| ---------------------- | ------------ | ----------- |
| Mapy źródeł (sourcemaps) | ✅         | ❌          |
| Minifikacja            | ❌           | ✅          |
| Osadzanie zasobów      | ❌           | ✅          |
| Hashowanie nazw plików | ❌           | ✅          |

## Rozwiązywanie problemów

### Port jest już zajęty

Jeśli port 8080 jest zajęty:

```bash
HTTP_PORT=8081 npm run serve
```

### Błędy budowania

Wyczyść i zbuduj ponownie:

```bash
npm run clean
npm run build
```

### WebHID nie działa

1. Użyj przeglądarki Chrome lub Edge (Firefox i Safari nie obsługują WebHID)
2. Otwórz aplikację przez `localhost` (bezpieczny kontekst) — `http://localhost:8080` jest poprawne
3. Sprawdź konsolę przeglądarki pod kątem błędów

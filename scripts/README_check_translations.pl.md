🌐 [English](README_check_translations.md) | **Polski**

# Narzędzie sprawdzania tłumaczeń (Translation String Checker)

Ten skrypt analizuje bazę kodu DualShock Tools w poszukiwaniu napisów do tłumaczenia i porównuje je z plikami językowymi, aby wykryć rozbieżności.

## Funkcje

Aby zastosować wyniki automatycznie, uruchom `python3 scripts/process_lang.py --auto` (dodaj `--dry-run`, aby tylko wypisać planowane zmiany): brakujące napisy zostaną dodane z pustym tłumaczeniem do każdego pliku językowego, w którym ich brakuje, a nieużywane napisy (spoza białej listy) zostaną usunięte.

### 1. **Analiza kodu źródłowego**

- Skanuje pliki HTML w poszukiwaniu elementów z klasą `ds-i18n`
- Skanuje pliki JavaScript w poszukiwaniu napisów przekazywanych do funkcji `l()`
- Obsługuje zarówno wywołania `l()`, jak i `this.l()`
- Tokenizuje JavaScript (napisy, literały szablonowe z zagnieżdżonym `${...}`, wyrażenia regularne, komentarze), dzięki czemu napisy z cudzysłowami ucieczki lub mieszanymi (np. `l('the controller\'s touchpad')`), `//` lub `/*` wewnątrz napisów (np. URL-e) oraz wywołania rozbite na wiele linii są przechwytywane w całości i porównywane po ich wartości uruchomieniowej (po rozwinięciu znaków ucieczki)
- Łączy stałe konkatenacje, takie jak `l("first part " + "second part")`; wywołania z argumentem dynamicznym (zmienna lub szablon z `${...}`) są pomijane, a ich napisy muszą znaleźć się na białej liście
- Znajduje elementy `ds-i18n` budowane z HTML wewnątrz napisów JavaScript i rozwija znaki ucieczki (np. `'<p class="ds-i18n">Don\'t</p>'` → `Don't`)
- Zachowuje zawartość elementu tak jak `innerHTML` przeglądarki (proste znaczniki formatujące jak `<b>`, `<i>`, `<em>`, `<strong>`, `<span>` oraz encje HTML jak `&amp;` są częścią klucza); elementy z innym zagnieżdżonym HTML są pomijane
- **Automatycznie ignoruje zakomentowany kod:**
  - Komentarze HTML (`<!-- ... -->`)
  - Jednolinijkowe komentarze JavaScript (`// ...`)
  - Wielolinijkowe komentarze JavaScript (`/* ... */`)

### 2. **Inteligentne filtrowanie**

Automatycznie wyklucza napisy niepodlegające tłumaczeniu:

- Selektory klas CSS (np. `.alert`, `.hide`)
- Selektory ID CSS (np. `#id`)
- Selektory złożone (np. `circle.ds-touch`)
- Listy elementów SVG (np. `path,rect,circle`)
- Sekwencje ucieczki szesnastkowe (np. `\x1B`)
- Wartości wyświetlania CSS (`hide`, `show`)

### 3. **Biała lista nieużywanych napisów**

Skrypt zawiera białą listę (`WHITELIST_UNUSED`) dla napisów obecnych w plikach językowych, które powinny być ignorowane podczas sprawdzania nieużywanych kluczy. Mogą to być napisy:

- Używane dynamicznie (np. nazwy modeli kontrolerów, warianty kolorystyczne)
- Zarezerwowane do przyszłego użycia
- Używane w komentarzach lub dokumentacji
- Będące częścią rzadko wywoływanych komunikatów błędów

Biała lista jest zdefiniowana w skrypcie i może być aktualizowana w razie potrzeby. Napisy z białej listy są wykluczane z raportu „nieużywanych tłumaczeń”, ale nadal pojawiają się w wyjściu JSON dla celów informacyjnych.

### 4. **Porównywanie i raportowanie**

Wykrywa dwa rodzaje problemów:

- **Brakujące tłumaczenia**: napisy używane w kodzie, ale nieobecne w co najmniej jednym pliku tłumaczeń
- **Nieużywane tłumaczenia**: napisy obecne w plikach tłumaczeń, ale nieużywane już w kodzie (z wyłączeniem białej listy)

### 5. **Klikalne odniesienia do plików i śledzenie języków**

Każde brakujące tłumaczenie pokazuje:

- Dokładną lokalizację w formacie `plik:linia:kolumna` (klikalne w VS Code)
- Informację, jeśli napis występuje w wielu miejscach
- W których plikach językowych brakuje tego tłumaczenia

Przykładowy wynik:

```
  - Don't show again
    → templates/edge-modal.html:33:11
    Missing from: ALL languages (22)
  - Connected invalid device:
    → js/core.js:224:11
    (and 1 more location)
    Missing from: ALL languages (22)
  - Some partial translation
    → index.html:123:45
    Missing from: ar_ar, de_de, es_es, fr_fr, it_it (and 5 more)
```

### 6. **Wiele trybów wyjścia**

#### Tryb normalny (domyślny)

Czytelny dla człowieka raport z sekcjami brakujących i nieużywanych tłumaczeń:

```bash
python3 scripts/check_translations.py
```

#### Tryb szczegółowy (Verbose)

Pokazuje wykluczone napisy w celach debugowania:

```bash
python3 scripts/check_translations.py --verbose
# lub
python3 scripts/check_translations.py -v
```

#### Tryb JSON

Wyjście czytelne maszynowo do integracji z innymi narzędziami:

```bash
python3 scripts/check_translations.py --json
```

Wyjście JSON zawiera informacje o lokalizacjach i językach:

```json
{
  "summary": {
    "total_strings_used": 223,
    "total_translation_keys": 268,
    "total_languages": 22,
    "missing_count": 28,
    "unused_count": 0,
    "excluded_count": 5,
    "whitelisted_count": 57
  },
  "missing_translations": [
    {
      "string": "Don't show again",
      "missing_from_languages": [
        "ar_ar", "bg_bg", "cz_cz", "da_dk", "de_de", "es_es",
        "fa_fa", "fr_fr", "hu_hu", "it_it", "jp_jp", "ko_kr",
        "nl_nl", "pl_pl", "pt_br", "pt_pt", "rs_rs", "ru_ru",
        "tr_tr", "ua_ua", "zh_cn", "zh_tw"
      ],
      "locations": [
        {
          "file": "templates/edge-modal.html",
          "line": 33,
          "col": 11
        }
      ]
    }
  ],
  "unused_translations": [...],
  "excluded_strings": [...],
  "whitelisted_strings": [...]
}
```

## Kody wyjścia

- **0**: Wszystkie tłumaczenia są zsynchronizowane
- **1**: Występują brakujące lub nieużywane tłumaczenia (przydatne w CI/CD)

## Przykłady użycia

### Sprawdź tłumaczenia i wyświetl wyniki

```bash
python3 scripts/check_translations.py
```

### Debuguj wykluczone napisy

```bash
python3 scripts/check_translations.py --verbose
```

### Wygeneruj raport JSON

```bash
python3 scripts/check_translations.py --json > translation_report.json
```

### Użycie w potoku CI/CD

```bash
# Zakończy się błędem (kod wyjścia 1), jeśli wystąpią rozbieżności
python3 scripts/check_translations.py
```

## Jak to działa

1. **Faza skanowania**: Skrypt skanuje wszystkie pliki HTML i JavaScript w celu wyodrębnienia napisów do tłumaczenia
   - Komentarze są automatycznie usuwane przed ekstrakcją, aby uniknąć fałszywych trafień
2. **Faza filtrowania**: Napisy niepodlegające tłumaczeniu (selektory CSS itp.) są odfiltrowywane
3. **Faza wczytywania**: Klucze tłumaczeń są ładowane ze wszystkich plików językowych w `lang/`
4. **Faza porównywania**: Operacje na zbiorach wykrywają brakujące i nieużywane tłumaczenia
5. **Faza raportowania**: Wyniki są wyświetlane z klikalnymi odniesieniami do plików

## Klucze specjalne

Następujące klucze są wykluczone z porównania, ponieważ stanowią metadane:

- `.authorMsg` – informacja o autorze w plikach językowych
- `.title` – nazwa języka w plikach językowych

## Zarządzanie białą listą

Zbiór `WHITELIST_UNUSED` w skrypcie zawiera napisy, które mają być ignorowane przy sprawdzaniu nieużywanych tłumaczeń. Aby zaktualizować białą listę:

1. Otwórz `scripts/check_translations.py`
2. Znajdź zbiór `WHITELIST_UNUSED` (na początku pliku)
3. Dodaj lub usuń potrzebne napisy
4. Uruchom skrypt, aby zweryfikować zmiany

**Kiedy dodawać napisy do białej listy:**

- Nazwy modeli kontrolerów (np. `"Sony DualSense"`, `"DualShock 4 V2"`)
- Warianty kolorystyczne (np. `"Midnight Black"`, `"Cosmic Red"`)
- Nazwy edycji specjalnych (np. `"30th Anniversary"`, `"God of War Ragnarok"`)
- Rzadko wyświetlane komunikaty błędów (np. `"Error 2"`, `"Error 3"`)
- Napisy używane dynamicznie lub warunkowo
- Napisy zarezerwowane dla przyszłych funkcji

**Kiedy NIE dodawać napisów do białej listy:**

- Napisy, które są faktycznie nieużywane i powinny zostać usunięte z plików językowych
- Napisy, które powinny być użyte w kodzie, ale jeszcze nie są (zamiast tego popraw kod)

## Struktura plików

Skrypt oczekuje następującej struktury katalogów:

```
.
├── lang/           # Pliki JSON z tłumaczeniami
├── js/             # Pliki JavaScript
├── templates/      # Szablony HTML
└── *.html          # Główne pliki HTML
```

## Uwagi

- Skrypt wykorzystuje wyrażenia regularne do wyodrębniania napisów, więc może nie wykryć dynamicznie generowanych kluczy tłumaczeń
- Kod HTML ze złożonymi zagnieżdżonymi znacznikami jest pomijany, aby uniknąć fałszywych trafień
- Skrypt normalizuje białe znaki, aby dopasować sposób działania systemu tłumaczeń
- Wszystkie pliki językowe powinny docelowo zawierać te same klucze (skrypt bierze sumę wszystkich kluczy)
- **Zakomentowany kod jest automatycznie ignorowany**, więc napisy w komentarzach nie zostaną wykryte jako „używane”

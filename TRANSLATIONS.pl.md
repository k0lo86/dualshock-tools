🌐 [English](TRANSLATIONS.md) | **Polski**

# Wytyczne dotyczące tłumaczeń

## Przegląd
Tłumaczenia projektu „DualShock Calibration GUI” są zarządzane przez pliki JSON znajdujące się w [katalogu lang/](https://github.com/dualshock-tools/dualshock-tools.github.io/tree/main/lang).

Ten dokument zawiera wskazówki, jak dodać tłumaczenia dla nowych języków.

## Jak zacząć
Aby przetłumaczyć projekt na nowy język, wykonaj następujące kroki:

1. **Skopiuj istniejący plik**: Zacznij od skopiowania istniejącego pliku językowego z katalogu `lang/`. Na przykład, jeśli tłumaczysz na język hiszpański, skopiuj `lang/it_it.json` i zmień jego nazwę na `lang/es_es.json`.

2. **Edytuj plik**: Otwórz skopiowany plik JSON i zamień tłumaczenia na odpowiadające im teksty w języku docelowym. Pierwszy wpis `.authorMsg` można dostosować — wpisz tam swoje imię/nick, a jeśli chcesz, również swoją stronę internetową!

3. **Zapisz plik**: Zapisz zmiany w pliku JSON.

4. **Zaktualizuj `core.js`**: Dodaj nowy język do listy dostępnych języków (`available_langs`) w [core.js](https://github.com/dualshock-tools/dualshock-tools.github.io/blob/main/core.js). Języki umieszczane są w kolejności alfabetycznej względem kodu języka (`es_es`, `fr_fr`, itd.). Przykład:

```javascript
var available_langs = {
    "es_es": { "name": "Español", "file": "es_es.json"},
    "fr_fr": { "name": "Français", "file": "fr_fr.json"},
    "hu_hu": { "name": "Magyar", "file": "hu_hu.json"},
    "it_it": { "name": "Italiano", "file": "it_it.json"},
    "zh_cn": { "name": "中文", "file": "zh_cn.json"},
};
```

## Przesyłanie tłumaczeń
Po ukończeniu tłumaczenia możesz je przekazać na jeden z poniższych sposobów:

- **Pull Request (PR)**: Otwórz Pull Request ze swoimi zmianami.
- **Discord**: Wyślij przetłumaczony plik do `the_al` na Discordzie.
- **E-mail**: Wyślij przetłumaczony plik na adres `ds4@the.al`.

Możesz śmiało dostosować szczegóły lub formatowanie według własnych preferencji!

## Podziękowania

Serdecznie dziękujemy wszystkim osobom, które tworzą tłumaczenia i sprawiają, że projekt jest dostępny dla szerszego grona odbiorców. Dziękujemy!

🌐 [English](CONTRIBUTING.md) | **Polski**

# Współtworzenie projektu

Dziękujemy za chęć wniesienia wkładu! Poniższe wytyczne mają przede wszystkim ułatwić przeglądanie i utrzymywanie zmian.

## Twórz małe Pull Requesty

Staraj się, aby PR-y były **małe i skupione na jednym temacie**. Idealnie, jeśli każdy PR zawiera jedną logiczną zmianę.

Jeśli większą funkcję da się podzielić na kilka niezależnych części, zrób to.
Każdy PR powinien być w miarę możliwości **samodzielny**.

Czas potrzebny na code review szybko rośnie wraz z rozmiarem PR-a. Orientacyjnie:

* Kilkadziesiąt zmienionych linii: często przegląd jeszcze tego samego dnia.
* Około 100 linii: potencjalnie kilka dni lub tydzień.
* 1000+ linii: potencjalnie nawet kilka miesięcy.

Nie są to sztywne limity, ale dobrze pokazują, dlaczego mniejsze PR-y są zdecydowanie preferowane.

## Dbaj o to, by Pull Request był działający

W ramach utrzymywania samodzielności PR-ów każdy z nich powinien zostawiać projekt w **działającym i używalnym stanie**.

Nawet jeśli funkcja jest rozwijana w kilku kolejnych PR-ach, pojedynczy PR nie powinien celowo psuć strony w oczekiwaniu na kolejny PR.
Jeśli to możliwe, rozplanuj zmiany tak, aby każdy krok działał samodzielnie.

Jest to szczególnie ważne w projekcie używanym aktywnie przez wiele osób: stabilność musi być zachowana przez cały proces rozwoju, nie dopiero po ukończeniu całej funkcji.

## Rozdzielaj logiczne zmiany

Unikaj mieszania niepowiązanych zmian, takich jak refaktoryzacja, poprawki błędów, zmiany UI i nowe funkcje, w jednym PR-ze.

Na przykład zazwyczaj lepiej zgłosić:

1. Dodanie obsługi nowego kontrolera
2. Dodanie obsługi kalibracji
3. Ulepszenia interfejsu (UI)

jako osobne PR-y zamiast jednego dużego.

## Ułatwiaj przegląd kodu

Przed otwarciem PR-a przejrzyj własny diff i usuń niepowiązane zmiany, kod tymczasowy oraz zbędne zmiany formatowania.

Dodaj krótki opis zawierający:

* **Co** zmienia PR
* **Dlaczego** zmiana jest potrzebna
* Jak została **przetestowana**

## Testowanie

Przed wysłaniem PR-a upewnij się, że projekt się buduje i odpowiednie testy przechodzą.

W przypadku zmian sprzętowych podaj, na jakim sprzęcie i w jakich przeglądarkach je testowałeś.

## W razie wątpliwości – podziel PR

Jeśli PR zawiera kilka niezależnych pomysłów, prawdopodobnie lepiej go podzielić.

Mniejsze PR-y łatwiej przejrzeć, omówić, przetestować i scalić.

## Tłumaczenia

Dodając nowe teksty widoczne dla użytkownika, należy dodać odpowiednie klucze do **wszystkich** plików `lang/*.json`.
Najlepiej dodać tłumaczenia w osobnym, kolejnym PR-ze, aby PR z funkcją pozostał mały.

Skrypty `scripts/process_lang.py` oraz `scripts/check_translations.py` pomagają w zarządzaniu i sprawdzaniu tłumaczeń.

Tam, gdzie to możliwe, **używaj ponownie istniejących przetłumaczonych tekstów** zamiast tworzyć nowy napis o tym samym znaczeniu.

Zmieniając istniejący tekst, należy odzwierciedlić tę zmianę we wszystkich plikach tłumaczeń.
W przypadku oczywistego błędu dopuszczalne jest usunięcie starego tłumaczenia i zastąpienie go nowym wpisem z pustą wartością do czasu aktualizacji przez tłumaczy.

Przy czysto kosmetycznych zmianach brzmienia pamiętaj jednak, że zmiana istniejącego napisu generuje dodatkową pracę dla **wszystkich tłumaczy**.
Unikaj takich zmian, chyba że wnoszą realną poprawę.

## Słowo do współtwórców

Ogromne podziękowania dla wszystkich obecnych i przyszłych współtwórców!
Wasza pomoc jest bardzo doceniana i realnie rozwija projekt.

Główni opiekunowie pracują nad tym projektem w wolnym czasie, często przeglądając PR-y wieczorami i w weekendy.
Ponieważ z projektu korzystają obecnie setki tysięcy osób miesięcznie, priorytetem jest stabilność i każde zmiany w kodzie traktujemy bardzo poważnie.

Dziękujemy za cierpliwość podczas procesu review i za pomoc w utrzymaniu niezawodności projektu dla wszystkich.

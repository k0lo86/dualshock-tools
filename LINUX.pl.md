🌐 [English](LINUX.md) | **Polski**

# Poradnik konfiguracji Linux dla DualShock / DualSense Tools

Ten dokument rozwiązuje problem `Main Error Stack: NotAllowedError: Failed to open the device` w systemie Linux.

W systemie Linux (szczególnie w Debianie i dystrybucjach opartych na Debianie) przeglądarki internetowe domyślnie nie mają uprawnień do bezpośredniego dostępu do urządzeń sprzętowych (`hidraw`). W rezultacie może pojawić się błąd `NotAllowedError: Failed to open the device`.

Wykonaj poniższe kroki, aby poprawnie i bezpiecznie skonfigurować uprawnienia systemowe.

Dodamy proste reguły w `udev` (menedżerze urządzeń jądra Linux).

---

## 1. Wymagania dotyczące przeglądarki (unikaj Snapów i Flatpaków)

Nowoczesne dystrybucje, takie jak Ubuntu 24.04 LTS, instalują przeglądarki (Firefox, Chromium) domyślnie jako pakiety **Snap** lub **Flatpak**. Takie wersje działają w restrykcyjnej piaskownicy (sandbox), która całkowicie blokuje WebHID.

* **Firefox** w ogóle nie obsługuje WebHID w systemie Linux.
* **Zalecane:** Użyj **Google Chrome** lub **Brave**, ale upewnij się, że zostały zainstalowane jako natywny pakiet systemowy (**`.deb`** lub **`.rpm`**) pobrany bezpośrednio z oficjalnej strony, a **nie** z Ubuntu App Center / Software Store.

---

## 2. Dodaj reguły udev dla kontrolerów PlayStation

Musisz nadać swojej sesji użytkownika uprawnienia do odczytu i zapisu dla kontrolerów Sony.

Otwórz terminal i utwórz plik z trwałymi regułami dla kontrolerów DualShock 4 (PS4) oraz DualSense (PS5):

Utwórz plik `/etc/udev/rules.d/99-sony-controllers.rules`

Oto dwie reguły, które rozwiązują problem (dodaj je swoim ulubionym edytorem tekstu):

### DualSense
`SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0ce6", GROUP="plugdev", MODE="0660"`

### DualShock 4
`SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="09cc", GROUP="plugdev", MODE="0660"`

## 3. Przeładuj reguły

Następnie przeładuj reguły poniższymi poleceniami, aby zastosować zmiany:

`sudo udevadm control --reload-rules && sudo udevadm trigger`

## 4. Zakończenie

Odłącz kontroler, odśwież stronę (F5), podłącz go ponownie i gotowe! :)

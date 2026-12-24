🌐 [English](DOCKER.md) | **Polski**

# Docker

Ten projekt udostępnia gotowy obraz Dockera, dzięki któremu uruchomisz **DualShock Tools** bez instalowania Node.js ani ręcznego budowania projektu.

Obraz Dockera zawiera wersję produkcyjną serwowaną przez nginx.

## Wymagania

- Zainstalowany Docker w systemie

## Uruchomienie przez Docker

Pobierz najnowszy obraz z GitHub Container Registry:

```bash
docker pull ghcr.io/dualshock-tools/dualshock-tools:latest
```

Uruchom kontener:

```bash
docker run -d \
  --name dualshock-tools \
  -p 8080:80 \
  --restart unless-stopped \
  ghcr.io/dualshock-tools/dualshock-tools:latest
```

Aplikacja będzie teraz dostępna pod adresem:

```
http://localhost:8080
```

Jeśli uruchamiasz ją na zdalnym serwerze, zamień `localhost` na adres IP serwera:

```
http://<adres-ip-serwera>:8080
```

## Użycie Docker Compose

Utwórz plik `docker-compose.yml`:

```yaml
services:
  dualshock-tools:
    image: ghcr.io/dualshock-tools/dualshock-tools:latest
    container_name: dualshock-tools
    ports:
      - "8080:80"
    restart: unless-stopped
```

Uruchom usługę:

```bash
docker compose up -d
```

## Aktualizacja

Aby zaktualizować do najnowszej wersji:

```bash
docker pull ghcr.io/dualshock-tools/dualshock-tools:latest
```

Zatrzymaj i usuń stary kontener:

```bash
docker stop dualshock-tools
docker rm dualshock-tools
```

Uruchom go ponownie:

```bash
docker run -d \
  --name dualshock-tools \
  -p 8080:80 \
  --restart unless-stopped \
  ghcr.io/dualshock-tools/dualshock-tools:latest
```

## Dostępne wersje

Obraz Dockera jest automatycznie budowany i publikowany z tagów Git.

Aby użyć konkretnej wersji:

```bash
docker pull ghcr.io/dualshock-tools/dualshock-tools:<wersja>
```

Przykład:

```bash
docker pull ghcr.io/dualshock-tools/dualshock-tools:v1.0.0
```

## Ręczne budowanie

Jeśli wolisz zbudować obraz samodzielnie:

```bash
git clone https://github.com/dualshock-tools/dualshock-tools.github.io.git
cd dualshock-tools.github.io

docker build -t dualshock-tools .
```

Uruchom lokalnie zbudowany obraz:

```bash
docker run -d \
  --name dualshock-tools \
  -p 8080:80 \
  dualshock-tools
```

## Rozwiązywanie problemów

Sprawdź działające kontenery:

```bash
docker ps
```

Podejrzyj logi:

```bash
docker logs -f dualshock-tools
```

Zatrzymaj kontener:

```bash
docker stop dualshock-tools
```

Usuń kontener:

```bash
docker rm dualshock-tools
```

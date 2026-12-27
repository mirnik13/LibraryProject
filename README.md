# BookHub — электронная библиотека

Курсовой проект: каталог изданий, Google-вход, чтение EPUB/FB2/PDF,
личные списки, отзывы, смысловой поиск и пересказы через Alice AI LLM Flash.
Администратор управляет книгами, авторами, жанрами, тегами, пользователями,
отзывами и настройками ассистента, просматривает статистику по неделям и месяцам.

Сервер: JavaScript, Node.js 22, Express, Prisma и MySQL 8.
Клиент: React, TypeScript/TSX и Vite. В браузере выполняется собранный JavaScript.
Локальное развёртывание: Docker Compose и Nginx HTTPS.

## Первый запуск в PowerShell

Нужен Docker Desktop с поддержкой Linux-контейнеров. Команды выполняются
из корня репозитория. При первом запуске импортируются 100 книг с файлами
и обложками; повторный запуск не создаёт дубликаты.

```powershell
Copy-Item .env.example .env
```

Заполните `.env`: `MYSQL_ROOT_PASSWORD`, `SESSION_SECRET` (не менее 32 символов),
`PUBLIC_URL=https://localhost`, `ADMIN_EMAIL`, `GOOGLE_CLIENT_ID`
и `GOOGLE_CLIENT_SECRET`. Для генерации секрета в PowerShell:

```powershell
$sessionBytes = New-Object byte[] 32
$sessionRandom = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$sessionRandom.GetBytes($sessionBytes)
[Convert]::ToBase64String($sessionBytes)
$sessionRandom.Dispose()
```

Скопируйте полученное значение в `SESSION_SECRET`. Секреты и пароли не
включены в репозиторий: используйте собственные значения своего окружения.

Соберите сервер и создайте локальный сертификат:

```powershell
docker compose build server
New-Item -ItemType Directory -Force nginx/ssl | Out-Null
docker compose run --rm --no-deps -v "${PWD}/nginx/ssl:/certs" server openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout /certs/nginx-selfsigned.key -out /certs/nginx-selfsigned.crt -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost"
docker compose up -d --build
```

Откройте `https://localhost`. Локальный самоподписанный сертификат требует
решения пользователя о доверии в браузере. В рабочем домене используется
сертификат, которому доверяет браузер.

## Google-вход

В Google Cloud создайте OAuth-клиент типа Web application.
Разрешённый адрес возврата для локального запуска:

```text
https://localhost/api/users/google/callback
```

Укажите свои Client ID и Client Secret в корневом `.env`.
Для приложения в режиме Testing добавьте необходимые аккаунты в Test users.
`ADMIN_EMAIL` должен соответствовать Google-аккаунту администратора.
Профиль читателя создаётся автоматически при первом входе. Пароль Google
библиотека не получает и не хранит.

После изменения окружения:

```powershell
docker compose up -d --force-recreate server client
```

## Alice AI LLM Flash

После входа администратором откройте «Настройки ассистента».
Используйте пресет Alice и укажите собственные параметры:

```text
URL API: https://ai.api.cloud.yandex.net/v1/chat/completions
Модель: gpt://ID_КАТАЛОГА/aliceai-llm-flash
API-ключ: ключ вашего сервисного аккаунта Yandex AI Studio
```

Ключ сохраняется на сервере и не возвращается при чтении настроек.
Для пересказов извлекаются ограниченные текстовые фрагменты EPUB, FB2 и PDF.
Сканированные PDF без текстового слоя автоматически не распознаются.

## Данные и структура

- `client/src` — актуальные страницы, читалка, формы и HTTP-клиент.
- `server` — REST API, Google OAuth, сессии, модели и работа с файлами.
- `nginx/default.conf` — HTTPS и маршрутизация запросов.
- `Книги` и `Обложки` — исходные материалы для начального импорта.
- `Новая Макулатура` — итоговая записка и актуальные диаграммы.

Данные MySQL сохраняются в томе `db_data`, файлы — в `book_files`.
Обычное пересоздание контейнеров не удаляет эти тома.
`docker compose down -v` удаляет данные томов: эта команда не является
обычным шагом перезапуска.

## Проверки

```powershell
docker compose exec server npm test
cd client
npm ci
node node_modules/typescript/bin/tsc --noEmit
npm run build
```

Интеграционные сценарии `server/tests/integration.cjs` и `google-flow.cjs`
запускаются только с отдельно подготовленной тестовой базой и тестовым
окружением. Параметры `TEST_DATABASE_URL` и `TEST_API_URL` должны указывать
на стенд; они не предназначены для рабочей базы.

## Проверенные возможности

Проверены 3 модульных теста, 55 интеграционных проверок API, 5 сценариев
тестового OAuth, дополнительные группы чтения, административных операций,
Alice и статистики. Для 100 изданий сопоставлены байты чтения, скачивания и
обложек. Проверены шесть направлений конвертации. Настоящие Google-вход,
выход, повторный вход и отдельный читательский аккаунт подтверждены пользователем.
Нагрузочная устойчивость и процент покрытия строк отдельно не измерялись.

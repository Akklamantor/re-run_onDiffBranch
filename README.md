# TestOps Rerun Demo: перезапуск упавших тестов на другой ветке GitLab

Демо-репо для отработки сценария: тесты прогнаны на одной ветке, а упавшие
перезапускаются на другой ветке (с фиксом). Показывает, как работает связка
TestOps → GitLab CI через переменную `CI_COMMIT_REF_NAME`.

## Структура

```
src/                — исходный код, который тестируется
  calculator.js     — на main содержит баги, на fix-rerun — починен
  validator.js     — на main содержит баги, на fix-rerun — починен
tests/              — Jest-тесты
  calculator.test.js
  validator.test.js
.gitlab-ci.yml      — пайплайн с поддержкой rerun-режима
```

## Что должно произойти

| Тест                                         | main       | fix-rerun |
|----------------------------------------------|------------|-----------|
| Calculator: add 2+3=5                        | passed    | passed   |
| Calculator: subtract 10-4=6                  | passed    | passed   |
| Calculator: multiply 4*5=20                  | failed    | passed   |
| Calculator: divide 20/4=5                    | passed    | passed   |
| Calculator: divide by zero throws            | failed    | passed   |
| Validator: valid email                       | passed    | passed   |
| Validator: lone "@" rejected                 | failed    | passed   |
| Validator: isPositive 5                      | passed    | passed   |
| Validator: isPositive -1                     | passed    | passed   |
| Validator: isInRange max boundary            | failed    | passed   |

Итого: 9 тестов, на `main` 4 падают, на `fix-rerun` все проходят.

## Локальная проверка

```bash
npm install
npm test                       # на main: 4 failed
git switch fix-rerun
npm test                       # на fix-rerun: 0 failed
```

## Как это связано с TestOps + GitLab

### Базовая модель

В TestOps в проекте настраивается **Job** (Настройки проекта → CI/CD интеграция → Jobs).
Job — это шаблон триггера GitLab-пайплайна со своими параметрами:
- ссылка на проект GitLab,
- триггер-токен,
- **ветка (`ref`)** — параметр, который пользователь задаёт при каждом запуске;
  это значение GitLab подставит в `CI_COMMIT_REF_NAME`,
- произвольные переменные пайплайна.

Для сценария «полный прогон + перезапуск на fix-ветке» **достаточно одного Job
с параметризованным полем Branch** — пользователь просто меняет значение в
диалоге запуска:

| Действие в TestOps                  | значение Branch |
|-------------------------------------|-----------------|
| Полный прогон                       | `main`          |
| Перезапуск выбранных упавших        | `fix-rerun`     |

Несколько отдельных Job имеет смысл заводить только если различаются другие
параметры — например, разные репо, разные триггер-токены, или нужны разные
дефолтные значения переменных (smoke vs nightly).

### Сценарий перезапуска

1. **Полный прогон на main**
   - В TestOps: «Запуск» → выбираем Job → в диалоге Branch=`main` → Submit.
   - TestOps дёргает GitLab API:
     `POST /projects/:id/trigger/pipeline?ref=main&token=…`
     с переменной `ALLURE_LAUNCH_ID` (создаётся новый launch).
   - GitLab CI получает `CI_COMMIT_REF_NAME=main`, тянет код с main, гоняет все тесты.
   - В launch видно 4 failed, 6 passed.

2. **Перезапуск упавших на fix-rerun**
   - В launch выделяем 4 failed → «Перезапустить выбранные» → тот же Job →
     в диалоге **меняем Branch на `fix-rerun`** → Submit.
   - TestOps дёргает GitLab API:
     `POST /projects/:id/trigger/pipeline?ref=fix-rerun&token=…`
     с переменными `ALLURE_LAUNCH_ID` (тот же launch) и
     `ALLURE_TESTPLAN_PATH` (файл со списком из 4 тестов).
   - GitLab CI получает `CI_COMMIT_REF_NAME=fix-rerun`, тянет код с fix-rerun,
     `.gitlab-ci.yml` детектит наличие testplan и гоняет только указанные тесты.
   - Результаты летят в тот же launch — 4 теста становятся passed.

### Ключевые переменные пайплайна

| Переменная             | Кто проставляет        | Зачем                                       |
|------------------------|------------------------|---------------------------------------------|
| `CI_COMMIT_REF_NAME`   | GitLab                 | имя ветки, на которую нацелен пайплайн      |
| `ALLURE_LAUNCH_ID`     | TestOps (через Job)    | id launch-а, чтобы прицепить новые результаты к старому |
| `ALLURE_TESTPLAN_PATH` | TestOps (при rerun)    | путь к testplan.json — какие тесты гонять   |
| `ALLURE_PROJECT_ID`    | TestOps (через Job) или vars в `.gitlab-ci.yml` | id проекта в TestOps  |
| `ALLURE_ENDPOINT`      | vars в `.gitlab-ci.yml` или CI/CD vars в GitLab | URL TestOps      |
| `ALLURE_TOKEN`         | CI/CD vars в GitLab (masked) | токен для allurectl                  |

`.gitlab-ci.yml` в этом репо логирует все четыре первые переменные в
`before_script` — на любом запуске сразу видно, в каком режиме мы работаем
и на какой ветке.

## Что важно проверить при настройке у клиента

1. **Ветка существует в GitLab.** Если в Job в TestOps указан несуществующий
   `ref`, GitLab вернёт 400 и пайплайн не стартует.
2. **`Branch-Pipelines.gitlab-ci.yml` template.** Без него GitLab может
   игнорировать пайплайн на feature-ветках, если push не от MR.
3. **`allurectl watch`** или `allurectl upload` использует `ALLURE_LAUNCH_ID`
   — иначе результаты прицепятся к новому launch вместо исходного.
4. **`ALLURE_TESTPLAN_PATH` в команде запуска.** Сам Jest по умолчанию его
   не понимает; нужен либо адаптер (`allure-jest` + поддержка testplan),
   либо аналог `--testNamePattern` из распаршенного testplan.

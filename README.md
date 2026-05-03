# TestOps Rerun Demo: перезапуск упавших тестов на другой ветке GitHub

Демо-репо для отработки сценария: тесты прогнаны на одной ветке GitHub, а
упавшие перезапускаются на другой ветке (с фиксом). Показывает связку
TestOps → GitHub Actions через `workflow_dispatch` с параметром `ref`.

## Структура

```
src/                       — мок-Jenkins, который тестируем
  jenkins.js               — на main местами «Jenkins из 2009», на fix-rerun — приличный
tests/                     — Jest-тесты, оформленные как сценарии (allure step / attachment)
  auth.test.js             — login, lockout
  jobs.test.js             — создание джоб, config.xml
  builds.test.js           — запуск билдов, weather report
fixtures/                  — файлы, которые тесты прикладывают к шагам
  job-config.xml           — образец Jenkins config.xml
  sample-console.log       — образец Console Output упавшего билда
.github/workflows/test.yml — workflow с поддержкой rerun-режима
```

## Что должно произойти

| Тест                                                           | main   | fix-rerun |
|----------------------------------------------------------------|--------|-----------|
| Login: admin/admin opens the gates                             | passed | passed    |
| Login: Unknown user gets the cold shoulder                     | passed | passed    |
| Login: Wrong password actually rejects                         | failed | passed    |
| Login: Five failed attempts triggers account lockdown          | failed | passed    |
| Jobs: Freestyle job appears in the dashboard                   | passed | passed    |
| Jobs: Empty job name is properly refused                       | passed | passed    |
| Jobs: Duplicate job name is rejected                           | failed | passed    |
| Jobs: Job config is stored as XML (the Jenkins way)            | passed | passed    |
| Builds: Successful script lights the blue ball                 | passed | passed    |
| Builds: Failing script (exit 1) lights the red ball            | failed | passed    |
| Builds: Console output is captured                             | passed | passed    |
| Builds: Weather report: 5 green builds = sunny                 | failed | passed    |

Итого: 12 тестов, на `main` падают 5, на `fix-rerun` все проходят.

## Сценарии и вложения

Тесты оформлены как многошаговые сценарии с `allure.step()` — в Allure-отчёте
видны шаги внутри каждого теста, а не «голый» assert. К двум тестам
прикладываются файлы из `fixtures/` через `allure.attachment()`:

- **Jobs / Job config is stored as XML** — прикладывает эталонный
  `fixtures/job-config.xml` и сгенерированный мок-Jenkins XML рядом, чтобы
  было что сравнивать в TestOps.
- **Builds / Failing script lights the red ball** — прикладывает реальный
  Jenkins Console Output из `fixtures/sample-console.log` и лог текущего
  билда.

Так выглядит «настоящий» E2E-тест, где Allure — не только «зелёный/красный»,
но и ленточка из шагов с артефактами.

## Локальная проверка

```bash
npm install
npm test                      # на main: 5 failed
git switch fix-rerun
npm test                      # на fix-rerun: 0 failed
```

## Как это связано с TestOps + GitHub Actions

### Базовая модель

В TestOps в проекте настраивается **Job** (Настройки проекта → CI/CD интеграция → Jobs).
Job — это шаблон триггера GitHub-workflow со своими параметрами:
- ссылка на репозиторий и имя workflow-файла,
- GitHub PAT/App-токен (с правом `actions: write`),
- **ветка (`ref`)** — параметр, который пользователь задаёт при каждом запуске;
  это значение GitHub чекаутит и подставляет в `github.ref_name` / `GITHUB_REF_NAME`,
- произвольные `inputs` (объявлены в `on.workflow_dispatch.inputs`).

Для сценария «полный прогон + перезапуск на fix-ветке» **достаточно одного Job
с параметризованным полем Branch** — пользователь меняет значение в диалоге запуска:

| Действие в TestOps                  | значение Branch |
|-------------------------------------|-----------------|
| Полный прогон                       | `main`          |
| Перезапуск выбранных упавших        | `fix-rerun`     |

### Сценарий перезапуска

1. **Полный прогон на main**
   - В TestOps: «Запуск» → выбираем Job → в диалоге Branch=`main` → Submit.
   - TestOps дёргает GitHub API:
     `POST /repos/:owner/:repo/actions/workflows/test.yml/dispatches`
     с телом `{"ref": "main", "inputs": {"ALLURE_LAUNCH_ID": "..."}}`.
   - GitHub чекаутит main, гоняет все тесты, `github.ref_name = main`.
   - В launch видно 5 failed, 7 passed.

2. **Перезапуск упавших на fix-rerun**
   - В launch выделяем 5 failed → «Перезапустить выбранные» → тот же Job →
     в диалоге **меняем Branch на `fix-rerun`** → Submit.
   - TestOps дёргает GitHub API:
     `POST /repos/:owner/:repo/actions/workflows/test.yml/dispatches`
     с телом `{"ref": "fix-rerun", "inputs": {"ALLURE_LAUNCH_ID": "...", "ALLURE_JOB_RUN_ID": "..."}}`.
   - GitHub чекаутит fix-rerun, в workflow выполняется
     `allurectl job-run env >> $GITHUB_ENV` — allurectl читает
     `ALLURE_JOB_RUN_ID`, скачивает testplan по API ТестОпс и проставляет
     `ALLURE_TESTPLAN_PATH` для последующих шагов.
   - Workflow детектит наличие testplan и гоняет только указанные тесты.
   - Результаты летят в тот же launch — 5 теста становятся passed.

### Ключевые переменные workflow

| Переменная             | Кто проставляет                | Зачем                                                       |
|------------------------|--------------------------------|-------------------------------------------------------------|
| `GITHUB_REF_NAME`      | GitHub                         | имя ветки, на которую нацелен workflow (= `github.ref_name`) |
| `ALLURE_LAUNCH_ID`     | TestOps (через input)          | id launch-а, чтобы прицепить новые результаты к старому     |
| `ALLURE_JOB_RUN_ID`    | TestOps (через input при rerun)| id job-run-а; allurectl по нему скачивает testplan          |
| `ALLURE_TESTPLAN_PATH` | allurectl (`job-run env`)      | путь к скачанному testplan.json в workspace                 |
| `ALLURE_PROJECT_ID`    | env в workflow или vars в репо | id проекта в TestOps                                        |
| `ALLURE_ENDPOINT`      | env в workflow                 | URL TestOps                                                 |
| `ALLURE_TOKEN`         | GitHub Actions secret          | токен для allurectl                                         |

### Отличия от GitLab-варианта

| GitLab                                       | GitHub Actions                                    |
|----------------------------------------------|---------------------------------------------------|
| `CI_COMMIT_REF_NAME`                         | `GITHUB_REF_NAME` / `${{ github.ref_name }}`      |
| `CI_PIPELINE_ID`                             | `GITHUB_RUN_ID` / `${{ github.run_id }}`          |
| Триггер `POST /trigger/pipeline?ref=…&token=…` | `POST /repos/.../workflows/{file}/dispatches` с `{"ref": ...}` |
| Variables передаются как `variables[KEY]=…` | Inputs передаются в `inputs.{key}` (надо объявить в `on.workflow_dispatch.inputs`) |
| Отдельный trigger token                      | GitHub PAT/App с правом `actions: write`          |
| `Branch-Pipelines.gitlab-ci.yml` template обязателен | `actions/checkout@v4` сам берёт нужный ref       |

## Что важно проверить при настройке у клиента

1. **Ветка существует в GitHub.** Если в Job в TestOps указан несуществующий
   `ref`, GitHub вернёт 422 и workflow не стартует.
2. **`workflow_dispatch` объявлен в `on:`.** Без него API-триггер вернёт 404
   («Workflow does not have workflow_dispatch trigger»).
3. **Inputs объявлены в `on.workflow_dispatch.inputs`.** Если TestOps шлёт
   `ALLURE_LAUNCH_ID`, а workflow не объявил такой input — он будет
   проигнорирован, без ошибки.
4. **`allurectl watch` использует `ALLURE_LAUNCH_ID`** — иначе результаты
   прицепятся к новому launch вместо исходного.
5. **`ALLURE_TESTPLAN_PATH` в команде запуска.** Сам Jest по умолчанию его
   не понимает; нужен либо адаптер (`allure-jest` + поддержка testplan),
   либо аналог `--testNamePattern` из распаршенного testplan.

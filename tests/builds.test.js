const fs = require('fs');
const path = require('path');
const { JenkinsClient } = require('../src/jenkins');
const { step, attachment, ContentType, epic, feature, severity, Severity } =
  require('allure-js-commons');

describe('Jenkins / Build execution', () => {
  let jenkins;
  beforeEach(() => {
    jenkins = new JenkinsClient();
    jenkins.createJob('site-smoke', 'freestyle');
  });

  test('Successful script lights the blue ball', async () => {
    await epic('Builds');
    await feature('Build execution');

    let build;
    await step('Триггерим build с командой "echo ok"', async () => {
      build = jenkins.triggerBuild('site-smoke', 'echo ok');
    });
    await step('Build #1 закончился со статусом SUCCESS (синий шарик)', async () => {
      expect(build.id).toBe(1);
      expect(build.status).toBe('SUCCESS');
    });
  });

  // На main: статус всегда SUCCESS вне зависимости от exit code. На fix-rerun: учитывается.
  test('Failing script (exit 1) lights the red ball', async () => {
    await epic('Builds');
    await feature('Build execution');
    await severity(Severity.BLOCKER);

    let build;
    await step('Триггерим build со скриптом, заведомо падающим (exit 1)', async () => {
      build = jenkins.triggerBuild('site-smoke', 'exit 1');
    });
    await step('Прикладываем console output реального упавшего билда', async () => {
      const log = fs.readFileSync(
        path.join(__dirname, '..', 'fixtures', 'sample-console.log'),
        'utf8'
      );
      await attachment('console.log (Jenkins archived)', log, ContentType.TEXT);
    });
    await step('Прикладываем console output текущего билда', async () => {
      await attachment('console.log (current build)', build.consoleOutput, ContentType.TEXT);
    });
    await step('Статус — FAILURE (красный шарик)', async () => {
      expect(build.status).toBe('FAILURE');
    });
  });

  test('Console output is captured', async () => {
    await epic('Builds');
    await feature('Console output');

    let build;
    await step('Триггерим build', async () => {
      build = jenkins.triggerBuild('site-smoke', 'echo "hello, world"');
    });
    await step('Лог содержит сам скрипт и финальный маркер "Finished:"', async () => {
      expect(build.consoleOutput).toContain('echo "hello, world"');
      expect(build.consoleOutput).toMatch(/Finished:/);
    });
  });

  // На main: пороги «погоды» перевёрнуты: 5 успешных билдов = thunderstorm.
  test('Weather report: 5 green builds = sunny', async () => {
    await epic('Builds');
    await feature('Build health (weather)');
    await severity(Severity.NORMAL);

    await step('Прогоняем 5 успешных билдов подряд', async () => {
      for (let i = 0; i < 5; i++) jenkins.triggerBuild('site-smoke', 'echo ok');
    });
    let health;
    await step('Запрашиваем health у джобы', async () => {
      health = jenkins.getBuildHealth('site-smoke');
    });
    await step('Score = 100, weather = "sunny" (картинка солнышка)', async () => {
      expect(health.score).toBe(100);
      expect(health.weather).toBe('sunny');
    });
  });
});

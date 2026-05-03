const fs = require('fs');
const path = require('path');
const { JenkinsClient } = require('../src/jenkins');
const { step, attachment, ContentType, epic, feature, severity, Severity } =
  require('allure-js-commons');

describe('Jenkins / Jobs management', () => {
  let jenkins;
  beforeEach(() => { jenkins = new JenkinsClient(); });

  test('Freestyle job appears in the dashboard', async () => {
    await epic('Jobs');
    await feature('Job creation');

    let job;
    await step('New Item → Freestyle project, name="site-smoke"', async () => {
      job = jenkins.createJob('site-smoke', 'freestyle');
    });
    await step('Джоба появилась с пустым списком билдов', async () => {
      expect(job.name).toBe('site-smoke');
      expect(job.builds).toHaveLength(0);
    });
    await step('Джоба находится по имени', async () => {
      expect(jenkins.getJob('site-smoke')).toBeDefined();
    });
  });

  test('Empty job name is properly refused', async () => {
    await epic('Jobs');
    await feature('Job creation');

    await step('Сабмитим форму с пустым полем Name', async () => {
      expect(() => jenkins.createJob('', 'freestyle')).toThrow('Job name is required');
    });
  });

  // На main: дубликаты тихо затирают существующую джобу. На fix-rerun: ошибка.
  test('Duplicate job name is rejected', async () => {
    await epic('Jobs');
    await feature('Job creation');
    await severity(Severity.CRITICAL);

    await step('Создаём джобу "deploy-prod"', async () => {
      jenkins.createJob('deploy-prod', 'freestyle');
    });
    await step('Пытаемся создать ещё одну с тем же именем — Jenkins должен ругнуться', async () => {
      expect(() => jenkins.createJob('deploy-prod', 'pipeline'))
        .toThrow(/already exists with the name/);
    });
  });

  test('Job config is stored as XML (the Jenkins way)', async () => {
    await epic('Jobs');
    await feature('config.xml');

    let job;
    await step('Создаём джобу', async () => {
      job = jenkins.createJob('nightly', 'freestyle');
    });
    await step('Прикладываем эталонный config.xml для сравнения', async () => {
      const reference = fs.readFileSync(
        path.join(__dirname, '..', 'fixtures', 'job-config.xml'),
        'utf8'
      );
      await attachment('reference job-config.xml', reference, ContentType.XML);
    });
    await step('Прикладываем сгенерированный config.xml', async () => {
      await attachment('actual config.xml', job.configXml, ContentType.XML);
    });
    await step('XML содержит <project> root и имя джобы', async () => {
      expect(job.configXml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
      expect(job.configXml).toContain('<project>');
      expect(job.configXml).toContain('nightly');
    });
  });
});

import request from 'supertest';
import app from '../src/app';
import { knex } from '../src/config/database';
import { stopSessionCleanup } from '../src/middleware/auth';
import client from 'prom-client';

const seriesFor = async (name: string): Promise<string[]> => {
  const metrics = await client.register.getMetricsAsJSON();
  const metric = metrics.find((m) => m.name === name);
  if (!metric) return [];
  // getMetricsAsJSON emits { labels: {...}, value } objects.
  const values = metric.values as Array<{ labels?: Record<string, unknown> }>;
  return values.map((v) => String(v.labels?.route));
};

describe('HTTP metrics middleware', () => {
  beforeAll(async () => {
    await knex.migrate.latest();
  });

  afterAll(async () => {
    stopSessionCleanup();
    await knex.destroy();
  });

  it('labels requests with the matched route, not a placeholder', async () => {
    await request(app).get('/health').expect(200);

    const routes = await seriesFor('indexmon_http_requests_total');
    expect(routes).toContain('/health');
    expect(routes).not.toContain('unknown');
    expect(routes).not.toContain('unmatched');
  });

  it('labels requests that match no route as unmatched', async () => {
    await request(app).get('/does-not-exist');

    const routes = await seriesFor('indexmon_http_requests_total');
    expect(routes).toContain('unmatched');
    expect(routes).not.toContain('unknown');
  });
});

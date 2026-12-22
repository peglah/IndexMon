import client from 'prom-client';
import { fetchIndexersFresh } from '../src/services/indexer';
import { stopSessionCleanup } from '../src/middleware/auth';
import { knex } from '../src/config/database';

type Series = Array<{ labels?: Record<string, unknown>; value: number }>;

const seriesOf = async (name: string): Promise<Series> => {
  const metrics = await client.register.getMetricsAsJSON();
  const metric = metrics.find((m) => m.name === name);
  return (metric?.values ?? []) as Series;
};

const indexerNames = async (name: string): Promise<string[]> =>
  (await seriesOf(name)).map((s) => String(s.labels?.indexer));

// recordMetrics runs inside these fetches; point the upstreams at a dead port so
// the poll exercises the metrics path without real Prowlarr/Autobrr instances.
const setDeadUpstreams = (): void => {
  process.env.PROWLARR_BASE_URL = 'http://127.0.0.1:1';
  process.env.AUTOBRR_BASE_URL = 'http://127.0.0.1:1';
};

describe('per-indexer metric series', () => {
  beforeAll(async () => {
    await knex.migrate.latest();
    setDeadUpstreams();
  });

  afterAll(async () => {
    stopSessionCleanup();
    await knex.destroy();
  });

  it('drops series for indexers that no longer exist upstream', async () => {
    // Seed a stale series, as if the indexer had been reported on an earlier poll.
    const gauge = client.register.getSingleMetric('indexmon_tracker_ratio') as
      | { set: (labels: Record<string, string>, value: number) => void }
      | undefined;
    expect(gauge).toBeDefined();
    gauge?.set({ indexer: 'removed-indexer' }, 1.5);
    expect(await indexerNames('indexmon_tracker_ratio')).toContain('removed-indexer');

    await fetchIndexersFresh();

    const names = await indexerNames('indexmon_tracker_ratio');
    expect(names).not.toContain('removed-indexer');
  });

  it('does not report a source as up for an indexer that has no such source', async () => {
    const gauge = client.register.getSingleMetric('indexmon_indexer_up') as
      | { set: (labels: Record<string, string>, value: number) => void }
      | undefined;
    gauge?.set({ indexer: 'removed-indexer', source: 'autobrr' }, 1);

    await fetchIndexersFresh();

    const up = await seriesOf('indexmon_indexer_up');
    const stale = up.filter((s) => s.labels?.indexer === 'removed-indexer');
    expect(stale).toHaveLength(0);
  });
});

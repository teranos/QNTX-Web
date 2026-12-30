// 「[Opus 5.6] What the mock's node says of Usage: made up, all of it. A max rate pressed is kept in memory.」

import type { CloudName, CloudUsage, NetUsage, Per, Rate, SentryUsage, UsageRead } from '../ts/usage-element';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MB = 1_000_000;
const none = Array<number>(24).fill(0);

const rate = (day: number, week: number, month: number, took: [number, number, number], last: Per = 'month'): Rate =>
    ({ of: { day, week, month }, took: { day: took[0], week: took[1], month: took[2] }, last });

export class UsageHere {
    private readonly clouds: Record<CloudName, CloudUsage>;

    constructor(private readonly now: () => number = Date.now) {
        const at = new Date(now());
        const until = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1)).toISOString();
        const net: NetUsage = {
            in: { today: 191 * MB, hours: none.map((_, i) => i < 9 ? 0 : i === 10 ? 80 * MB : 3 * MB) },
            out: { today: 12 * MB, hours: none.map((_, i) => i < 9 ? 0 : MB) },
            networks: [
                { name: 'g', today: 12 * MB, hours: none.map((_, i) => i < 9 ? 0 : MB), cap: 32 * MB, per_day: 32 * MB, full: false },
                { name: 'dgn', today: 0, hours: none, cap: 32 * MB, per_day: 32 * MB, full: false },
            ],
            raised_by: 10 * MB,
        };
        this.clouds = {
            AWS: {
                name: 'pond', cost: 39.16, limit: 50, per_day: 1.16, until, currency: 'USD', rate: rate(0, 0, 50, [0.7, 6.52, 39.16]),
                projects: [{ name: '123456789012', cost: 39.16, limit: 50, per_day: 1.16, rate: rate(0, 0, 50, [0.7, 6.52, 39.16]) }],
            },
            Google: {
                name: 'POND', cost: 6.4, limit: 20, per_day: 0.3, until, currency: 'USD', rate: rate(0, 0, 20, [0.4, 2.1, 6.4]),
                projects: [
                    { name: 'garden-506807', cost: 5.2, limit: 15, per_day: 0.25, rate: rate(1, 5, 15, [0.35, 1.7, 5.2]) },
                    { name: 'g-pond-nl', cost: 0.9, limit: 2, per_day: 0.04, net, rate: rate(0, 1, 2, [0.04, 0.3, 0.9], 'week') },
                    { name: 'shed-511923', cost: 0.3, limit: 0, per_day: 0.01, rate: rate(0, 0, 0, [0.01, 0.1, 0.3]) },
                ],
            },
            Azure: { name: 'Orchard', cost: 0, limit: 0, per_day: 0, until, currency: 'USD', rate: rate(0, 0, 0, [0, 0, 0]), projects: [] },
        };
    }

    private read(): UsageRead {
        const soon = (days: number) => new Date(this.now() + days * DAY).toISOString();
        return {
            github: {
                each: 3, gives: 0.5, until: soon(3), owners: [{
                    name: 'pond-nl', billed: 7.36, gross: 20.54, max: 20, per_day: 0.14, until: soon(6), repos: [
                        { repo: 'pond-nl/garden', name: 'garden', billed: 2.2, each: 3, ceiling: 3, hit: false, paused: false, hours: none, per_day: 0, jobs: [{ name: 'check', billed: 2.2, runs: 30, longest: 5 }] },
                        { repo: 'pond-nl/shed', name: 'shed', billed: 0.3, each: 3, ceiling: 3, hit: false, paused: false, hours: none.map((_, i) => i === 2 ? 16 : 0), per_day: 0.11, jobs: [] },
                    ],
                }],
            },
            claude: { windows: [{ name: 'All models', used: 46, per_day: 14, baseline: 12, until: soon(4), hours: none.map((_, i) => i % 3) }] },
            clouds: this.clouds,
        };
    }

    async answer(method: string, path: string, req: Request): Promise<Response | null> {
        if (method === 'GET' && path === '/api/usage') return Response.json(this.read());
        if (method === 'GET' && path === '/api/usage/sentry') {
            const said: SentryUsage = {
                took: 1533, of: 2000, until: new Date(this.now() + 16 * DAY).toISOString(), raised_by: 10,
                projects: [{ project: 'pond-go', took: 9, per_day: 100, cap: 100, full: false, paused: false, hours: none.map((_, i) => i % 5 === 0 ? 2 : 0) }],
            };
            return Response.json(said);
        }
        if (method !== 'POST' || path !== '/api/usage/rate') return null;
        const { cloud, project, per, amount } = await req.json() as { cloud: CloudName; project: string; per: Per; amount: number };
        const billed = this.clouds[cloud] as CloudUsage | undefined;
        const one = project ? billed?.projects.find(each => each.name === project) : billed;
        if (!one?.rate || !(per in one.rate.of) || !(amount >= 0)) return Response.json({ error: `the mock holds no max a ${per} of ${project || cloud}` }, { status: 400 });
        one.rate.of[per] = amount;
        one.rate.last = per;
        if (per === 'month') one.limit = amount;
        return Response.json(one.rate);
    }
}

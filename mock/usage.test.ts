import { expect, test } from 'bun:test';
import type { UsageRead } from '../ts/usage-element';
import { UsageHere } from './usage';

const press = (said: object) => new Request('http://mock/api/usage/rate', { method: 'POST', body: JSON.stringify(said) });

test('Tim: a max pressed at each cloud is there when Usage is read again', async () => {
    const here = new UsageHere();
    for (const cloud of ['AWS', 'Azure', 'Google']) {
        expect((await here.answer('POST', '/api/usage/rate', press({ cloud, project: '', per: 'week', amount: 7 })))!.status).toBe(200);
    }
    const { clouds } = await (await here.answer('GET', '/api/usage', new Request('http://mock/')))!.json() as UsageRead;
    expect(Object.values(clouds!).map(one => [one.rate!.of.week, one.rate!.last])).toEqual([[7, 'week'], [7, 'week'], [7, 'week']]);
});

test('Spike: a project it does not hold is refused', async () => {
    expect((await new UsageHere().answer('POST', '/api/usage/rate', press({ cloud: 'AWS', project: 'nowhere', per: 'day', amount: 1 })))!.status).toBe(400);
});

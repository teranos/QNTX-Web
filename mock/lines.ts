// 「[Opus 5.6] The mock's lines: the ones it was given and the ones the page writes, kept in memory and read back newest first.」

export interface Line {
    id?: string;
    subjects: string[];
    predicates: string[];
    contexts?: string[];
    [more: string]: unknown;
}

export class Lines {
    private held: Line[];

    constructor(given: Line[]) {
        this.held = given;
    }

    /** GET and POST /api/attestations: read by predicate, subject and context, as the node narrows. */
    async answer(req: Request): Promise<Response | null> {
        const url = new URL(req.url);
        if (url.pathname !== '/api/attestations') return null;
        if (req.method === 'POST') {
            const line = await req.json() as Line;
            const kept = { ...line, id: `AT-MOCK-${this.held.length + 1}`, timestamp: new Date().toISOString() };
            this.held = [kept, ...this.held];
            return Response.json({ id: kept.id, status: 'created' }, { status: 201 });
        }
        if (req.method !== 'GET') return null;
        const asked = (name: string) => url.searchParams.get(name)?.split(',').filter(Boolean) ?? [];
        const [subjects, predicates, contexts] = [asked('subject'), asked('predicate'), asked('context')];
        const among = (of: string[] | undefined, any: string[]) => any.length === 0 || (of ?? []).some(each => any.includes(each));
        return Response.json(this.held.filter(line => among(line.subjects, subjects) && among(line.predicates, predicates) && among(line.contexts, contexts)));
    }
}

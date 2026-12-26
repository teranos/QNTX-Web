// "I really am not backing off from this direction"
// "If i cant get into Node connectors, why would i be allowed to login and logout and manage users and change cost limits and so on"
// "why is Node Connectors special compared to the rest, why does it deserver boutique code, why is it allowed to break"
// 「[Fable 5.2] The break exists because three places each hand-roll who this node is. Each copy is one more thing」
// 「[Fable 5.2] that can stay behind when your direction moves.」
// "make this not a true thing anymore,"
// 「[Fable 5.2] The direction is laye in front of the node: laye answers /.well-known/did.json with its own key」
// 「[Fable 5.2] (Ground-Institute/laye crates/laye-front/src/itself.rs). The door, am and Node Connectors each asked that」
// 「[Fable 5.2] address themselves, and stayed behind. Who the node is, the page asks here and nowhere else.」

import { apiJson } from './http';

// 「[Fable 5.2] The node's OAuth metadata, which it answers to anyone, the door included, and which says its key.」
export const NODE_SAYS_ITS_KEY_AT = '/.well-known/oauth-authorization-server';

/** The node's did:key, as the node itself says it. */
export async function nodeDID(): Promise<string> {
    const { did } = await apiJson<{ did?: string }>(NODE_SAYS_ITS_KEY_AT);
    if (!did) throw new Error(`the node says no key of its own at ${NODE_SAYS_ITS_KEY_AT}`);
    return did;
}

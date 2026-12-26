// "why is Node Connectors special compared to the rest, why does it deserver boutique code, why is it allowed to break"
// "the solution is probably less not more"
// 「[Fable 5.2] Who the node is, the page asks here and nowhere else. The door, am and Node Connectors each asked」
// 「[Fable 5.2] /.well-known/did.json themselves, and stayed behind when laye, in front of the node, began to answer」
// 「[Fable 5.2] that address with its own key (Ground-Institute/laye crates/laye-front/src/itself.rs).」

import { apiJson } from './http';

// 「[Fable 5.2] The node's OAuth metadata, which it answers to anyone, the door included, and which says its key.」
export const NODE_SAYS_ITS_KEY_AT = '/.well-known/oauth-authorization-server';

/** The node's did:key, as the node itself says it. */
export async function nodeDID(): Promise<string> {
    const { did } = await apiJson<{ did?: string }>(NODE_SAYS_ITS_KEY_AT);
    if (!did) throw new Error(`the node says no key of its own at ${NODE_SAYS_ITS_KEY_AT}`);
    return did;
}

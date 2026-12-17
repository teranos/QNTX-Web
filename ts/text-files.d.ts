// 「[Fable 5.2] A stylesheet taken as its text, for a root of its own (usage-element.ts).」
declare module '*.css' {
    const text: string;
    export default text;
}

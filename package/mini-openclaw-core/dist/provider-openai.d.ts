import type { Provider, ProviderRunOptions } from "./provider.js";
export declare class OpenAIProvider implements Provider {
    readonly name = "openai";
    readonly modelPrefixes: string[];
    private readonly client;
    constructor(apiKey: string, baseURL?: string);
    run(opts: ProviderRunOptions): Promise<void>;
}
//# sourceMappingURL=provider-openai.d.ts.map
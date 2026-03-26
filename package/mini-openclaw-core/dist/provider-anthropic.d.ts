import type { Provider, ProviderRunOptions } from "./provider.js";
export declare class AnthropicProvider implements Provider {
    readonly name = "anthropic";
    readonly modelPrefixes: string[];
    private readonly client;
    constructor(apiKey: string);
    run(opts: ProviderRunOptions): Promise<void>;
}
//# sourceMappingURL=provider-anthropic.d.ts.map
import type { Provider, ProviderRunOptions } from "./provider.js";
export declare class DeepSeekProvider implements Provider {
    readonly name = "deepseek";
    readonly modelPrefixes: string[];
    private readonly client;
    constructor(apiKey: string);
    run(opts: ProviderRunOptions): Promise<void>;
}
//# sourceMappingURL=provider-deepseek.d.ts.map
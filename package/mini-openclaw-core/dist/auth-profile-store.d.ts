import type { AuthProfile } from "@mini-openclaw/plugin-sdk";
export type AuthProfileStore = {
    list(): AuthProfile[];
    get(id: string): AuthProfile | null;
    upsert(profile: AuthProfile): void;
    remove(id: string): void;
    /**
     * Select a usable profile for a given provider, applying round-robin and
     * skipping any that are currently on cooldown.
     */
    selectProfile(provider: string): AuthProfile | null;
    markCooldown(id: string, durationMs: number): void;
    markSuccess(id: string): void;
};
export declare function createAuthProfileStore(): AuthProfileStore;
//# sourceMappingURL=auth-profile-store.d.ts.map
import React from "react";
export type CommandItem = {
    label: string;
    value: string;
    description?: string;
};
type CommandMenuProps = {
    onSelect: (value: string) => void;
    onCancel: () => void;
};
export declare function CommandMenu({ onSelect, onCancel }: CommandMenuProps): React.JSX.Element;
export {};
//# sourceMappingURL=CommandMenu.d.ts.map
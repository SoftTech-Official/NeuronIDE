/* tslint:disable */
/* eslint-disable */

export class ActionType {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    static created(kind: number): ActionType;
    static deleted(kind: number): ActionType;
    static renamed(kind: number, old: string, _new: string): ActionType;
    readonly action: number;
    readonly kind: number;
    readonly new: string | undefined;
    readonly old: string | undefined;
}

export class EditorSave {
    free(): void;
    [Symbol.dispose](): void;
    get_redo(): Operation | undefined;
    get_undo(): Operation | undefined;
    insert_modified(offset: number, insert: string, _delete: string): void;
    is_saved(): boolean;
    constructor();
    set_saved(): void;
}

export class ExplorerOperation {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly action_type: ActionType;
    readonly path: string;
}

export class ExplorerSave {
    free(): void;
    [Symbol.dispose](): void;
    get_redo(): ExplorerOperation | undefined;
    get_undo(): ExplorerOperation | undefined;
    insert_modified(path: string, action_type: ActionType): void;
    constructor();
}

export class FileStorage {
    free(): void;
    [Symbol.dispose](): void;
    add_child(parent_id: number, child_id: number): void;
    add_copied_element(id: number): void;
    add_cutted_element(id: number): void;
    add_element(name: string, kind: number, parent: number | null | undefined, id: number, path?: string | null): number;
    add_selected_element(id: number): void;
    clear(): void;
    clear_copied_elements(): void;
    clear_cutted_elements(): void;
    clear_selected_elements(): void;
    close_directory(id: number): void;
    contains(id: number): boolean;
    get_all_ids(): Uint32Array;
    get_child(parent_id: number, child_index: number): number | undefined;
    get_child_index(parent_id: number, child_id: number): number | undefined;
    get_children(id: number): Uint32Array;
    get_children_count(id: number): number;
    get_content(id: number): string | undefined;
    get_cutted_elements(): Uint32Array;
    get_index(id: number): number | undefined;
    get_kind(id: number): number;
    get_loaded(id: number): boolean;
    get_modified(id: number): boolean;
    get_name(id: number): string | undefined;
    get_open(id: number): boolean;
    get_parent(id: number): number | undefined;
    get_path(id: number): string | undefined;
    get_redo(file_id: number): Operation | undefined;
    get_selected_elements(): Uint32Array;
    get_undo(file_id: number): Operation | undefined;
    get_visible_count(): number;
    get_visible_element(index: number): number | undefined;
    has_selected_elements(): boolean;
    insert_modified(file_id: number, offset: number, inserted_text: string, deleted_text: string): void;
    is_cutted(id: number): boolean;
    is_empty(): boolean;
    is_hovered(id: number): boolean;
    is_saved(file_id: number): boolean;
    is_selected(id: number): boolean;
    len(): number;
    constructor();
    open_directory(id: number): void;
    remove_child(parent_id: number, child_id: number): void;
    remove_element(id: number): void;
    remove_selected_element(id: number): void;
    set_content(id: number, value: string): void;
    set_hover(id: number, value: boolean): void;
    set_loaded(id: number, value: boolean): void;
    set_modified(id: number, value: boolean): void;
    set_name(id: number, new_name: string): void;
    set_open(id: number, value: boolean): void;
    set_parent(parent_id: number, child_id: number): void;
    set_saved(file_id: number): void;
    sort_directory(parent_id: number): void;
}

export class Operation {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly deleted_text: string;
    readonly inserted_text: string;
    readonly offset: number;
}

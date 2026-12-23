export class ActionType {
    static __wrap(ptr) {
        const obj = Object.create(ActionType.prototype);
        obj.__wbg_ptr = ptr;
        ActionTypeFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ActionTypeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_actiontype_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get action() {
        const ret = wasm.actiontype_action(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} kind
     * @returns {ActionType}
     */
    static created(kind) {
        const ret = wasm.actiontype_created(kind);
        return ActionType.__wrap(ret);
    }
    /**
     * @param {number} kind
     * @returns {ActionType}
     */
    static deleted(kind) {
        const ret = wasm.actiontype_deleted(kind);
        return ActionType.__wrap(ret);
    }
    /**
     * @returns {number}
     */
    get kind() {
        const ret = wasm.actiontype_kind(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {string | undefined}
     */
    get new() {
        const ret = wasm.actiontype_new(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * @returns {string | undefined}
     */
    get old() {
        const ret = wasm.actiontype_old(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * @param {number} kind
     * @param {string} old
     * @param {string} _new
     * @returns {ActionType}
     */
    static renamed(kind, old, _new) {
        const val3 = +kind;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(old, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(_new, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.actiontype_renamed(val3, ptr0, len0, ptr1, len1);
        return ActionType.__wrap(ret);
    }
}
if (Symbol.dispose) ActionType.prototype[Symbol.dispose] = ActionType.prototype.free;

export class EditorSave {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        EditorSaveFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_editorsave_free(ptr, 0);
    }
    /**
     * @returns {Operation | undefined}
     */
    get_redo() {
        const ret = wasm.editorsave_get_redo(this.__wbg_ptr);
        return ret === 0 ? undefined : Operation.__wrap(ret);
    }
    /**
     * @returns {Operation | undefined}
     */
    get_undo() {
        const ret = wasm.editorsave_get_undo(this.__wbg_ptr);
        return ret === 0 ? undefined : Operation.__wrap(ret);
    }
    /**
     * @param {number} offset
     * @param {string} insert
     * @param {string} _delete
     */
    insert_modified(offset, insert, _delete) {
        const val3 = +offset;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(insert, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(_delete, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.editorsave_insert_modified(this.__wbg_ptr, val3, ptr0, len0, ptr1, len1);
    }
    /**
     * @returns {boolean}
     */
    is_saved() {
        const ret = wasm.editorsave_is_saved(this.__wbg_ptr);
        return ret !== 0;
    }
    constructor() {
        const ret = wasm.editorsave_new();
        this.__wbg_ptr = ret;
        EditorSaveFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    set_saved() {
        wasm.editorsave_set_saved(this.__wbg_ptr);
    }
}
if (Symbol.dispose) EditorSave.prototype[Symbol.dispose] = EditorSave.prototype.free;

export class ExplorerOperation {
    static __wrap(ptr) {
        const obj = Object.create(ExplorerOperation.prototype);
        obj.__wbg_ptr = ptr;
        ExplorerOperationFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ExplorerOperationFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_exploreroperation_free(ptr, 0);
    }
    /**
     * @returns {ActionType}
     */
    get action_type() {
        const ret = wasm.exploreroperation_action_type(this.__wbg_ptr);
        return ActionType.__wrap(ret);
    }
    /**
     * @returns {string}
     */
    get path() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.exploreroperation_path(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
}
if (Symbol.dispose) ExplorerOperation.prototype[Symbol.dispose] = ExplorerOperation.prototype.free;

export class ExplorerSave {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ExplorerSaveFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_explorersave_free(ptr, 0);
    }
    /**
     * @returns {ExplorerOperation | undefined}
     */
    get_redo() {
        const ret = wasm.explorersave_get_redo(this.__wbg_ptr);
        return ret === 0 ? undefined : ExplorerOperation.__wrap(ret);
    }
    /**
     * @returns {ExplorerOperation | undefined}
     */
    get_undo() {
        const ret = wasm.explorersave_get_undo(this.__wbg_ptr);
        return ret === 0 ? undefined : ExplorerOperation.__wrap(ret);
    }
    /**
     * @param {string} path
     * @param {ActionType} action_type
     */
    insert_modified(path, action_type) {
        let ptr0, len0, ptr1;
        try {
            ptr0 = passStringToWasm0(path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            _assertClass(action_type, ActionType);
            ptr1 = action_type.__destroy_into_raw();
        } catch (e) {
            if (ptr1) wasm.__wbg_actiontype_free(ptr1, 1);
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.explorersave_insert_modified(this.__wbg_ptr, ptr0, len0, ptr1);
    }
    constructor() {
        const ret = wasm.explorersave_new();
        this.__wbg_ptr = ret;
        ExplorerSaveFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) ExplorerSave.prototype[Symbol.dispose] = ExplorerSave.prototype.free;

export class FileStorage {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FileStorageFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_filestorage_free(ptr, 0);
    }
    /**
     * @param {number} parent_id
     * @param {number} child_id
     */
    add_child(parent_id, child_id) {
        wasm.filestorage_add_child(this.__wbg_ptr, parent_id, child_id);
    }
    /**
     * @param {number} id
     */
    add_copied_element(id) {
        wasm.filestorage_add_copied_element(this.__wbg_ptr, id);
    }
    /**
     * @param {number} id
     */
    add_cutted_element(id) {
        wasm.filestorage_add_cutted_element(this.__wbg_ptr, id);
    }
    /**
     * @param {string} name
     * @param {number} kind
     * @param {number | null | undefined} parent
     * @param {number} id
     * @param {string | null} [path]
     * @returns {number}
     */
    add_element(name, kind, parent, id, path) {
        const val3 = +kind;
        const val4 = +(isLikeNone(parent) ? Number.MAX_SAFE_INTEGER : (parent) >>> 0);
        const val5 = +id;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(path) ? 0 : passStringToWasm0(path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.filestorage_add_element(this.__wbg_ptr, ptr0, len0, val3, val4, val5, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * @param {number} id
     */
    add_selected_element(id) {
        wasm.filestorage_add_selected_element(this.__wbg_ptr, id);
    }
    clear() {
        wasm.filestorage_clear(this.__wbg_ptr);
    }
    clear_copied_elements() {
        wasm.filestorage_clear_copied_elements(this.__wbg_ptr);
    }
    clear_cutted_elements() {
        wasm.filestorage_clear_cutted_elements(this.__wbg_ptr);
    }
    clear_selected_elements() {
        wasm.filestorage_clear_selected_elements(this.__wbg_ptr);
    }
    /**
     * @param {number} id
     */
    close_directory(id) {
        wasm.filestorage_close_directory(this.__wbg_ptr, id);
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    contains(id) {
        const ret = wasm.filestorage_contains(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @returns {Uint32Array}
     */
    get_all_ids() {
        const ret = wasm.filestorage_get_all_ids(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} parent_id
     * @param {number} child_index
     * @returns {number | undefined}
     */
    get_child(parent_id, child_index) {
        const ret = wasm.filestorage_get_child(this.__wbg_ptr, parent_id, child_index);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
    }
    /**
     * @param {number} parent_id
     * @param {number} child_id
     * @returns {number | undefined}
     */
    get_child_index(parent_id, child_id) {
        const ret = wasm.filestorage_get_child_index(this.__wbg_ptr, parent_id, child_id);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
    }
    /**
     * @param {number} id
     * @returns {Uint32Array}
     */
    get_children(id) {
        const ret = wasm.filestorage_get_children(this.__wbg_ptr, id);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} id
     * @returns {number}
     */
    get_children_count(id) {
        const ret = wasm.filestorage_get_children_count(this.__wbg_ptr, id);
        return ret >>> 0;
    }
    /**
     * @param {number} id
     * @returns {string | undefined}
     */
    get_content(id) {
        const ret = wasm.filestorage_get_content(this.__wbg_ptr, id);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    get_cutted_elements() {
        const ret = wasm.filestorage_get_cutted_elements(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} id
     * @returns {number | undefined}
     */
    get_index(id) {
        const ret = wasm.filestorage_get_index(this.__wbg_ptr, id);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
    }
    /**
     * @param {number} id
     * @returns {number}
     */
    get_kind(id) {
        const ret = wasm.filestorage_get_kind(this.__wbg_ptr, id);
        return ret;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    get_loaded(id) {
        const ret = wasm.filestorage_get_loaded(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    get_modified(id) {
        const ret = wasm.filestorage_get_modified(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @param {number} id
     * @returns {string | undefined}
     */
    get_name(id) {
        const ret = wasm.filestorage_get_name(this.__wbg_ptr, id);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    get_open(id) {
        const ret = wasm.filestorage_get_open(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @param {number} id
     * @returns {number | undefined}
     */
    get_parent(id) {
        const ret = wasm.filestorage_get_parent(this.__wbg_ptr, id);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
    }
    /**
     * @param {number} id
     * @returns {string | undefined}
     */
    get_path(id) {
        const ret = wasm.filestorage_get_path(this.__wbg_ptr, id);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * @param {number} file_id
     * @returns {Operation | undefined}
     */
    get_redo(file_id) {
        const ret = wasm.filestorage_get_redo(this.__wbg_ptr, file_id);
        return ret === 0 ? undefined : Operation.__wrap(ret);
    }
    /**
     * @returns {Uint32Array}
     */
    get_selected_elements() {
        const ret = wasm.filestorage_get_selected_elements(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} file_id
     * @returns {Operation | undefined}
     */
    get_undo(file_id) {
        const ret = wasm.filestorage_get_undo(this.__wbg_ptr, file_id);
        return ret === 0 ? undefined : Operation.__wrap(ret);
    }
    /**
     * @returns {number}
     */
    get_visible_count() {
        const ret = wasm.filestorage_get_visible_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} index
     * @returns {number | undefined}
     */
    get_visible_element(index) {
        const ret = wasm.filestorage_get_visible_element(this.__wbg_ptr, index);
        return ret === Number.MAX_SAFE_INTEGER ? undefined : ret;
    }
    /**
     * @returns {boolean}
     */
    has_selected_elements() {
        const ret = wasm.filestorage_has_selected_elements(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} file_id
     * @param {number} offset
     * @param {string} inserted_text
     * @param {string} deleted_text
     */
    insert_modified(file_id, offset, inserted_text, deleted_text) {
        const val3 = +file_id;
        const val4 = +offset;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(inserted_text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(deleted_text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.filestorage_insert_modified(this.__wbg_ptr, val3, val4, ptr0, len0, ptr1, len1);
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    is_cutted(id) {
        const ret = wasm.filestorage_is_cutted(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    is_empty() {
        const ret = wasm.filestorage_is_empty(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    is_hovered(id) {
        const ret = wasm.filestorage_is_hovered(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @param {number} file_id
     * @returns {boolean}
     */
    is_saved(file_id) {
        const ret = wasm.filestorage_is_saved(this.__wbg_ptr, file_id);
        return ret !== 0;
    }
    /**
     * @param {number} id
     * @returns {boolean}
     */
    is_selected(id) {
        const ret = wasm.filestorage_is_selected(this.__wbg_ptr, id);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    len() {
        const ret = wasm.filestorage_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.filestorage_new();
        this.__wbg_ptr = ret;
        FileStorageFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} id
     */
    open_directory(id) {
        wasm.filestorage_open_directory(this.__wbg_ptr, id);
    }
    /**
     * @param {number} parent_id
     * @param {number} child_id
     */
    remove_child(parent_id, child_id) {
        wasm.filestorage_remove_child(this.__wbg_ptr, parent_id, child_id);
    }
    /**
     * @param {number} id
     */
    remove_element(id) {
        wasm.filestorage_remove_element(this.__wbg_ptr, id);
    }
    /**
     * @param {number} id
     */
    remove_selected_element(id) {
        wasm.filestorage_remove_selected_element(this.__wbg_ptr, id);
    }
    /**
     * @param {number} id
     * @param {string} value
     */
    set_content(id, value) {
        const val2 = +id;
        const ptr0 = passStringToWasm0(value, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.filestorage_set_content(this.__wbg_ptr, val2, ptr0, len0);
    }
    /**
     * @param {number} id
     * @param {boolean} value
     */
    set_hover(id, value) {
        wasm.filestorage_set_hover(this.__wbg_ptr, id, value);
    }
    /**
     * @param {number} id
     * @param {boolean} value
     */
    set_loaded(id, value) {
        wasm.filestorage_set_loaded(this.__wbg_ptr, id, value);
    }
    /**
     * @param {number} id
     * @param {boolean} value
     */
    set_modified(id, value) {
        wasm.filestorage_set_modified(this.__wbg_ptr, id, value);
    }
    /**
     * @param {number} id
     * @param {string} new_name
     */
    set_name(id, new_name) {
        const val2 = +id;
        const ptr0 = passStringToWasm0(new_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.filestorage_set_name(this.__wbg_ptr, val2, ptr0, len0);
    }
    /**
     * @param {number} id
     * @param {boolean} value
     */
    set_open(id, value) {
        wasm.filestorage_set_open(this.__wbg_ptr, id, value);
    }
    /**
     * @param {number} parent_id
     * @param {number} child_id
     */
    set_parent(parent_id, child_id) {
        wasm.filestorage_set_parent(this.__wbg_ptr, parent_id, child_id);
    }
    /**
     * @param {number} file_id
     */
    set_saved(file_id) {
        wasm.filestorage_set_saved(this.__wbg_ptr, file_id);
    }
    /**
     * @param {number} parent_id
     */
    sort_directory(parent_id) {
        wasm.filestorage_sort_directory(this.__wbg_ptr, parent_id);
    }
}
if (Symbol.dispose) FileStorage.prototype[Symbol.dispose] = FileStorage.prototype.free;

export class Operation {
    static __wrap(ptr) {
        const obj = Object.create(Operation.prototype);
        obj.__wbg_ptr = ptr;
        OperationFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        OperationFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_operation_free(ptr, 0);
    }
    /**
     * @returns {string}
     */
    get deleted_text() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.operation_deleted_text(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get inserted_text() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.operation_inserted_text(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    get offset() {
        const ret = wasm.operation_offset(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Operation.prototype[Symbol.dispose] = Operation.prototype.free;
export function __wbg___wbindgen_throw_4c88d8bf264fd984(arg0, arg1) {
    throw new Error(getStringFromWasm0(arg0, arg1));
}
export function __wbindgen_generic_0000000000000001(arg0, arg1) {
    // Cast intrinsic for `Ref(String) -> Externref`.
    const ret = getStringFromWasm0(arg0, arg1);
    return ret;
}
export function __wbindgen_init_externref_table() {
    const table = wasm.__wbindgen_externrefs;
    table.set(0, undefined);
    table.set(1024, undefined);
    table.set(1025, null);
    table.set(1026, true);
    table.set(1027, false);
}
const ActionTypeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_actiontype_free(ptr, 1));
const EditorSaveFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_editorsave_free(ptr, 1));
const ExplorerOperationFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_exploreroperation_free(ptr, 1));
const ExplorerSaveFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_explorersave_free(ptr, 1));
const FileStorageFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_filestorage_free(ptr, 1));
const OperationFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_operation_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;


let wasm;
export function __wbg_set_wasm(val) {
    wasm = val;
}

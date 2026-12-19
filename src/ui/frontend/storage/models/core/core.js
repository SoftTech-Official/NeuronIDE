/* @ts-self-types="./core.d.ts" */
import * as wasm from "./core_bg.wasm";
import { __wbg_set_wasm } from "./core_bg.js";

__wbg_set_wasm(wasm);
wasm.__wbindgen_start();
export {
    ActionType, EditorSave, ExplorerOperation, ExplorerSave, FileStorage, Operation
} from "./core_bg.js";

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct EditorSave {
    current_pos: usize,
    saved_position: usize,

    offset_text: Vec<usize>,
    inserted_text: Vec<String>,
    deleted_text: Vec<String>,
}

#[wasm_bindgen]
pub struct Operation {
    offset: usize,
    inserted_text: String,
    deleted_text: String,
}

#[wasm_bindgen]
impl Operation {
    #[wasm_bindgen(getter)]
    pub fn offset(&self) -> usize {
        self.offset
    }

    #[wasm_bindgen(getter)]
    pub fn inserted_text(&self) -> String {
        self.inserted_text.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn deleted_text(&self) -> String {
        self.deleted_text.clone()
    }
}


#[wasm_bindgen]
#[derive(Clone)]
pub struct ExplorerOperation {
    path: String,
    action_type: ActionType,
}

#[wasm_bindgen]
pub struct ExplorerSave {
    current_pos: usize,
    operations: Vec<ExplorerOperation>,
}

#[wasm_bindgen]
impl EditorSave {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            current_pos: 0,
            saved_position: 0,
            offset_text: Vec::new(),
            inserted_text: Vec::new(),
            deleted_text: Vec::new(),
        }
    }

    pub fn insert_modified(&mut self, offset: usize, insert: String, delete: String) {
        if self.current_pos < self.offset_text.len() && self.saved_position > self.current_pos {
            self.saved_position = usize::MAX;
        }

        self.offset_text.truncate(self.current_pos);
        self.inserted_text.truncate(self.current_pos);
        self.deleted_text.truncate(self.current_pos);

        self.offset_text.push(offset);
        self.inserted_text.push(insert);
        self.deleted_text.push(delete);

        self.current_pos += 1;
    }

    pub fn get_redo(&mut self) -> Option<Operation> {
        if self.current_pos >= self.offset_text.len() {
            return None;
        }

        let pos = self.current_pos;

        let operation = Operation {
            offset: self.offset_text[pos],
            inserted_text: self.inserted_text[pos].clone(),
            deleted_text: self.deleted_text[pos].clone(),
        };

        self.current_pos += 1;

        Some(operation)
    }

    pub fn get_undo(&mut self) -> Option<Operation> {
        if self.current_pos == 0 {
            return None;
        }

        self.current_pos -= 1;

        let pos = self.current_pos;

        Some(Operation {
            offset: self.offset_text[pos],
            inserted_text: self.inserted_text[pos].clone(),
            deleted_text: self.deleted_text[pos].clone(),
        })
    }

    pub fn set_saved(&mut self) {
        self.saved_position = self.current_pos;
    }

    pub fn is_saved(&self) -> bool {
        println!("checking");
        self.current_pos == self.saved_position
    }
}

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
#[derive(Clone)]
pub struct ActionType {
    action: u8,
    kind: u8,
    old: Option<String>,
    new: Option<String>,
}

#[wasm_bindgen]
impl ActionType {
    pub fn created(kind: u8) -> Self {
        Self { action: 0, kind, old: None, new: None }
    }

    pub fn renamed(kind: u8, old: String, new: String) -> Self {
        Self { action: 1, kind, old: Some(old), new: Some(new) }
    }

    pub fn deleted(kind: u8) -> Self {
        Self { action: 2, kind, old: None, new: None }
    }

    #[wasm_bindgen(getter)]
    pub fn action(&self) -> u8 {
        self.action
    }

    #[wasm_bindgen(getter)]
    pub fn kind(&self) -> u8 {
        self.kind
    }

    #[wasm_bindgen(getter)]
    pub fn old(&self) -> Option<String> {
        self.old.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn new(&self) -> Option<String> {
        self.new.clone()
    }
}

#[wasm_bindgen]
impl ExplorerOperation {
    #[wasm_bindgen(getter)]
    pub fn path(&self) -> String {
        self.path.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn action_type(&self) -> ActionType {
        self.action_type.clone()
    }
}

#[wasm_bindgen]
impl ExplorerSave {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            current_pos: 0,
            operations: Vec::new(),
        }
    }

    pub fn insert_modified(&mut self, path: String, action_type: ActionType) {
        self.operations.truncate(self.current_pos);

        self.operations.push(ExplorerOperation {
            path,
            action_type,
        });

        self.current_pos += 1;
    }

    pub fn get_redo(&mut self) -> Option<ExplorerOperation> {
        if self.current_pos >= self.operations.len() {
            return None;
        }

        let operation = self.operations[self.current_pos].clone();
        self.current_pos += 1;

        Some(operation)
    }

    pub fn get_undo(&mut self) -> Option<ExplorerOperation> {
        if self.current_pos == 0 {
            return None;
        }

        self.current_pos -= 1;

        Some(self.operations[self.current_pos].clone())
    }
}
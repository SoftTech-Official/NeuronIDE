
use wasm_bindgen::prelude::*;
use std::collections::{HashMap, HashSet};
pub mod saving;
use crate::saving::{EditorSave, Operation};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileType {
    File,
    Directory,
    Unknown,
}

#[wasm_bindgen]
pub struct FileStorage {
    id_to_index: HashMap<u32, usize>,
    visible: Vec<u32>,

    ids: Vec<u32>,
    names: Vec<String>,
    kinds: Vec<FileType>,    
    modified: Vec<bool>,
    path: Vec<Option<String>>,

    is_open: Vec<bool>,
    is_saved: Vec<bool>,
    on_hover: Vec<bool>,
    rendered: Vec<bool>,
    loaded: Vec<bool>,

    content: Vec<Option<String>>,
    parents: Vec<Option<u32>>,
    children: Vec<Vec<u32>>,

    projects: HashSet<u32>,
    selected_elements: HashSet<u32>,
    copied_elements: HashSet<u32>,
    cutted_elements: HashSet<u32>,

    next_id: u32,
    opened_file: Option<u32>,
    saves: HashMap<u32, EditorSave>,
}

#[wasm_bindgen]
impl FileStorage {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            id_to_index: HashMap::new(),
            visible: Vec::new(),
            ids: Vec::new(),
            names: Vec::new(),
            kinds: Vec::new(),
            modified: Vec::new(),
            path: Vec::new(),
            is_open: Vec::new(),
            is_saved: Vec::new(),
            on_hover: Vec::new(),
            rendered: Vec::new(),
            loaded: Vec::new(),
            content: Vec::new(),
            parents: Vec::new(),
            children: Vec::new(),
            projects: HashSet::new(),
            selected_elements: HashSet::new(),
            copied_elements: HashSet::new(),
            cutted_elements: HashSet::new(),

            next_id: 1,
            opened_file: None,
            saves: HashMap::new(),
        }
    }

    pub fn add_element(&mut self, name: String, kind: u8, parent: Option<u32>, id: u32, path: Option<String>) -> Result<u32, JsValue> {
        let parent_index = match parent {
            Some(parent_id) => { 
                Some(*self.id_to_index.get(&parent_id).ok_or_else(|| 
                    JsValue::from_str("Parent not found"))?) 
                }
            None => None,
        };

        let index = self.ids.len();
        let kind = match kind {
            0 => FileType::File,
            1 => FileType::Directory,
            _ => FileType::Unknown,
        };

        if kind == FileType::File { self.saves.insert(id, EditorSave::new()); }

        self.id_to_index.insert(id, index);

        self.ids.push(id);
        self.names.push(name);
        self.kinds.push(kind);
        self.modified.push(true);
        self.path.push(path);

        self.is_open.push(false);
        self.is_saved.push(false);
        self.on_hover.push(false);
        self.rendered.push(false);
        self.loaded.push(false);

        self.content.push(None);
        self.parents.push(parent);
        self.children.push(Vec::new());

        if let Some(parent_index) = parent_index {
            self.children[parent_index].push(id);
        } else {
            self.projects.insert(id);
            self.visible.push(id);
        }

        Ok(id)
    }

    pub fn remove_element(&mut self, id: u32) {
        self.selected_elements.remove(&id);
        self.copied_elements.remove(&id);
        self.cutted_elements.remove(&id);

        if let Some(index) = self.id_to_index.remove(&id) {
            if let Some(parent_id) = self.parents[index] {
                if let Some(&parent_index) = self.id_to_index.get(&parent_id) {
                    self.children[parent_index].retain(|&child_id| child_id != id);
                }
            } else {
                self.projects.remove(&id);
            }

            self.ids.remove(index);
            self.names.remove(index);
            self.kinds.remove(index);
            self.modified.remove(index);
            self.is_open.remove(index);
            self.is_saved.remove(index);
            self.on_hover.remove(index);
            self.rendered.remove(index);
            self.loaded.remove(index);
            self.content.remove(index);
            self.parents.remove(index);
            self.children.remove(index);
            self.path.remove(index);
            self.saves.remove(&id);

            for (i, element_id) in self.ids.iter().enumerate() {
                self.id_to_index.insert(*element_id, i);
            }
        }
    }

    pub fn insert_modified(&mut self, file_id: u32, offset: usize, inserted_text: String, deleted_text: String) {
        if let Some(save) = self.saves.get_mut(&file_id) {
            save.insert_modified(offset, inserted_text, deleted_text);
        }
    }

    pub fn is_saved(&self, file_id: u32) -> bool {
        match self.saves.get(&file_id) {
            Some(save) => save.is_saved(),
            None => false,
        }
    }

    pub fn set_saved(&mut self, file_id: u32) {
        if let Some(save) = self.saves.get_mut(&file_id) {
            save.set_saved();
        }
    }

    pub fn get_undo(&mut self, file_id: u32) -> Option<Operation> {
        self.saves.get_mut(&file_id)?.get_undo()
    }

    pub fn get_redo(&mut self, file_id: u32) -> Option<Operation> {
        self.saves.get_mut(&file_id)?.get_redo()
    }

    fn sort_children(&self, children: &mut Vec<u32>) {
        children.sort_by_cached_key(|id| {
            let index = self.id_to_index[id];

            let priority = match self.kinds[index] {
                FileType::Directory => 0,
                FileType::File => 1,
                _ => 2,
            };

            (priority, self.names[index].to_lowercase())
        });
    }

    pub fn sort_directory(&mut self, parent_id: u32) {
        let Some(&index) = self.id_to_index.get(&parent_id) else {
            return;
        };

        let mut children = std::mem::take(&mut self.children[index]);

        self.sort_children(&mut children);
        self.children[index] = children;
    }
    

    pub fn get_children(&self, id: u32) -> Vec<u32> {
        let Some(&index) = self.id_to_index.get(&id) else {
            return Vec::new();
        };

        self.children[index].clone()
    }

    pub fn get_child(&self, parent_id: u32, child_index: usize) -> Option<u32> {
        let parent_index = *self.id_to_index.get(&parent_id)?;
        self.children[parent_index].get(child_index).copied()
    }

    pub fn get_modified(&self, id: u32) -> bool {
        self.id_to_index.get(&id).map(|&index| self.modified[index]).unwrap_or(false)
    }

    pub fn set_hover(&mut self, id: u32, value: bool) {
        if let Some(&index) = self.id_to_index.get(&id) {
            self.on_hover[index] = value;
        }
    }

    pub fn set_modified(&mut self, id: u32, value: bool) {
        if let Some(&index) = self.id_to_index.get(&id) {
            self.modified[index] = value;
        }
    }

    pub fn set_parent(&mut self, parent_id: u32, child_id: u32) {
        if let Some(&index) = self.id_to_index.get(&child_id) {
            if self.id_to_index.contains_key(&parent_id) { self.parents[index] = Some(parent_id); }
        }
    }

    pub fn add_child(&mut self, parent_id: u32, child_id: u32) {
        let Some(&parent_index) = self.id_to_index.get(&parent_id) else {
            return;
        };

        if !self.id_to_index.contains_key(&child_id) { return; }
        let children = &self.children[parent_index];

        if children.contains(&child_id) { return; }
        self.children[parent_index].push(child_id);
    }

    pub fn get_child_index(&self, parent_id: u32, child_id: u32) -> Option<usize> {
        let parent_index = *self.id_to_index.get(&parent_id)?;

        self.children[parent_index].iter().position(|&id| id == child_id)
    }

    pub fn remove_child(&mut self, parent_id: u32, child_id: u32) {
        let Some(&parent_index) = self.id_to_index.get(&parent_id) else { return; };
        self.children[parent_index].retain(|&id| id != child_id);
    }

    pub fn open_directory(&mut self, id: u32) {
        let Some(&index) = self.id_to_index.get(&id) else {
            return;
        };

        if self.kinds[index] != FileType::Directory {
            return;
        }

        let Some(position) = self.visible.iter().position(|&x| x == id) else {
            return;
        };

        self.is_open[index] = true;

        let mut children: Vec<u32> = self.children[index].iter().copied().collect();

        self.sort_children(&mut children);
        self.visible.splice(position + 1..position + 1, children);
    }

    pub fn close_directory(&mut self, id: u32) {
        let Some(&index) = self.id_to_index.get(&id) else { return; };
        self.is_open[index] = false;

        let Some(position) = self.visible.iter().position(|&x| x == id) else { return; };

        let mut remove_ids = HashSet::new();

        self.collect_descendants(id, &mut remove_ids);
        self.visible.retain(|x| !remove_ids.contains(x));
        let _ = position;
    }

    fn collect_descendants(&self, id: u32, result: &mut HashSet<u32>) {
        let Some(&index) = self.id_to_index.get(&id) else { return; };

        for &child in &self.children[index] {
            result.insert(child);
            self.collect_descendants(child, result);
        }
    }

    pub fn get_visible_element(&self, index: usize) -> Option<u32> {
        self.visible.get(index).copied()
    }

    pub fn get_visible_count(&self) -> usize {
        self.visible.len()
    }

    pub fn is_empty(&self) -> bool {
        self.ids.is_empty()
    }

    pub fn set_loaded(&mut self, id: u32, value: bool) {
        if let Some(&index) = self.id_to_index.get(&id) {
            self.loaded[index] = value;
        }
    }

    pub fn set_open(&mut self, id: u32, value: bool) {
        if let Some(&index) = self.id_to_index.get(&id) {
            self.is_open[index] = value;
        }
    }

    pub fn set_name(&mut self, id: u32, new_name: String) {
        if let Some(&index) = self.id_to_index.get(&id) {
            self.names[index] = new_name;
        }
    }

    pub fn get_name(&self, id: u32) -> Option<String> {
        let index = *self.id_to_index.get(&id)?;
        Some(self.names[index].clone())
    }

    pub fn get_kind(&self, id: u32) -> u8 {
        let Some(&index) = self.id_to_index.get(&id) else {
            return 2;
        };

        match self.kinds[index] {
            FileType::File => 0,
            FileType::Directory => 1,
            FileType::Unknown => 2,
        }
    }

    pub fn get_path(&self, id: u32) -> Option<String> {
        let index = *self.id_to_index.get(&id)?;
        self.path.get(index)?.clone()
    }

    pub fn get_parent(&self, id: u32) -> Option<u32> {
        let index = *self.id_to_index.get(&id)?;
        self.parents[index]
    }

    pub fn get_open(&self, id: u32) -> bool {
        self.id_to_index.get(&id).map(|&index| self.is_open[index]).unwrap_or(false)
    }

    pub fn get_loaded(&self, id: u32) -> bool {
        self.id_to_index.get(&id).map(|&index| self.loaded[index]).unwrap_or(false)
    }

    pub fn contains(&self, id: u32) -> bool {
        self.id_to_index.contains_key(&id)
    }

    pub fn get_all_ids(&self) -> Vec<u32> {
        self.ids.clone()
    }

    pub fn len(&self) -> usize {
        self.ids.len()
    }

    pub fn get_content(&self, id: u32) -> Option<String> {
        let index = *self.id_to_index.get(&id)?;
        self.content[index].clone()
    }

    pub fn set_content(&mut self, id: u32, value: String) {
        if let Some(&index) = self.id_to_index.get(&id) {
            self.content[index] = Some(value);
        }
    }

    
    pub fn clear_selected_elements(&mut self) {
        self.selected_elements.clear();
    }

    pub fn get_selected_elements(&self) -> Vec<u32> {
        self.selected_elements.iter().copied().collect()
    }

    pub fn has_selected_elements(&self) -> bool {
        !self.selected_elements.is_empty()
    }

    pub fn add_copied_element(&mut self, id: u32) {
        if self.id_to_index.contains_key(&id) {
            self.copied_elements.insert(id);
        }
    }

    pub fn clear_copied_elements(&mut self) {
        self.copied_elements.clear();
    }

    pub fn get_cutted_elements(&self) -> Vec<u32> {
        self.cutted_elements.iter().copied().collect()
    }

    pub fn add_cutted_element(&mut self, id: u32) {
        if self.id_to_index.contains_key(&id) {
            self.cutted_elements.insert(id);
        }
    }

    pub fn clear_cutted_elements(&mut self) {
        self.cutted_elements.clear();
    }

    pub fn add_selected_element(&mut self, id: u32) {
        if self.id_to_index.contains_key(&id) {
            self.selected_elements.insert(id);
        }
    }

    pub fn remove_selected_element(&mut self, id: u32) {
        self.selected_elements.remove(&id);
    }

    pub fn is_selected(&self, id: u32) -> bool {
        self.selected_elements.contains(&id)
    }

    pub fn is_cutted(&self, id: u32) -> bool {
        self.cutted_elements.contains(&id)
    }
 
    pub fn is_hovered(&self, id: u32) -> bool {
        self.id_to_index.get(&id).map(|&index| self.on_hover[index]).unwrap_or(false)
    }

    pub fn get_index(&self, id: u32) -> Option<usize> {
        self.id_to_index.get(&id).copied()
    }

    pub fn get_children_count(&self, id: u32) -> usize {
        let Some(&index) = self.id_to_index.get(&id) else {
            return 0;
        };

        self.children[index].len()
    }
    

    pub fn clear(&mut self) {
        self.id_to_index.clear();
        self.visible.clear();

        self.ids.clear();
        self.names.clear();
        self.kinds.clear();
        self.modified.clear();
        self.path.clear();

        self.is_open.clear();
        self.is_saved.clear();
        self.on_hover.clear();
        self.rendered.clear();
        self.loaded.clear();

        self.content.clear();
        self.parents.clear();
        self.children.clear();

        self.projects.clear();
        self.selected_elements.clear();
        self.copied_elements.clear();
        self.cutted_elements.clear();
        self.saves.clear();

        self.next_id = 1;
        self.opened_file = None;
    }
}

use std::collections::{HashSet, HashMap};

pub struct ElementPath {
    name: String,
    parent: Option<i32>,
    parent_path: Option<String>,
    window: String,
}

pub struct Directory {
    current_file: i32,
    paths: HashMap<i32, ElementPath>
}

impl Directory {
    pub fn new() -> Self {
        Self {
            current_file: 0,
            paths: HashMap::new(),
        }
    }

    pub fn new_file(&mut self, parent_id: Option<i32>, parent_path: Option<String>, name: String, window: String) -> i32 {
        let existing = self.paths.iter().find(|(_, element)| {
            element.parent == parent_id && element.name == name
        });

        if let Some((id, _)) = existing {
            return *id;
        }

        self.current_file += 1;
        let id = self.current_file;
        self.paths.insert(id, ElementPath { name, parent: parent_id, parent_path, window: window });

        id
    }

    pub fn new_files(&mut self, parent_id: Option<i32>, parent_path: Option<String>, names: Vec<String>, count: i32, window: String) -> Vec<i32> {
        let mut files: Vec<i32> = Vec::new();

        for name in names.into_iter().take(count.max(0) as usize) {
            files.push(self.new_file(parent_id, parent_path.clone(), name, window.clone()));
        }

        files
    }

    pub fn reset_directory(&mut self, window: String) {
        self.paths.retain(|_, element| element.window != window);
    }
}
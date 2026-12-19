pub struct Directory {
    current_file: i32,
}

impl Directory {
    pub fn new() -> Self {
        Self {
            current_file: 0,
        }
    }

    pub fn new_file(&mut self) -> i32 {
        self.current_file += 1;
        self.current_file
    }

    pub fn new_files(&mut self, count: i32) -> Vec<i32> {
        let mut files: Vec<i32> = Vec::new();

        for _ in 0..count {
            files.push(self.new_file());
        }

        return files;
    }
}
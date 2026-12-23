
use ropey::Rope;
use std::collections::HashMap;

pub struct Docuement {
    current_id: i32,
    documents: HashMap<i32, Vec<i32>>,
    context: HashMap<i32, Rope>,
    encoding: HashMap<i32, String>,
}

use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangePosition {
    pub offset: usize,
    pub text: Option<String>,
    pub remove: Option<usize>,
}

impl Docuement {
    pub fn new() -> Self {
        Self {
            current_id: 0,
            documents: HashMap::new(),
            context: HashMap::new(),
            encoding: HashMap::new(),
        }
    }

    fn new_id(&mut self) -> i32 {
        self.current_id += 1;

        return self.current_id;
    }

    pub fn update_changes(&mut self, document_id: i32, context_id: i32, mut changes: Vec<ChangePosition>) -> Result<(), String> {
        let rope = self.get_rope_mut(document_id, context_id)?;
        changes.sort_by(|a, b| b.offset.cmp(&a.offset));

        for change in changes {
            let end = change.offset.checked_add(change.remove.unwrap_or(0)).ok_or("Invalid range")?;

            if end > rope.len_chars() { return Err("Offset out of bounds".into()); }
            if let Some(remove) = change.remove.filter(|&length| length > 0) { rope.try_remove(change.offset..end).map_err(|e| e.to_string())?; }
            if let Some(text) = change.text { rope.try_insert(change.offset, &text).map_err(|e| e.to_string())?; }
        }

        Ok(())
    }

    fn get_rope(&self, document_id: i32, context_id: i32) -> Result<&Rope, String> {
        let contexts = self.documents.get(&document_id).ok_or("Document not found")?;
        if !contexts.contains(&context_id) { return Err("Context does not belong to this document".into()); }

        self.context.get(&context_id).ok_or_else(|| "Context not found".into())
    }

    fn get_rope_mut(&mut self, document_id: i32, context_id: i32) -> Result<&mut Rope, String> {
        let contexts = self.documents.get(&document_id).ok_or("Document not found")?;
        if !contexts.contains(&context_id) { return Err("Context does not belong to this document".into()); }

        self.context.get_mut(&context_id).ok_or_else(|| "Context not found".into())
    }

    pub fn new_document(&mut self) -> i32 {
        let document_id = self.new_id();
        self.documents.insert(document_id, Vec::new());

        document_id
    }

    pub fn remove_document(&mut self, document_id: i32) {
        self.documents.remove(&document_id);
    }

    pub fn new_context(&mut self, document_id: i32, context_id: i32) -> Result<(), String> {
        let contexts = self.documents.get_mut(&document_id).ok_or("Document not found")?;

        if !contexts.contains(&context_id) {
            contexts.push(context_id);
        }

        self.context.entry(context_id).or_insert_with(Rope::new);

        Ok(())
    }

    pub fn swap_context(&mut self, from: i32, to: i32, id: i32) -> Result<(), String> {
        let from_contexts = self.documents.get_mut(&from).ok_or("Source document not found")?;
        if !from_contexts.contains(&id) { return Err("Context does not belong to source document".into()); }

        from_contexts.retain(|&context_id| context_id != id);

        let to_contexts = self.documents.get_mut(&to).ok_or("Target document not found")?;
        if !to_contexts.contains(&id) {
            to_contexts.push(id);
        }

        Ok(())
    }

    pub fn has_opened(&self, context_id: i32) -> bool {
        self.context.contains_key(&context_id)
    }

    pub fn remove_context(&mut self, document_id: i32, context_id: i32) -> Result<(), String> {
        let contexts = self.documents.get_mut(&document_id).ok_or("Document not found")?;

        if !contexts.contains(&context_id) {
            return Err("Context does not belong to this document".into());
        }

        contexts.retain(|&id| id != context_id);
        let has_parents = self.documents.values().any(|contexts| contexts.contains(&context_id));

        if !has_parents {
            self.context.remove(&context_id);
        }

        Ok(())
    }

    pub fn has_context(&self, document_id: i32, context_id: i32) -> bool {
        self.documents.get(&document_id).is_some_and(|contexts| contexts.contains(&context_id)) && self.context.contains_key(&context_id)
    }

    pub fn insert_text(&mut self, document_id: i32, context_id: i32, text: String, offset: usize) -> Result<(), String> {
        let rope = self.get_rope_mut(document_id, context_id)?;
        if offset > rope.len_chars() { return Err("Offset out of bounds".into()); }

        rope.try_insert(offset, &text).map_err(|e| e.to_string())
    }

    pub fn remove_text(&mut self, document_id: i32, context_id: i32, offset: usize, length: usize) -> Result<(), String> {
        let rope = self.get_rope_mut(document_id, context_id)?;
        let end = offset.checked_add(length).ok_or("Invalid range")?;

        if end > rope.len_chars() { return Err("Offset out of bounds".into()); }
        rope.try_remove(offset..end).map_err(|e| e.to_string())
    }

    pub fn get_text(&self, document_id: i32, context_id: i32) -> Result<String, String> {
        Ok(self.get_rope(document_id, context_id)?.to_string())
    }

    pub fn get_buffer_text(&self, document_id: i32, context_id: i32) -> Result<String, String> {
        self.get_text(document_id, context_id)
    }

    pub fn set_text(&mut self, document_id: i32, context_id: i32, text: String) -> Result<(), String> {
        let rope = self.get_rope_mut(document_id, context_id)?;
        *rope = Rope::from_str(&text);
        Ok(())
    }

    pub fn char_count(&self, document_id: i32, context_id: i32) -> Result<usize, String> {
        Ok(self.get_rope(document_id, context_id)?.len_chars())
    }

    pub fn line_count(&self, document_id: i32, context_id: i32) -> Result<usize, String> {
        Ok(self.get_rope(document_id, context_id)?.len_lines())
    }

    pub fn get_line(&self, document_id: i32, context_id: i32, line: usize) -> Result<Option<String>, String> {
        Ok(self.get_rope(document_id, context_id)?.get_line(line).map(|line| line.to_string()))
    }

    pub fn get_lines(&self, document_id: i32, context_id: i32, start: usize, end: usize) -> Result<Vec<String>, String> {
        let rope = self.get_rope(document_id, context_id)?;
        if start > end || end > rope.len_lines() { return Err("Invalid line range".into()); }

        Ok((start..end).map(|i| {
            let line = rope.line(i);
            let mut text = line.to_string();
            while text.ends_with('\n') || text.ends_with('\r') { text.pop(); }

            text
        }).collect())
    }

    pub fn get_line_content(&self, document_id: i32, context_id: i32, line_index: usize) -> Result<Option<String>, String> {
        let rope = self.get_rope(document_id, context_id)?;
        let Some(line) = rope.get_line(line_index) else { return Ok(None); };
        let mut end = line.len_chars();

        while end > 0 {
            match line.get_char(end - 1) {
                Some('\n') | Some('\r') => end -= 1,
                _ => break,
            }
        }

        Ok(Some(line.slice(..end).to_string()))
    }

    pub fn get_char(&self, document_id: i32, context_id: i32, char_index: usize) -> Result<Option<String>, String> {
        Ok(self.get_rope(document_id, context_id)?.get_char(char_index).map(|ch| ch.to_string()))
    }

    pub fn get_range(&self, document_id: i32, context_id: i32, start: usize, end: usize) -> Result<String, String> {
        let rope = self.get_rope(document_id, context_id)?;
        if start > end || end > rope.len_chars() { return Err("Invalid character range".into()); }

        Ok(rope.slice(start..end).to_string())
    }

    pub fn get_position(&self, document_id: i32, context_id: i32, char_index: usize) -> Result<Vec<usize>, String> {
        let rope = self.get_rope(document_id, context_id)?;
        if char_index > rope.len_chars() { return Err("Character index out of bounds".into()); }

        let line = rope.char_to_line(char_index);
        let line_start = rope.line_to_char(line);
        let column = char_index - line_start;

        Ok(vec![line, column])
    }

    pub fn get_line_ending(&self, document_id: i32, context_id: i32) -> Result<String, String> {
        let rope = self.get_rope(document_id, context_id)?;
        let text = rope.to_string();

        let has_crlf = text.contains("\r\n");
        let without_crlf = text.replace("\r\n", "");
        let has_lf = without_crlf.contains('\n');
        let has_cr = without_crlf.contains('\r');

        Ok(match (has_crlf, has_lf, has_cr) {
            (true, false, false) => "CRLF",
            (false, true, false) => "LF",
            (false, false, true) => "CR",
            (true, true, _) | (true, _, true) | (false, true, true) => "Mixed",
            (false, false, false) => "None",
        }.to_string())
    }

    pub fn set_encoding(&mut self, context_id: i32, encoding: String,) {
        self.encoding.insert(context_id, encoding);
    }

    pub fn get_encoding(&self, document_id: i32, context_id: i32,) -> Result<String, String> {
        self.get_rope(document_id, context_id)?;

        Ok(self.encoding.get(&context_id).cloned().unwrap_or_else(|| "UTF-8".to_string()))
    }

    pub fn line_to_char(&self, document_id: i32, context_id: i32, line_index: usize) -> Result<usize, String> {
        let rope = self.get_rope(document_id, context_id)?;
        if line_index >= rope.len_lines() { return Err("Line index out of bounds".into()); }

        Ok(rope.line_to_char(line_index))
    }

    pub fn char_to_line(&self, document_id: i32, context_id: i32, char_index: usize) -> Result<usize, String> {
        let rope = self.get_rope(document_id, context_id)?;
        if char_index > rope.len_chars() { return Err("Character index out of bounds".into()); }

        Ok(rope.char_to_line(char_index))
    }

    pub fn reset_document(&mut self, document_id: i32) -> Result<(), String> {
        let contexts = self.documents.get_mut(&document_id).ok_or("Document not found")?;
        let context_ids = std::mem::take(contexts);

        for context_id in context_ids {
            let is_shared = self.documents.values().any(|contexts| contexts.contains(&context_id));

            if !is_shared {
                self.context.remove(&context_id);
            }
        }

        Ok(())
    }
}

# Version Alpha 0.2.0 ChangeLog
## OverView
After 2 weeks of development and testing. Producing v0.2.0-alpha coming with many bug fixes and new features with a better way of handling using notifications. New services and a lot more stability.


This update is heavily tested and has fixed many bugs that have been found in the older versions while adding many new features such as Notifications and Multi window support. Many new services and cleaner source code. And extended plugin support and more optimizations in the upcoming updates.


This update is the most stable but may have bugs, including to many new features and changes has been included. In case of any issues, please report them to [GitHub issues](https://github.com/mrbatataprog/NeuronIDE/issues). All issues will be fixed and submitted in the coming update.


> Format versioning has been updated.


## Implementions
### File Saving & Closing
More complete file management, including saving states and improved control over opened files. With features such as:


- **Automatic Save State Detection**: Automatic detection for any modified files. The state gets automatically updated when modifying the file. Saving or discarding the changes will automatically update the state too. **State** and **File Content** is sharde between all opened editor windows inside the current **Application Window**.
- **Saving methods & Options**: Saving a file can be done using a button or a shortcut. Pressing the 'dot' button on the opened tab will show saving options for 'Cancelling automatically`, `Discarding`, or `Saving` and automatically close the file. Shortcuts such as `Ctrl + S` will automatically save the file to the disk without closing it
- **File Closing**: Closing a file can be done via the 'x' dot when the file is unmodified. Or using Ctrl + F4 will automatically close if the file is currently unmodified, and automatically shows a popup for the `Saving Options` before closing.


> **Info:** Modified files that are not inside the first opened window will not be saved. Automatically closing only.
---
### Tab Improvements
Tab options for a single file or all opened files. With things such as:


- **Improved tab management**: Adding tab options for a specific file such as: Copying file path, Copying file into a new window, etc. With extending more options to the entire tab files with the `Extra Dots` on the side.
- **File Movement**: Allowing file movement inside the tab. Between **Editor Windows** or **Application Windows** with their unmodified content. Allowing file reordering on each side of the tab.
- **Explorer Synchronization**: Allowing the explorer to automatically mark out the currently opened file in the editor. Automatically changes when changing the focused window.
---
### Window Integration
Many improvements over editors and windows. Including new features like:


- ** Integrated Editor Windows**: Allow opening integrated windows as editors for any file. From the file options in the tab or by dragging the file outside of the **Application Window**.
- ** Splitting Editors**: Adding features to split editors and allowing resizing and moving files between them. Splitting windows can be done via the `Extra Dot` on each window. Allowing splitting down or right.
- **Files Synchronization**: Opening the same files in different windows. Allow them to automatically get the same changes. This feature is still not fully stable and needs more optimizations to keep the performance stable.
---
### Application Systems
Adding new systems for error handling and much more. Like:
- **Notifications**: Adding full support for notifications. Viewing, Errors, and even Information. Including a separate tab to view all notification history and a button to allow clearing all notifications. Plugins will be able to add notifications using a fully separate service `NotificationService`.
- **Information Tab**: Adding a separate tab for information about the currently opened window. Including things such as:
    - Current installed version of the application.
    - OS and runtime version of **Tauri**
    - Currently opened window UUID.                                                                                            
    - Application licences and copyrights
### Editor & File Management
Add new features related to the editor and bottom bar. Such as:
- ** Language Support**: Supporting many new languages with a new highlighting system. This will include LSP support via the coming plugin support.
- **File Informations**: Automatically viewing file encode e.g UTF-8/etc. With file endings with CRLF or LF. Including file extension name and icon and much more.


## Bug Fixes
### Editor Functionality
Many bugs have been found related to file management. Including:
- **Undo/Redo Functionality**: Fixed an issue where undoing or redoing changes would some times get to fail apply the change to the current opened file.
- **Changing Directories**: Fixed an issue where changing directories by opening a new folder or via recent, etc. Doesn't reset the editor.
- **Highlight Instability **: Many highlighting instabilities have been fixed, usually when switching between files. Highlighting is still semi-stable; any bug has been reported/found. Would be fixed in the next updates.
- **
---
### Explorer Functionality
- **File WatchDog**: Fixed an issue where file watchdog doesn't detect any modifications in the directory. Instead, causing an error.
- ** Multi-file selection **: Fixed an issue where selecting multi folders/files in the explorer and then right-clicking on another file causes a full unselection to all folders/files has been previously selected.
- **Scrolling Behavior **: Fixed a critical issue with scrolling. Scrolling down in large directories and opening a directory. May cause the scroll to go up on its own with unexplained behavior.


## Notes
In case of any bugs found. Please submit a report in [GitHub issues](https://github.com/mrbatataprog/NeuronIDE/issues). Contributing to the project via the main IDE [GitHub repo](https://github.com/mrbatataprog/NeuronIDE).




|| Version: v0.2.0-alpha Release date: 11/23/2026




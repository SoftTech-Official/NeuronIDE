# Version Alpha 0.1.2 ChangeLog
## OverView
v0.1.2-alpha brings large updates, features and mainly optimizations and benchmarkes. This update mainly focuses on making the IDE more stable to use before reaching Alpha soon. Mainly focuses on performance and stability and adding required features.


The optimizations improves the explorer and editor performance mainly on a older devices. Fixing many of the memory-related issues. Fixing many bugs found during the developement to stablize the IDE. Mainly focusing on the explorer. New features have been added such as File/Explorer undo/redo and tab scrolling. In the coming updates this will work with closing and reopening the IDE and supporting file saving.


This update is semi-unstable with many new changes in the core system. Coming 2.50.5 will fix any bug if found. Incase. Of a found bug in the update. Please, consern report it to [issues](https://github.com/mrbatataprog/NeuronIDE/issues).


- Thanks for: [MrWhiteBread](https://github.com/MrWhiteBread) for construbting and testing the IDE. Discovering unknow bugs and sudjecting new implementations to improvement to improve the user experience.


## Implementions
v0.1.2-alpha includes many new features and changes to the IDE. Updating the source code with more readable ways.


- **Editor/Explorer Undo & Redo**: Added undo/redo functionalities for both the editor and the file explorer. Allowing users to easily reverse or restore the last changes. The editor has dedicated buttons alongside shortcuts for both the file explorer and editor. This uses Rust for 2x-3x more efficient memory.
- **Movable Window**: Previously, the window was only resizable. This has been changed. Now, they can now also be moved by dragging adding window moving too. their title bars, providing greater flexibility when arranging the workspace.
- **Tab scrolling**: Previously, there were many behavior issues with not including any overflow. This has been fixed by adding tab scrolling.
- **Hovering animations for icons**: Icons now have hovering animation. Previously, they were solid at the current color. Coming features to all disabled buttons.
- **Deletion/Explorer Support **: Deleting previously was permanent and irreversible; this has been fixed. For all supported operating systems. Opening Explorer now works for all supported operating systems, not only windows. Using Rust's [trash](https://docs.rs/trash/latest/trash/) library.


> **Warning:** macOS is not supported for restoring files/folders. Currently it only supports deleting to the recycling bin.


### Source-Code implementations
Source code had full cleanup for the files/folders and raws making the IDE easier to explore and understand its code. Cutting all elements into 3 major parts:


- **Module File**: Includes specific model source code for things such as explorer inside [Explorer.module.ts](../src/ui/frontend/module/Explorer.module.ts.ts) or including Editor Module [Editor.module.ts](../src/ui/frontend/module/Explorer.module.ts.ts) and many other Modules.


- **Service File**: Including many services required for many modules to use or to communicate via the backend or the browser's UI, e.g. some examples [Backend.service.ts](../src/ui/frontend/services/Backend.service.ts) | [Render.service.ts](../src/ui/frontend/services/Render.service.ts). Including many APIs.
- **Component File ( Package )**: Include the code of a specific package such as file-options via [Options.component.ts](../src/ui/frontend/packages/Options.component.ts).


Including the [storage](../src/ui/frontend/storage) folder. Has all code made for Rust for managing things like memory and WASM files.


## Bug fixes
v0.1.2-alpha fixes many bugs has been found during the developement and reviews. To stabilize the IDE and the user experience. Bugs mainly focus on both explorer and editor. There might be bugs that have not been discovered in the testing for the new update. All bugs that have been reported or found will be fixed in 2.50.5.


- **Hovering while scrolling**: Previously, scrolling may make many files get automatically hovered, causing weird-looking behavior.
- **ParentID bug**: Previously, finding the parentID via the path was completely unsynced and could cause many weird and undeifined bugs/behavoirs. This bug has finally been fixed, along with many other issues related to it.
- **File/Folder naming**: Naming or renaming a file with a name that contains many dots, e.g 'example.example.example.. ', may cause it to not be created. This bug has been found and fixed, and more stable file/folder operations.
- **Sideline wrong position**: Opening an empty file may cause the sideline to go over the line by 5 pixels. This bug previously was related to math issue in the code.
- **Typing in an empty file**: Typing in an empty file may cause an **Uncaught Invalid character range** Bug randomly. And many other bugs has been fixed with the editor with handling empty files.
- **Selecting icons/names**: This bug made all icons/names can be mistakely selected. This bug has been fixed.


### Optimizations
v0.1.2-alpha includes many new heavy optimizations for both editor and explorer. With benchmarks comparing to the previous update, Pre-Alpha 2.25.0.


- **Explorer Recycling**: A large optimization that had the full team working on it for days to implement it in the most efficient way. Which is the recycling-system for the explorer. This allows the explorer to automatically recycle the old DOM elements instead of creating new onces. Boosting the performance and fixing a big memory usage issue.
- **Explorer Rerender Optimization**: Explorer automatically does not render any element that is not modified. This including opening an empty folder does not cause any type of rerendering. Operations are automatically be ignored
- **Editor Line Recreation**: Editor previously had to remake the whole line on each keystroke. Was noticable with tall lines and on benchmarks. Improving typing performance with typing mostly in taller lines.
- **Editor - RenderCursor**: Rendering the cursor and modifying its position on each keystroke may slow down the typing performance up to 2 times. By doing many expensive operations and having unoptimized code.
- **Editor Sidelines Lag**: Sidelines may lag on older devices and CPUs. This is so noticeable and has not been fully optimized. More optimizations to fix any lag coming soon in the next updates.


## Notes
In case of any found bugs. Please sumbit a report in [github issues](https://github.com/mrbatataprog/NeuronIDE/issues). Construbuting with the project via the main IDE [GitHub repo](https://github.com/mrbatataprog/NeuronIDE).


|| Version: v0.1.2-alpha Release date: 11/7/2026

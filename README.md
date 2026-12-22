# 🐉 Echo Cave

**Echo Cave** is a 2D browser-based maze survival game built using HTML, CSS and JavaScript.

The player explores a dark cave where visibility is limited. Instead of seeing the entire maze, the player uses sound echoes to reveal nearby walls, coins and the exit. But there's a danger: a dragon is also inside the cave, and it can detect the player's sounds!

The goal is to explore the maze, collect coins, avoid the dragon and find the exit to reach the next level.

## 🎮 Game Features

- **Random Maze Generation:** A new maze is generated for every level.
- **Echo System:** Send out sound waves to reveal nearby walls and objects.
- **Player Avatar:** Move around the cave using keyboard controls.
- **Dragon AI:** The dragon uses pathfinding to move through the maze and follow the player.
- **Fire Attacks:** The dragon can prepare and launch fire attacks.
- **Coin Collection:** Collect coins while exploring.
- **Shop System:** Spend collected coins on useful items.
- **Increasing Difficulty:** The game becomes harder as the player progresses.
- **Sound Effects:** Game actions have sound effects generated using JavaScript.
- **Progress Saving:** Level, coins and purchased items are saved using Local Storage.

## 🕹️ Controls

| Key | Action |
|---|---|
| Arrow Keys / WASD | Move the player |
| Spacebar | Create an echo |
| Q | Use decoy (if purchased) |
| R | Restart the level |

## 🛍️ Shop Items

| Item | Description |
|---|---|
| Lantern | Helps reveal nearby walls |
| Soft Boots | Makes footsteps silent |
| Fire Shield | Protects against one fire attack |
| Decoy | Distracts the dragon |

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript
- HTML Canvas API
- Web Audio API
- Local Storage API
- Breadth-First Search (BFS) for dragon pathfinding

## 📂 Project Structure

```text
echo_cave/
│
├── index.html
├── style.css
├── game.js
└── README.md
```

## 🚀 How to Run Locally

1. Clone the repository:

   ```bash
   git clone https://github.com/riddhima303/echo_cave.git
   ```

2. Open the project folder in VS Code.

3. Install the Live Server extension if you don't already have it.

4. Right-click `index.html` and select **Open with Live Server**.

5. The game will open in your browser.

## 🎯 Objective

Survive the cave, use echoes to understand your surroundings, collect coins, avoid the dragon and reach the exit.

Every new level brings a new maze and a greater challenge.

## 👩‍💻 Developer

**Riddhima Gupta**


---



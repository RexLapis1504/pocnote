// Example notebooks: each shows one part of pocnote you can run and change.
import { LANGS } from './langs.js';

const hello = (k) => { const l = LANGS.find((x) => x.k === k); return ['code', `%%${k}\n${l.hello}`]; };

export const EXAMPLES = [
  { id: 'langs', icon: '{ }', title: 'Ten languages', blurb: 'JavaScript, TypeScript, SQL and Lua run in your browser. C, C++, Java, Go, Rust and C# run on your machine or Wandbox.',
    cells: [
      ['text', '# Ten languages, one notebook\nThe first line of a code cell picks its language, like `%%cpp`. Tap a cell, then the language button above it to change it.\n\n- **In this browser:** Python, JavaScript, TypeScript, SQL, Lua.\n- **Compiled:** on one of your machines that has the language. Without one, pocnote asks once if it may use **Wandbox**, a free public compiler. Only the cell you run is sent.'],
      hello('javascript'), hello('typescript'), hello('sql'), hello('lua'),
      ['text', '## Compiled languages\nThe first run on Wandbox can take 5 to 30 seconds.'],
      hello('c'), hello('cpp'), hello('java'), hello('go'), hello('rust'), hello('csharp'),
    ] },
  { id: 'sql', icon: '⊞', title: 'SQL workbook', blurb: 'Build tables, join them and rank results. A real SQLite database that lives in this notebook.',
    cells: [
      ['text', '# SQL workbook\nEvery `%%sql` cell in this notebook shares one SQLite database. Run the cells in order.'],
      ['code', '%%sql\nCREATE TABLE IF NOT EXISTS students (id INTEGER PRIMARY KEY, name TEXT, house TEXT);\nCREATE TABLE IF NOT EXISTS scores (student INT, subject TEXT, score INT);\nDELETE FROM students; DELETE FROM scores;\nINSERT INTO students VALUES (1,\'Ana\',\'Red\'),(2,\'Ben\',\'Blue\'),(3,\'Eli\',\'Red\'),(4,\'Mia\',\'Blue\'),(5,\'Raj\',\'Green\');\nINSERT INTO scores VALUES (1,\'Maths\',92),(1,\'Science\',78),(2,\'Maths\',81),(2,\'Science\',88),(3,\'Maths\',95),(3,\'Science\',90),(4,\'Maths\',67),(4,\'Science\',74),(5,\'Maths\',88),(5,\'Science\',93);\nSELECT COUNT(*) AS students FROM students;'],
      ['text', '## Join and group\nWhich house has the best average?'],
      ['code', '%%sql\nSELECT s.house, ROUND(AVG(sc.score), 1) AS average, COUNT(DISTINCT s.id) AS members\nFROM students s JOIN scores sc ON sc.student = s.id\nGROUP BY s.house ORDER BY average DESC;'],
      ['text', '## Rank inside each subject\nWindow functions number the rows of each group.'],
      ['code', '%%sql\nSELECT subject, name, score,\n       RANK() OVER (PARTITION BY subject ORDER BY score DESC) AS place\nFROM scores JOIN students ON students.id = scores.student\nORDER BY subject, place;'],
    ] },
  { id: 'data', icon: '📈', title: 'Data and charts', blurb: 'NumPy, pandas and matplotlib in the browser: clean a table, group it and draw a chart.',
    cells: [
      ['text', '# Data and charts\nThe first run downloads NumPy, pandas and matplotlib into your browser. After that they start fast.'],
      ['code', 'import numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(7)\ndays = pd.date_range("2026-01-01", periods=60)\ndf = pd.DataFrame({"day": days, "steps": rng.normal(8000, 1800, 60).round().astype(int)})\ndf["weekday"] = df["day"].dt.day_name()\ndf.head()'],
      ['code', 'by_day = df.groupby("weekday")["steps"].mean().reindex(\n    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]).round()\nby_day'],
      ['code', 'import matplotlib.pyplot as plt\n\nfig, ax = plt.subplots(figsize=(7, 3))\nax.plot(df["day"], df["steps"], lw=1, alpha=.5, label="each day")\nax.plot(df["day"], df["steps"].rolling(7).mean(), lw=2.5, label="7-day average")\nax.axhline(8000, ls="--", c="gray", lw=1)\nax.set_ylabel("steps"); ax.legend(); plt.tight_layout(); plt.show()'],
    ] },
  { id: 'debug', icon: '🐞', title: 'Find a bug', blurb: 'Use breakpoints and the debugger to catch an off-by-one mistake.',
    cells: [
      ['text', '# Find a bug with the debugger\n`average_of_last` should give the average of the last `n` marks, but the answer is wrong.\n\n1. Tap the cell below to edit it.\n2. Tap left of line **5** to set a breakpoint (a red dot).\n3. Press **Debug**. pocnote stops on line 5 and shows every variable.\n4. Look at `chosen`. How many marks are in it?'],
      ['code', 'def average_of_last(marks, n):\n    total = 0\n    chosen = marks[len(marks) - n - 1:]\n    for m in chosen:\n        total += m\n    return total / n\n\nmarks = [60, 70, 80, 90, 100]\nprint("average of last 2:", average_of_last(marks, 2))  # should be 95.0'],
      ['text', '**The fix:** the slice starts one too early. Use `marks[len(marks) - n:]`, or just `marks[-n:]`.'],
    ] },
  { id: 'algos', icon: '🧭', title: 'Algorithms', blurb: 'Watch binary search and a maze-solving breadth-first search, step by step.',
    cells: [
      ['text', '# Algorithms you can watch\nEach step prints, so you can see how the algorithm thinks.'],
      ['code', 'def binary_search(items, target):\n    lo, hi = 0, len(items) - 1\n    step = 0\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        step += 1\n        print(f"step {step}: look at index {mid} -> {items[mid]}")\n        if items[mid] == target:\n            return mid\n        if items[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n\nnums = list(range(3, 300, 3))\nprint("found at", binary_search(nums, 201), "in a list of", len(nums))'],
      ['code', 'from collections import deque\n\nmaze = ["S.#.....",\n        ".##.###.",\n        "....#...",\n        ".##...#E"]\nH, W = len(maze), len(maze[0])\nstart = (0, 0); end = (3, 7)\nprev = {start: None}\nq = deque([start])\nwhile q:\n    r, c = q.popleft()\n    if (r, c) == end:\n        break\n    for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n        nr, nc = r + dr, c + dc\n        if 0 <= nr < H and 0 <= nc < W and maze[nr][nc] != "#" and (nr, nc) not in prev:\n            prev[(nr, nc)] = (r, c)\n            q.append((nr, nc))\npath = []\nnode = end\nwhile node:\n    path.append(node); node = prev[node]\ngrid = [list(row) for row in maze]\nfor r, c in path[1:-1]:\n    grid[r][c] = "*"\nprint("\\n".join("".join(row) for row in grid))\nprint("steps:", len(path) - 1)'],
    ] },
  { id: 'fun', icon: '🐾', title: 'Fun modes', blurb: 'Corgi, Kitty and Crab modes, and Power mode for sparks while you type.',
    cells: [
      ['text', '# Fun modes\nTap the **paw** button at the top to choose:\n\n- **Corgi mode:** a corgi trots across when a cell runs well.\n- **Kitty mode:** a cat naps in the corner and wakes up when you run code.\n- **Crab mode:** a crab scuttles past when a cell fails, so errors feel less grim.\n- **Power mode:** sparks fly as you type, with a combo counter.\n\nRun these two cells to see them react.'],
      ['code', 'print("All good! 🎉")\nfor i in range(3):\n    print("step", i + 1, "done")'],
      ['code', 'numbers = [4, 8, 15]\nprint(numbers[3])  # this fails on purpose: there is no index 3'],
    ] },
  { id: 'together', icon: '👥', title: 'Work together', blurb: 'Accounts, live editing, boards, challenges and AI rules in one short tour.',
    cells: [
      ['text', '# Work together\n**1. Your account.** Tap the person icon at the top. Make a unique @handle with a passkey (face, fingerprint or PIN), or use GitHub or Google. Your Learn and challenge progress follows you.\n\n**2. Live editing.** Open the ⋯ menu in any notebook and choose **Share live**. Everyone with the link edits the same cells at once; signed-in members show a ✓ next to their name.\n\n**3. Boards.** Every project has a board with stories, tasks and bugs, like Jira or Basecamp. Open a project and tap **Board**.\n\n**4. Challenges.** Solve problems in Python, JavaScript, C++ or Java, and climb the leaderboard.\n\n**5. AI rules.** In a repository, add AI rules with nxHuman so the built-in AI follows your project\'s decisions.'],
    ] },
];

// Example projects for "New project". Each one shows a real workflow, and comes with a board
// (.pocnote/board.json) whose cards walk through it: what is done, what is in progress, what is next.
import { seedBoard } from './board.js';
const R = String.raw;
const board = (name, list) => JSON.stringify(seedBoard(name, list), null, 1);

export const TEMPLATES = [
  {
    id: 'blank', name: 'Blank Python project', blurb: 'main.py and a helper module that it imports.', tag: 'Python',
    files: {
      'main.py': 'from helpers import greet\n\nname = "pocnote"\nprint(greet(name))\nfor i in range(1, 4):\n    print(i, "x", i, "=", i * i)\n',
      'helpers.py': 'def greet(who):\n    return f"Hello, {who}!"\n',
      'README.md': '# My project\n\nPress **Run** on `main.py`. Files in this project can import each other.\n',
    },
    board: (n) => board(n, [['todo', 'task', 'Write what this project should do in README.md'], ['todo', 'story', 'First working version of main.py']]),
  },
  {
    id: 'data', name: 'Data analysis: class marks', blurb: 'Read a CSV, find averages and the top student, draw a chart.', tag: 'Python · data',
    files: {
      'data/marks.csv': 'name,maths,science,english\nAsha,78,85,91\nBen,64,72,58\nChen,92,88,79\nDiya,55,,70\nEli,88,94,86\nFarah,71,69,77\n',
      'analysis.py': R`import csv
from statistics import mean

with open("data/marks.csv") as f:
    rows = list(csv.DictReader(f))

subjects = ["maths", "science", "english"]
for s in subjects:
    marks = [int(r[s]) for r in rows if r[s]]   # skip missing marks
    print(f"{s:8} average {mean(marks):5.1f}  (from {len(marks)} students)")

def total(r):
    return sum(int(r[s]) for s in subjects if r[s])

best = max(rows, key=total)
print("Top student:", best["name"], total(best))
`,
      'plot.py': R`import csv
import matplotlib.pyplot as plt

with open("data/marks.csv") as f:
    rows = list(csv.DictReader(f))
names = [r["name"] for r in rows]
maths = [int(r["maths"] or 0) for r in rows]
plt.bar(names, maths, color="#3776ab")
plt.title("Maths marks")
plt.ylabel("Marks")
plt.show()
`,
      'README.md': '# Class marks\n\n1. Run `analysis.py` for averages and the top student.\n2. Run `plot.py` to draw a chart.\n3. Open the **Board** to see what is left to do.\n',
    },
    board: (n) => board(n, [
      ['done', 'task', 'Load marks.csv', { labels: ['data'], file: 'analysis.py', points: 1 }],
      ['done', 'bug', 'Average crashes when a mark is missing', { labels: ['data'], priority: 'high', file: 'analysis.py', points: 2, desc: 'Diya has no science mark. Skip empty cells.' }],
      ['doing', 'story', 'Chart of maths marks', { labels: ['chart'], file: 'plot.py', points: 3, todos: [{ t: 'Bar chart', done: true }, { t: 'Sort by mark', done: false }, { t: 'Add a title', done: true }] }],
      ['todo', 'story', 'Average per student', { labels: ['data'], points: 2 }],
      ['todo', 'task', 'Find students below 60 in any subject', { priority: 'high', labels: ['report'], points: 2 }],
    ]),
  },
  {
    id: 'cli', name: 'To-do app with tests', blurb: 'A command-line app, its unit tests, and Run tests.', tag: 'Python · testing',
    files: {
      'todo.py': R`"""A tiny to-do list. Run with arguments: add "Buy milk" | done 1 | list"""
import json, os, sys

FILE = "todos.json"

def load():
    return json.load(open(FILE)) if os.path.exists(FILE) else []

def save(items):
    json.dump(items, open(FILE, "w"), indent=1)

def add(items, text):
    items.append({"text": text, "done": False})
    return items

def done(items, number):
    items[number - 1]["done"] = True
    return items

def show(items):
    return "\n".join(f"{i}. [{'x' if t['done'] else ' '}] {t['text']}" for i, t in enumerate(items, 1)) or "Nothing to do!"

if __name__ == "__main__":
    items = load()
    cmd = sys.argv[1:] or ["list"]
    if cmd[0] == "add": items = add(items, " ".join(cmd[1:]))
    elif cmd[0] == "done": items = done(items, int(cmd[1]))
    save(items)
    print(show(items))
`,
      'test_todo.py': R`import unittest
from todo import add, done, show

class TodoTests(unittest.TestCase):
    def test_add(self):
        self.assertEqual(add([], "Read")[0], {"text": "Read", "done": False})

    def test_done(self):
        items = done(add([], "Read"), 1)
        self.assertTrue(items[0]["done"])

    def test_show_empty(self):
        self.assertEqual(show([]), "Nothing to do!")

    def test_show(self):
        self.assertEqual(show(done(add(add([], "A"), "B"), 2)), "1. [ ] A\n2. [x] B")

if __name__ == "__main__":
    unittest.main()
`,
      'README.md': '# To-do app\n\n- Open `todo.py`, then ⋯ → **Run with arguments** and type `add Buy milk`.\n- Press **Run tests** to run `test_todo.py`.\n- The **Board** tracks what is left.\n',
    },
    board: (n) => board(n, [
      ['done', 'story', 'Add and list to-dos', { file: 'todo.py', points: 3 }],
      ['done', 'task', 'Unit tests for add, done and show', { file: 'test_todo.py', points: 2, labels: ['tests'] }],
      ['review', 'story', 'Mark a to-do as done', { file: 'todo.py', points: 2, notes: [{ who: 'Pip', at: Date.now(), text: 'Looks good. What happens with `done 99`?' }] }],
      ['todo', 'bug', '`done 99` crashes with IndexError', { priority: 'high', file: 'todo.py', points: 1, labels: ['tests'], desc: 'Print a friendly message instead, and add a test.' }],
      ['todo', 'story', 'Delete a to-do', { points: 3 }],
    ]),
  },
  {
    id: 'game', name: 'Text adventure game', blurb: 'Rooms, items and commands. Play with Run with arguments.', tag: 'Python · games',
    files: {
      'game.py': R`"""Play by giving commands as arguments, for example:  go north take lamp go east"""
import sys

rooms = {
    "hall":    {"text": "A dusty hall.", "exits": {"north": "library", "east": "kitchen"}, "items": []},
    "library": {"text": "Shelves of old books.", "exits": {"south": "hall"}, "items": ["lamp"]},
    "kitchen": {"text": "It is dark. You need light.", "exits": {"west": "hall"}, "items": ["key"]},
}
here, bag = "hall", []
words = sys.argv[1:]
print(rooms[here]["text"])
while words:
    verb = words.pop(0)
    if verb == "go" and words:
        way = words.pop(0)
        if way in rooms[here]["exits"]:
            here = rooms[here]["exits"][way]
            print(f"You go {way}.", rooms[here]["text"])
        else:
            print("You cannot go that way.")
    elif verb == "take" and words:
        item = words.pop(0)
        if item in rooms[here]["items"] and (here != "kitchen" or "lamp" in bag):
            rooms[here]["items"].remove(item); bag.append(item); print("Taken:", item)
        else:
            print("You cannot take that.")
print("You carry:", ", ".join(bag) or "nothing")
if "key" in bag:
    print("You found the key. You win!")
`,
      'README.md': '# Text adventure\n\nOpen `game.py`, then ⋯ → **Run with arguments**:\n\n`go north take lamp go south go east take key`\n',
    },
    board: (n) => board(n, [
      ['done', 'story', 'Three rooms and moving between them', { file: 'game.py', points: 3 }],
      ['doing', 'story', 'Items you can carry', { file: 'game.py', points: 3, todos: [{ t: 'take', done: true }, { t: 'drop', done: false }, { t: 'inventory command', done: false }] }],
      ['todo', 'story', 'A locked door that needs the key', { points: 5, labels: ['puzzle'] }],
      ['todo', 'task', 'Map of the rooms in README.md', { priority: 'low' }],
    ]),
  },
  {
    id: 'web', name: 'Web page', blurb: 'HTML, CSS and JavaScript with a live preview.', tag: 'Web',
    files: {
      'index.html': '<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title>My page</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Hello from pocnote</h1>\n  <p>You clicked <b id="n">0</b> times.</p>\n  <button id="btn">Click me</button>\n  <script src="app.js"></script>\n</body>\n</html>\n',
      'style.css': 'body { font-family: system-ui, sans-serif; max-width: 640px; margin: 40px auto; padding: 0 16px; }\nbutton { font: inherit; padding: 10px 18px; border-radius: 10px; border: 0; background: #3776ab; color: white; }\n',
      'app.js': 'let n = 0;\ndocument.getElementById("btn").onclick = () => {\n  n += 1;\n  document.getElementById("n").textContent = n;\n};\n',
      'README.md': '# Web page\n\nOpen `index.html` and press **Preview**. The CSS and JavaScript files are included.\n',
    },
    board: (n) => board(n, [
      ['done', 'task', 'Page skeleton', { file: 'index.html', points: 1 }],
      ['doing', 'story', 'Click counter', { file: 'app.js', points: 2 }],
      ['todo', 'task', 'Dark mode styles', { file: 'style.css', labels: ['ui'], points: 2 }],
      ['todo', 'task', 'Check it on a phone screen', { labels: ['ui'], priority: 'low' }],
    ]),
  },
  {
    id: 'ml', name: 'Machine learning from scratch', blurb: 'Generate data, train a linear model with numpy, predict.', tag: 'Python · AI',
    files: {
      'data.py': R`import numpy as np

def make(n=100, seed=0):
    """House sizes (m²) and prices (thousands): price = 3 × size + 50, plus noise."""
    rng = np.random.default_rng(seed)
    size = rng.uniform(30, 200, n)
    price = 3 * size + 50 + rng.normal(0, 15, n)
    return size, price
`,
      'model.py': R`import numpy as np

class LinearModel:
    def __init__(self):
        self.w, self.b = 0.0, 0.0

    def predict(self, x):
        return self.w * x + self.b

    def fit(self, x, y, lr=0.1, steps=2000):
        # scale sizes to about -2..2 first: gradient descent is stable and fast on small numbers
        m, s = x.mean(), x.std()
        xs = (x - m) / s
        w, b = 0.0, 0.0
        for _ in range(steps):
            err = w * xs + b - y
            w -= lr * 2 * np.mean(err * xs)
            b -= lr * 2 * np.mean(err)
        self.w, self.b = w / s, b - w * m / s   # back to the original units
        return self
`,
      'train.py': R`import numpy as np
from data import make
from model import LinearModel

x, y = make()
split = 80
model = LinearModel().fit(x[:split], y[:split])
test_err = np.sqrt(np.mean((model.predict(x[split:]) - y[split:]) ** 2))
print(f"learned price = {model.w:.2f} × size + {model.b:.1f}")
print(f"error on houses it never saw: {test_err:.1f} thousand")
for s in (50, 120):
    print(f"a {s} m² house: about {model.predict(s):.0f} thousand")
`,
      'README.md': '# Machine learning from scratch\n\nRun `train.py`. It trains on 80 houses and tests on 20 it never saw.\n',
    },
    board: (n) => board(n, [
      ['done', 'task', 'Make a dataset', { file: 'data.py', labels: ['data'], points: 1 }],
      ['done', 'story', 'Linear model with gradient descent', { file: 'model.py', labels: ['model'], points: 5 }],
      ['review', 'task', 'Train/test split and error', { file: 'train.py', labels: ['eval'], points: 2 }],
      ['todo', 'story', 'Add a second feature: number of rooms', { labels: ['model'], points: 5 }],
      ['todo', 'task', 'Plot predictions against prices', { labels: ['eval'], priority: 'low', points: 2 }],
    ]),
  },
  {
    id: 'cpp', name: 'C++ contest practice', blurb: 'Solve problems in C++; runs and compiles on your machine.', tag: 'C++',
    files: {
      'two_sum.cpp': R`#include <iostream>
#include <unordered_map>
#include <vector>
using namespace std;

int main() {
    vector<int> nums = {2, 7, 11, 15};
    int target = 9;
    unordered_map<int, int> seen;
    for (int i = 0; i < (int)nums.size(); i++) {
        if (seen.count(target - nums[i])) { cout << seen[target - nums[i]] << " " << i << endl; return 0; }
        seen[nums[i]] = i;
    }
    cout << "none" << endl;
}
`,
      'binary_search.cpp': R`#include <iostream>
#include <vector>
using namespace std;

int search(const vector<int>& a, int x) {
    int lo = 0, hi = (int)a.size() - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] == x) return mid;
        if (a[mid] < x) lo = mid + 1; else hi = mid - 1;
    }
    return -1;
}

int main() {
    vector<int> a = {1, 3, 5, 7, 9, 11};
    cout << search(a, 7) << " " << search(a, 4) << endl;
}
`,
      'README.md': '# C++ practice\n\nEach `.cpp` file is one problem. Press **Run**: it compiles and runs on one of your machines (it needs `g++`).\n',
    },
    board: (n) => board(n, [
      ['done', 'task', 'Two sum (hash map)', { file: 'two_sum.cpp', labels: ['easy'], points: 1 }],
      ['done', 'task', 'Binary search', { file: 'binary_search.cpp', labels: ['easy'], points: 1 }],
      ['todo', 'task', 'Longest substring without repeats', { labels: ['medium'], points: 3 }],
      ['todo', 'task', 'Shortest path in a grid (BFS)', { labels: ['medium'], points: 3 }],
      ['todo', 'task', 'Coin change (dynamic programming)', { labels: ['hard'], priority: 'high', points: 5 }],
    ]),
  },
];

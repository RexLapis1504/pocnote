// pocnote Learn: the lessons. Each lesson is a few minutes long and is checked by real Python.
// kinds: grid (move Pip the corgi with Python), code (write code; `check` runs after it and uses
// assert), quiz (pick one answer). In checks, __out__ is everything the code printed and __code__ is
// the code itself. Model answers (`solution`) are checked by tests/learn_test.py.
const R = String.raw;

// Pip's world for the Corgi Quest track. Grid letters: # wall, . grass, P Pip, B bone, H home.
export const WORLD = R`
class _Stop(Exception):
    pass
class _World:
    DIRS = {'E': (0, 1), 'N': (-1, 0), 'W': (0, -1), 'S': (1, 0)}
    LEFT = {'E': 'N', 'N': 'W', 'W': 'S', 'S': 'E'}
    def __init__(self, grid, face):
        self.grid = [list(r) for r in grid]
        self.face = face; self.steps = []; self.bones = 0; self.got = 0
        for r, row in enumerate(self.grid):
            for c, ch in enumerate(row):
                if ch == 'P': self.r, self.c = r, c; row[c] = '.'
                if ch == 'B': self.bones += 1
        self.log('start')
    def log(self, ev):
        self.steps.append([self.r, self.c, self.face, ev])
        if len(self.steps) > 1000: raise _Stop('Pip is tired: more than 1000 moves. Is there a loop that never ends?')
    def ahead(self):
        dr, dc = self.DIRS[self.face]; r, c = self.r + dr, self.c + dc
        if r < 0 or c < 0 or r >= len(self.grid) or c >= len(self.grid[r]) or self.grid[r][c] == '#': return None
        return r, c
    def move(self):
        nxt = self.ahead()
        if nxt is None:
            self.log('bonk'); raise _Stop('Bonk! Pip walked into a wall. Turn first, or check front_is_clear().')
        self.r, self.c = nxt; self.log('move')
    def turn_left(self): self.face = self.LEFT[self.face]; self.log('turn')
    def turn_right(self):
        for _ in range(3): self.face = self.LEFT[self.face]
        self.log('turn')
    def fetch(self):
        if self.grid[self.r][self.c] != 'B':
            self.log('nobone'); raise _Stop('There is no bone here to fetch.')
        self.grid[self.r][self.c] = '.'; self.got += 1; self.log('fetch')
    def done(self): return self.grid[self.r][self.c] == 'H' and self.got == self.bones
__w = None
def __world_setup(spec):
    global __w
    __w = _World(spec['grid'], spec.get('face', 'E'))
def move(): __w.move()
def turn_left(): __w.turn_left()
def turn_right(): __w.turn_right()
def fetch(): __w.fetch()
def front_is_clear(): return __w.ahead() is not None
def on_bone(): return __w.grid[__w.r][__w.c] == 'B'
def at_home(): return __w.grid[__w.r][__w.c] == 'H'
def bones_left(): return __w.bones - __w.got
def __world_json(): return {'steps': __w.steps, 'got': __w.got, 'bones': __w.bones, 'home': __w.grid[__w.r][__w.c] == 'H'}
`;
const GRID_CHECK = R`
assert __w.got == __w.bones, f"Pip still has {__w.bones - __w.got} bone(s) to fetch."
assert __w.grid[__w.r][__w.c] == 'H', "Pip is not home yet. Get Pip to the house."
`;

export const TRACKS = [
  {
    id: 'corgi', title: 'Corgi Quest', who: 'Ages 7+ · no typing experience needed', color: '#e8963a', icon: 'corgi',
    blurb: 'Guide Pip the corgi home with Python commands. Learn steps, loops and decisions.',
    lessons: [
      { id: 'c1', kind: 'grid', title: 'Hello, Pip!', xp: 10,
        text: 'This is **Pip**. Pip wants to go **home** 🏠.\n\nEach `move()` takes Pip one step forward. Press **Run** to watch Pip walk.',
        task: 'Make Pip walk 3 steps to the house.',
        grid: ['P..H'], starter: 'move()\n', solution: 'move()\nmove()\nmove()\n',
        hint: 'You need one `move()` for each step. Write it three times, each on its own line.' },
      { id: 'c2', kind: 'grid', title: 'Turn the corner', xp: 10,
        text: '`turn_left()` turns Pip a quarter turn to Pip’s left. Pip does not move when turning.',
        task: 'Walk to the corner, turn, and walk up to the house.',
        grid: ['..H', '...', 'P..'], starter: 'move()\nmove()\n', solution: 'move()\nmove()\nturn_left()\nmove()\nmove()\n',
        hint: 'Two steps right, `turn_left()`, then two steps up.' },
      { id: 'c3', kind: 'grid', title: 'Fetch the bone', xp: 15,
        text: 'Pip loves bones 🦴. When Pip stands on a bone, `fetch()` picks it up.',
        task: 'Fetch the bone on the way, then go home.',
        grid: ['P.B..H'], starter: 'move()\nmove()\n', solution: 'move()\nmove()\nfetch()\nmove()\nmove()\nmove()\n',
        hint: 'After two steps Pip is on the bone. Call `fetch()` there, then keep walking.' },
      { id: 'c4', kind: 'grid', title: 'Loop the loop', xp: 20,
        text: 'Writing `move()` nine times is boring. A **loop** repeats for you:\n\n```python\nfor i in range(4):\n    move()\n```\nThe indented line runs 4 times.',
        task: 'Use a `for` loop to walk Pip down the long path.',
        grid: ['P.........H'], starter: 'for i in range(3):\n    move()\n', solution: 'for i in range(10):\n    move()\n',
        extra: R`assert 'for ' in __code__, "Use a for loop this time."`,
        hint: 'Count the grass squares between Pip and the house. Put that number in `range(...)`.' },
      { id: 'c5', kind: 'grid', title: 'Climb the stairs', xp: 25,
        text: 'You can make your own command with `def`. Then call it as many times as you like.\n\n```python\ndef step_up():\n    move()\n    turn_left()\n    move()\n    turn_right()\n```',
        task: 'Make a `step_up()` command and use it to climb all the stairs.',
        grid: ['####H', '###..', '##..#', '#..##', 'P.###'], face: 'E',
        starter: 'def step_up():\n    move()\n    turn_left()\n    move()\n    turn_right()\n\nstep_up()\n',
        solution: 'def step_up():\n    move()\n    turn_left()\n    move()\n    turn_right()\n\nfor i in range(4):\n    step_up()\n',
        extra: R`assert 'def ' in __code__, "Make your own command with def."`,
        hint: 'There are 4 stairs. Call `step_up()` 4 times, or put it in a loop.' },
      { id: 'c6', kind: 'grid', title: 'Is the way clear?', xp: 25,
        text: '`front_is_clear()` is **True** when there is no wall in front of Pip. A `while` loop repeats *as long as* something is true:\n\n```python\nwhile front_is_clear():\n    move()\n```',
        task: 'Walk until the wall, turn, and walk until the next wall. Use `while`.',
        grid: ['P......#', '#.......', '#......H'], face: 'E',
        starter: 'while front_is_clear():\n    move()\n',
        solution: 'while front_is_clear():\n    move()\nturn_right()\nwhile front_is_clear():\n    move()\nturn_left()\nwhile front_is_clear():\n    move()\n',
        extra: R`assert 'while ' in __code__, "Use a while loop."`,
        hint: 'After the first wall, `turn_right()` and walk down with another `while` loop, then turn left and walk to the house.' },
      { id: 'c7', kind: 'grid', title: 'Bones everywhere', xp: 30,
        text: '`on_bone()` tells you if Pip is standing on a bone. Use `if` to decide:\n\n```python\nif on_bone():\n    fetch()\n```',
        task: 'Walk the whole path and fetch every bone you step on.',
        grid: ['PB.BB..B.H'], starter: 'while front_is_clear():\n    move()\n',
        solution: 'while front_is_clear():\n    move()\n    if on_bone():\n        fetch()\n',
        extra: R`assert 'if ' in __code__, "Use if on_bone(): to decide when to fetch."`,
        hint: 'Inside the `while` loop: first `move()`, then check `if on_bone():` and `fetch()`.' },
      { id: 'c8', kind: 'grid', title: 'Maze runner', xp: 40,
        text: 'A clever trick for mazes: **keep one paw on the right wall**. Each step: if you can turn right, do it; otherwise go straight if you can; otherwise turn left.\n\nYou can peek right by turning: `turn_right()`, then check `front_is_clear()`.',
        task: 'Get Pip through the maze to the house. `at_home()` tells you when you arrive.',
        grid: ['#########', '#P..#...#', '#.#.#.#.#', '#.#...#.#', '#.#####.#', '#.....#H#', '#########'], face: 'E',
        starter: 'while not at_home():\n    turn_right()\n    # what now?\n',
        solution: 'while not at_home():\n    turn_right()\n    while not front_is_clear():\n        turn_left()\n    move()\n',
        hint: 'After `turn_right()`, if the way is blocked, `turn_left()` until it is clear. Then `move()`. Repeat until home.' },
    ],
  },
  {
    id: 'python', title: 'Python Basics', who: 'Ages 11+ · start here if you are new to coding', color: '#3776ab', icon: 'py',
    blurb: 'Print, variables, decisions, loops, lists, dictionaries and functions, one bite at a time.',
    lessons: [
      { id: 'p1', kind: 'code', title: 'Say hello', xp: 10,
        text: '`print(...)` shows text on the screen. Text goes inside quotes.',
        task: 'Print exactly: Hello, world!',
        starter: 'print("Hello")\n', solution: 'print("Hello, world!")\n',
        check: R`assert __out__.strip() == "Hello, world!", f"You printed {__out__.strip()!r}. Print exactly: Hello, world!"`,
        hint: 'Change the text inside the quotes to `Hello, world!` with the comma and the exclamation mark.' },
      { id: 'p2', kind: 'code', title: 'Boxes called variables', xp: 10,
        text: 'A **variable** is a name for a value. `width = 7` stores 7 under the name `width`. `*` multiplies.',
        task: 'A garden is 7 m wide and 3 m long. Store its area in `area`, then print it.',
        starter: 'width = 7\nlength = 3\narea = 0\nprint(area)\n', solution: 'width = 7\nlength = 3\narea = width * length\nprint(area)\n',
        check: R`assert area == 21, f"area is {area}. Multiply width by length."
assert "21" in __out__, "Print the area too."`,
        hint: '`area = width * length`' },
      { id: 'p3', kind: 'code', title: 'Talking strings', xp: 15,
        text: 'An **f-string** puts values inside text: `f"Hi, {name}!"`.',
        task: 'With `name = "Ada"` and `n = 3`, print: Hi, Ada! You have 3 new messages.',
        starter: 'name = "Ada"\nn = 3\nprint("Hi")\n', solution: 'name = "Ada"\nn = 3\nprint(f"Hi, {name}! You have {n} new messages.")\n',
        check: R`assert __out__.strip() == "Hi, Ada! You have 3 new messages.", f"You printed {__out__.strip()!r}."
assert "{" in __code__, "Use an f-string with {name} and {n}."`,
        hint: 'Write `print(f"Hi, {name}! You have {n} new messages.")`' },
      { id: 'p4', kind: 'quiz', title: 'Guess the output', xp: 10,
        text: 'Read the code. What does it print?\n\n```python\nx = 5\nx = x + 2\nprint(x * 2)\n```',
        choices: ['10', '12', '14', '52'], answer: 2,
        explain: 'x starts at 5, becomes 7, and 7 × 2 is 14.' },
      { id: 'p5', kind: 'code', title: 'Making decisions', xp: 20,
        text: '`if`, `elif` and `else` choose what to do:\n\n```python\nif score >= 90:\n    ...\nelif score >= 50:\n    ...\nelse:\n    ...\n```',
        task: 'Write `grade(score)` that returns "A" for 90 and up, "B" for 70–89, "C" for 50–69 and "F" below 50.',
        starter: 'def grade(score):\n    return "F"\n',
        solution: 'def grade(score):\n    if score >= 90:\n        return "A"\n    elif score >= 70:\n        return "B"\n    elif score >= 50:\n        return "C"\n    return "F"\n',
        check: R`for s, g in [(95, "A"), (90, "A"), (89, "B"), (70, "B"), (69, "C"), (50, "C"), (49, "F"), (0, "F")]:
    assert grade(s) == g, f"grade({s}) gave {grade(s)!r}, but it should be {g!r}."`,
        hint: 'Check the biggest boundary first: `if score >= 90`, then `elif score >= 70`, and so on.' },
      { id: 'p6', kind: 'code', title: 'Loops that add up', xp: 20,
        text: '`for n in range(1, 11):` goes through 1, 2, … 10. Add each number to a running total.',
        task: 'Add up all whole numbers from 1 to 100 into `total`.',
        starter: 'total = 0\nfor n in range(1, 11):\n    total = total + n\nprint(total)\n', solution: 'total = 0\nfor n in range(1, 101):\n    total = total + n\nprint(total)\n',
        check: R`assert total == 5050, f"total is {total}. range(1, 101) goes up to 100."`,
        hint: '`range(1, 101)` stops just before 101.' },
      { id: 'p7', kind: 'code', title: 'Lists', xp: 20,
        text: 'A **list** holds many values: `[2, 4, 6]`. A list comprehension builds one in a line: `[x * 2 for x in range(5)]`.',
        task: 'Make `evens`: the even numbers from 0 to 20 (0, 2, … 20).',
        starter: 'evens = []\n', solution: 'evens = [x for x in range(0, 21) if x % 2 == 0]\n',
        check: R`assert evens == list(range(0, 21, 2)), f"evens is {evens}."`,
        hint: '`x % 2 == 0` is True for even numbers. Or use `range(0, 21, 2)`.' },
      { id: 'p8', kind: 'code', title: 'Dictionaries', xp: 25,
        text: 'A **dictionary** maps keys to values: `{"cat": 2}`. `counts.get(w, 0)` gives 0 if `w` is not there yet.',
        task: 'Count how many times each word appears in `text`. Put the result in `counts`.',
        starter: 'text = "the cat and the hat and the bat"\ncounts = {}\nfor w in text.split():\n    pass\nprint(counts)\n',
        solution: 'text = "the cat and the hat and the bat"\ncounts = {}\nfor w in text.split():\n    counts[w] = counts.get(w, 0) + 1\nprint(counts)\n',
        check: R`assert counts == {"the": 3, "cat": 1, "and": 2, "hat": 1, "bat": 1}, f"counts is {counts}."`,
        hint: 'Inside the loop: `counts[w] = counts.get(w, 0) + 1`' },
      { id: 'p9', kind: 'code', title: 'FizzBuzz', xp: 25,
        text: 'A classic interview warm-up. `%` gives the remainder: `15 % 5 == 0` means 15 divides by 5.',
        task: 'Write `fizzbuzz(n)`: return "FizzBuzz" if n divides by 3 and 5, "Fizz" if by 3, "Buzz" if by 5, otherwise the number as text.',
        starter: 'def fizzbuzz(n):\n    return str(n)\n',
        solution: 'def fizzbuzz(n):\n    if n % 15 == 0:\n        return "FizzBuzz"\n    if n % 3 == 0:\n        return "Fizz"\n    if n % 5 == 0:\n        return "Buzz"\n    return str(n)\n',
        check: R`want = {1: "1", 3: "Fizz", 5: "Buzz", 9: "Fizz", 10: "Buzz", 15: "FizzBuzz", 30: "FizzBuzz", 7: "7"}
for n, w in want.items():
    assert fizzbuzz(n) == w, f"fizzbuzz({n}) gave {fizzbuzz(n)!r}, expected {w!r}."`,
        hint: 'Test for 15 (both) first, then 3, then 5.' },
      { id: 'p10', kind: 'code', title: 'Squash the bug', xp: 30,
        text: 'Bugs happen to everyone. This `average` crashes on an empty list and gives the wrong answer otherwise. Read the error, then fix it.',
        task: 'Fix `average(nums)`: return the mean, and return 0 for an empty list.',
        starter: 'def average(nums):\n    total = 0\n    for n in nums:\n        total += n\n    return total / (len(nums) - 1)\n',
        solution: 'def average(nums):\n    if not nums:\n        return 0\n    return sum(nums) / len(nums)\n',
        check: R`assert average([2, 4, 6]) == 4, f"average([2, 4, 6]) gave {average([2, 4, 6])}, expected 4."
assert average([5]) == 5, "average([5]) should be 5."
assert average([]) == 0, "average([]) should be 0."`,
        hint: 'Divide by `len(nums)`, not `len(nums) - 1`. Check `if not nums:` first.' },
    ],
  },
  {
    id: 'dsa', title: 'Data Structures & Algorithms', who: 'After Python Basics · interview and contest prep', color: '#2f9e44', icon: 'dsa',
    blurb: 'Searching, stacks, queues, hashing, sorting, recursion, trees, graphs and dynamic programming.',
    lessons: [
      { id: 'd1', kind: 'quiz', title: 'Fast or slow?', xp: 10,
        text: 'You check whether a name is among 1,000,000 names, many times. Which is fastest to search with `in`?',
        choices: ['A list', 'A set', 'A string with all names joined', 'They are all the same'], answer: 1,
        explain: 'A set uses hashing, so `name in s` takes about the same time however big it is (O(1) on average). A list checks items one by one (O(n)).' },
      { id: 'd2', kind: 'code', title: 'Linear search', xp: 15,
        text: 'Check items one by one until you find the target. That is **O(n)**: twice the items, twice the work.',
        task: 'Write `find(items, target)` that returns the index of `target`, or -1 if it is missing. Do not use `.index()`.',
        starter: 'def find(items, target):\n    return -1\n', solution: 'def find(items, target):\n    for i, x in enumerate(items):\n        if x == target:\n            return i\n    return -1\n',
        check: R`assert find([4, 8, 15, 16, 23, 42], 15) == 2, "find(..., 15) should be 2."
assert find([4, 8, 15], 99) == -1, "Missing items should give -1."
assert find([], 1) == -1, "An empty list should give -1."
assert ".index(" not in __code__, "Write the loop yourself, without .index()."`,
        hint: '`for i, x in enumerate(items):` gives you each index and item.' },
      { id: 'd3', kind: 'code', title: 'Binary search', xp: 30,
        text: 'In a **sorted** list, look at the middle: if the target is bigger, throw away the left half; else the right half. Each look halves the work: **O(log n)**. A million items need only about 20 looks.',
        task: 'Write `bsearch(items, target)` for a sorted list. Return the index, or -1. It must find any item in a million in about 20 steps, so halve the range each time.',
        starter: 'def bsearch(items, target):\n    lo, hi = 0, len(items) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        # compare items[mid] with target\n        break\n    return -1\n',
        solution: 'def bsearch(items, target):\n    lo, hi = 0, len(items) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if items[mid] == target:\n            return mid\n        if items[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n',
        check: R`class Counted:
    def __init__(self, data): self.data = data; self.looks = 0
    def __len__(self): return len(self.data)
    def __getitem__(self, i): self.looks += 1; return self.data[i]
big = Counted(list(range(0, 2000000, 2)))
for t in [0, 2, 777776, 1999998]:
    big.looks = 0; r = bsearch(big, t)
    assert r == t // 2, f"bsearch(..., {t}) gave {r}, expected {t // 2}."
    assert big.looks <= 50, f"That search looked at {big.looks} items. Halve the range each time."
big.looks = 0
assert bsearch(big, 7) == -1, "Missing items should give -1."
assert bsearch(Counted([]), 3) == -1, "An empty list should give -1."`,
        hint: 'If `items[mid] < target`, set `lo = mid + 1`; if bigger, `hi = mid - 1`; if equal, return `mid`.' },
      { id: 'd4', kind: 'code', title: 'Stacks: balanced brackets', xp: 30,
        text: 'A **stack** is last in, first out, like a pile of plates. Python lists work as stacks with `.append()` and `.pop()`.\n\nTo check brackets: push each opening bracket; on a closing one, the top of the stack must be its partner.',
        task: 'Write `balanced(s)` that returns True if every (), [] and {} in `s` is properly matched.',
        starter: 'def balanced(s):\n    stack = []\n    pairs = {")": "(", "]": "[", "}": "{"}\n    for ch in s:\n        pass\n    return True\n',
        solution: 'def balanced(s):\n    stack = []\n    pairs = {")": "(", "]": "[", "}": "{"}\n    for ch in s:\n        if ch in "([{":\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return not stack\n',
        check: R`for s, want in [("()", True), ("([]{})", True), ("(]", False), ("((", False), ("", True), ("a(b[c]d)e", True), ("())", False), ("([)]", False)]:
    assert balanced(s) == want, f"balanced({s!r}) gave {balanced(s)}, expected {want}."`,
        hint: 'On a closing bracket: if the stack is empty, or `stack.pop()` is not its partner, return False. At the end, the stack must be empty.' },
      { id: 'd5', kind: 'code', title: 'Queues', xp: 25,
        text: 'A **queue** is first in, first out, like a line at a shop. `collections.deque` adds and removes at both ends quickly.',
        task: 'Finish the `Queue` class: `push(x)` adds at the back, `pop()` removes from the front and returns it, and `len(q)` works.',
        starter: 'from collections import deque\n\nclass Queue:\n    def __init__(self):\n        self.items = deque()\n    def push(self, x):\n        pass\n    def pop(self):\n        pass\n    def __len__(self):\n        return 0\n',
        solution: 'from collections import deque\n\nclass Queue:\n    def __init__(self):\n        self.items = deque()\n    def push(self, x):\n        self.items.append(x)\n    def pop(self):\n        return self.items.popleft()\n    def __len__(self):\n        return len(self.items)\n',
        check: R`q = Queue()
for x in "abc": q.push(x)
assert len(q) == 3, f"len(q) is {len(q)}, expected 3."
assert q.pop() == "a" and q.pop() == "b", "pop() must return the oldest item first."
q.push("d")
assert q.pop() == "c" and q.pop() == "d" and len(q) == 0, "The queue order is wrong."`,
        hint: '`append` adds to the right; `popleft` removes from the left.' },
      { id: 'd6', kind: 'code', title: 'Hash maps: two sum', xp: 30,
        text: 'A famous problem: find two numbers that add up to a target. Checking every pair is O(n²). With a dictionary of numbers you have seen, one pass is enough: O(n).',
        task: 'Write `two_sum(nums, target)` that returns the indices `[i, j]` (i < j) of two numbers adding to `target`.',
        starter: 'def two_sum(nums, target):\n    seen = {}  # number -> index\n    for i, x in enumerate(nums):\n        pass\n    return []\n',
        solution: 'def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []\n',
        check: R`assert two_sum([2, 7, 11, 15], 9) == [0, 1], f"two_sum([2, 7, 11, 15], 9) gave {two_sum([2, 7, 11, 15], 9)}."
assert two_sum([3, 2, 4], 6) == [1, 2], "two_sum([3, 2, 4], 6) should be [1, 2]."
import time
big = list(range(200000)); t0 = time.time(); r = two_sum(big, 399997)
assert r == [199998, 199999], f"Got {r} for the big list."
assert time.time() - t0 < 3, "Too slow for a big list. Use the dictionary instead of checking every pair."`,
        hint: 'For each x, the partner you need is `target - x`. If it is already in `seen`, you are done; else store `seen[x] = i`.' },
      { id: 'd7', kind: 'code', title: 'Insertion sort', xp: 30,
        text: 'Sort like a hand of cards: take each item and slide it left until it sits after a smaller one. Simple, and fast for nearly sorted lists.',
        task: 'Write `insertion_sort(xs)` that returns a new sorted list. Do not use `sorted()` or `.sort()`.',
        starter: 'def insertion_sort(xs):\n    out = list(xs)\n    for i in range(1, len(out)):\n        pass\n    return out\n',
        solution: 'def insertion_sort(xs):\n    out = list(xs)\n    for i in range(1, len(out)):\n        x = out[i]\n        j = i - 1\n        while j >= 0 and out[j] > x:\n            out[j + 1] = out[j]\n            j -= 1\n        out[j + 1] = x\n    return out\n',
        check: R`import random
for xs in [[], [1], [3, 1, 2], [5, 4, 3, 2, 1], [2, 2, 1, 1], [random.randint(-50, 50) for _ in range(60)]]:
    assert insertion_sort(xs) == sorted(xs), f"insertion_sort({xs[:8]}...) gave {insertion_sort(xs)[:8]}..."
assert "sorted(" not in __code__ and ".sort(" not in __code__, "Write the sorting yourself, without sorted() or .sort()."`,
        hint: 'Keep `x = out[i]`. While the item to the left is bigger, shift it right. Then put `x` in the gap.' },
      { id: 'd8', kind: 'code', title: 'Recursion and memory', xp: 30,
        text: 'A function can call itself. Fibonacci: `fib(n) = fib(n-1) + fib(n-2)`. Plain recursion repeats work and gets very slow; remembering answers (**memoization**) fixes it.',
        task: 'Write `fib(n)` (fib(0) = 0, fib(1) = 1) that is fast enough for `fib(90)`.',
        starter: 'def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n',
        solution: 'from functools import lru_cache\n\n@lru_cache(maxsize=None)\ndef fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n',
        check: R`assert [fib(i) for i in range(10)] == [0, 1, 1, 2, 3, 5, 8, 13, 21, 34], "The first values are wrong."
import time; t0 = time.time()
assert fib(90) == 2880067194370816120, "fib(90) is wrong."
assert time.time() - t0 < 2, "fib(90) took too long. Remember answers you already worked out."`,
        hint: 'Put `@lru_cache(maxsize=None)` (from functools) above the function, or keep answers in a dictionary.' },
      { id: 'd9', kind: 'code', title: 'Binary search trees', xp: 35,
        text: 'In a **binary search tree** every left child is smaller and every right child is bigger. Visiting left, node, right (**in-order**) gives the values sorted.',
        task: 'Write `insert(root, val)` (returns the root) and `inorder(root)` (returns a list).',
        starter: 'class Node:\n    def __init__(self, val):\n        self.val, self.left, self.right = val, None, None\n\ndef insert(root, val):\n    if root is None:\n        return Node(val)\n    # go left or right\n    return root\n\ndef inorder(root):\n    return []\n',
        solution: 'class Node:\n    def __init__(self, val):\n        self.val, self.left, self.right = val, None, None\n\ndef insert(root, val):\n    if root is None:\n        return Node(val)\n    if val < root.val:\n        root.left = insert(root.left, val)\n    else:\n        root.right = insert(root.right, val)\n    return root\n\ndef inorder(root):\n    if root is None:\n        return []\n    return inorder(root.left) + [root.val] + inorder(root.right)\n',
        check: R`root = None
for v in [50, 30, 70, 20, 40, 60, 80, 35]:
    root = insert(root, v)
assert root is not None and root.left is not None and root.right is not None, "insert did not add children. Go left for smaller values and right for bigger ones."
assert root.val == 50 and root.left.val == 30 and root.right.val == 70, "The tree shape is wrong: smaller values go left."
assert inorder(root) == [20, 30, 35, 40, 50, 60, 70, 80], f"inorder gave {inorder(root)}."`,
        hint: 'insert: if `val < root.val`, `root.left = insert(root.left, val)`, else the same on the right. inorder: left list + [root.val] + right list.' },
      { id: 'd10', kind: 'code', title: 'Graphs: shortest path', xp: 35,
        text: '**Breadth-first search** explores a graph in rings: all neighbours, then their neighbours. The first time it reaches a node, that is the fewest steps.',
        task: 'Write `shortest(graph, a, b)`: the fewest edges from a to b (or -1). `graph` maps each node to a list of neighbours.',
        starter: 'from collections import deque\n\ndef shortest(graph, a, b):\n    seen = {a}\n    q = deque([(a, 0)])\n    while q:\n        node, d = q.popleft()\n        # your code\n    return -1\n',
        solution: 'from collections import deque\n\ndef shortest(graph, a, b):\n    seen = {a}\n    q = deque([(a, 0)])\n    while q:\n        node, d = q.popleft()\n        if node == b:\n            return d\n        for n in graph.get(node, []):\n            if n not in seen:\n                seen.add(n)\n                q.append((n, d + 1))\n    return -1\n',
        check: R`g = {"home": ["park", "shop"], "park": ["school"], "shop": ["school", "lake"], "school": ["lab"], "lake": [], "lab": []}
assert shortest(g, "home", "home") == 0, "From a node to itself is 0 steps."
assert shortest(g, "home", "school") == 2, f"home to school gave {shortest(g, 'home', 'school')}, expected 2."
assert shortest(g, "home", "lab") == 3, "home to lab should be 3."
assert shortest(g, "lake", "home") == -1, "Unreachable nodes give -1."`,
        hint: 'When you pop a node: if it is `b`, return `d`. Otherwise add each unseen neighbour with distance `d + 1`.' },
      { id: 'd11', kind: 'code', title: 'Dynamic programming: coins', xp: 40,
        text: '**Dynamic programming** builds big answers from small ones. For coins: the fewest coins for amount `a` is 1 + the fewest for `a - coin`, for the best coin.',
        task: 'Write `min_coins(coins, amount)`: the fewest coins that make `amount`, or -1 if impossible.',
        starter: 'def min_coins(coins, amount):\n    INF = float("inf")\n    best = [0] + [INF] * amount\n    for a in range(1, amount + 1):\n        pass\n    return best[amount] if best[amount] != INF else -1\n',
        solution: 'def min_coins(coins, amount):\n    INF = float("inf")\n    best = [0] + [INF] * amount\n    for a in range(1, amount + 1):\n        for c in coins:\n            if c <= a and best[a - c] + 1 < best[a]:\n                best[a] = best[a - c] + 1\n    return best[amount] if best[amount] != INF else -1\n',
        check: R`assert min_coins([1, 2, 5], 11) == 3, f"min_coins([1, 2, 5], 11) gave {min_coins([1, 2, 5], 11)}, expected 3 (5+5+1)."
assert min_coins([2], 3) == -1, "Impossible amounts give -1."
assert min_coins([1, 3, 4], 6) == 2, "min_coins([1, 3, 4], 6) should be 2 (3+3): greedy picks 4+1+1."
assert min_coins([7], 0) == 0, "Zero needs zero coins."`,
        hint: 'For each amount `a` and each coin `c <= a`: `best[a] = min(best[a], best[a - c] + 1)`.' },
    ],
  },
  {
    id: 'ai', title: 'AI from Scratch', who: 'After Python Basics · build the ideas behind AI yourself', color: '#ae3ec9', icon: 'ai',
    blurb: 'Fit a line, measure error, gradient descent, nearest neighbours, a perceptron, word vectors, a tiny language model and a neural network.',
    lessons: [
      { id: 'a1', kind: 'code', title: 'A model is a guess with knobs', xp: 15,
        text: 'A **model** turns inputs into predictions. A line `score = w * hours + b` has two knobs, `w` and `b`. **Training** means turning the knobs until predictions match the examples.',
        task: 'Pick `w` and `b` so the predictions are within 3 points of every example.',
        starter: 'hours = [1, 2, 3, 4, 5]\nscores = [52, 61, 70, 79, 88]\nw = 1\nb = 0\npredictions = [w * h + b for h in hours]\nprint(predictions)\n',
        solution: 'hours = [1, 2, 3, 4, 5]\nscores = [52, 61, 70, 79, 88]\nw = 9\nb = 43\npredictions = [w * h + b for h in hours]\nprint(predictions)\n',
        check: R`for h, s in zip(hours, scores):
    p = w * h + b
    assert abs(p - s) <= 3, f"For {h} hours you predict {p}, but the real score is {s}. Each extra hour adds about 9 points."`,
        hint: 'Each extra hour adds 9 points, so `w = 9`. With 1 hour the score is 52, so `b = 52 - 9 = 43`.' },
      { id: 'a2', kind: 'code', title: 'Measuring error', xp: 15,
        text: 'To train, we need one number for "how wrong". **Mean squared error** squares each miss (so big misses count more) and averages them.',
        task: 'Write `mse(y, p)`: the mean of `(y[i] - p[i]) ** 2`.',
        starter: 'def mse(y, p):\n    return 0\n', solution: 'def mse(y, p):\n    return sum((a - b) ** 2 for a, b in zip(y, p)) / len(y)\n',
        check: R`assert mse([1, 2, 3], [1, 2, 3]) == 0, "Perfect predictions have zero error."
assert mse([0, 0], [3, 4]) == 12.5, f"mse([0, 0], [3, 4]) gave {mse([0, 0], [3, 4])}, expected 12.5."
assert abs(mse([2, 4], [1, 5]) - 1) < 1e-9, "mse([2, 4], [1, 5]) should be 1."`,
        hint: 'Loop over pairs with `zip(y, p)`, add up `(a - b) ** 2`, then divide by `len(y)`.' },
      { id: 'a3', kind: 'code', title: 'Gradient descent', xp: 35,
        text: 'The **gradient** says which way the error goes up. Step the other way, a little at a time, and the error shrinks. This is how almost every AI model learns.\n\nFor a line, the gradients of MSE are:\n`dw = mean(2 * (p - y) * x)` and `db = mean(2 * (p - y))`.',
        task: 'Finish the loop so `w` and `b` learn the rule behind the data (it is y = 3x + 1).',
        starter: 'xs = [0, 1, 2, 3, 4, 5]\nys = [1, 4, 7, 10, 13, 16]\nw, b, lr = 0.0, 0.0, 0.02\nfor step in range(2000):\n    preds = [w * x + b for x in xs]\n    dw = sum(2 * (p - y) * x for p, y, x in zip(preds, ys, xs)) / len(xs)\n    db = sum(2 * (p - y) for p, y in zip(preds, ys)) / len(xs)\n    # move w and b a small step against the gradient\nprint(round(w, 2), round(b, 2))\n',
        solution: 'xs = [0, 1, 2, 3, 4, 5]\nys = [1, 4, 7, 10, 13, 16]\nw, b, lr = 0.0, 0.0, 0.02\nfor step in range(2000):\n    preds = [w * x + b for x in xs]\n    dw = sum(2 * (p - y) * x for p, y, x in zip(preds, ys, xs)) / len(xs)\n    db = sum(2 * (p - y) for p, y in zip(preds, ys)) / len(xs)\n    w -= lr * dw\n    b -= lr * db\nprint(round(w, 2), round(b, 2))\n',
        check: R`assert abs(w - 3) < 0.05 and abs(b - 1) < 0.1, f"Learned w={w:.3f}, b={b:.3f}; expected about 3 and 1. Subtract lr times the gradient."`,
        hint: 'Add `w -= lr * dw` and `b -= lr * db` inside the loop.' },
      { id: 'a4', kind: 'code', title: 'Nearest neighbours', xp: 30,
        text: '**k-nearest neighbours** classifies a new thing by looking at the k most similar examples and taking a vote. No training at all, just remembering.',
        task: 'Write `knn(train, point, k)`: `train` is a list of `((x, y), label)`. Return the most common label among the k closest examples (straight-line distance).',
        starter: 'def knn(train, point, k):\n    # sort the examples by distance to point, take k, vote\n    return None\n',
        solution: 'from collections import Counter\n\ndef knn(train, point, k):\n    def dist(a):\n        return ((a[0] - point[0]) ** 2 + (a[1] - point[1]) ** 2) ** 0.5\n    near = sorted(train, key=lambda t: dist(t[0]))[:k]\n    return Counter(label for _, label in near).most_common(1)[0][0]\n',
        check: R`fruit = [((150, 7), "apple"), ((170, 8), "apple"), ((140, 6), "apple"), ((120, 2), "lemon"), ((110, 3), "lemon"), ((130, 2), "lemon")]
assert knn(fruit, (160, 7), 3) == "apple", "A heavy, red fruit should be an apple."
assert knn(fruit, (115, 2), 3) == "lemon", "A light, yellow fruit should be a lemon."
assert knn(fruit, (135, 5), 1) == "apple", "With k=1 the single nearest example decides."`,
        hint: 'Sort `train` by distance with `key=`, keep the first k, then count labels with `collections.Counter(...).most_common(1)`.' },
      { id: 'a5', kind: 'code', title: 'The perceptron', xp: 35,
        text: 'The **perceptron** (1958) is the grandparent of neural networks: weights, a sum and a threshold. When it is wrong, it nudges each weight by `lr * error * input`.',
        task: 'Finish `train` so the perceptron learns the AND gate (1 only when both inputs are 1).',
        starter: 'data = [((0, 0), 0), ((0, 1), 0), ((1, 0), 0), ((1, 1), 1)]\n\ndef predict(w, b, x):\n    return 1 if w[0] * x[0] + w[1] * x[1] + b > 0 else 0\n\ndef train(epochs=20, lr=0.1):\n    w, b = [0.0, 0.0], 0.0\n    for _ in range(epochs):\n        for x, y in data:\n            err = y - predict(w, b, x)\n            # nudge w[0], w[1] and b\n    return w, b\n\nw, b = train()\nprint([predict(w, b, x) for x, _ in data])\n',
        solution: 'data = [((0, 0), 0), ((0, 1), 0), ((1, 0), 0), ((1, 1), 1)]\n\ndef predict(w, b, x):\n    return 1 if w[0] * x[0] + w[1] * x[1] + b > 0 else 0\n\ndef train(epochs=20, lr=0.1):\n    w, b = [0.0, 0.0], 0.0\n    for _ in range(epochs):\n        for x, y in data:\n            err = y - predict(w, b, x)\n            w[0] += lr * err * x[0]\n            w[1] += lr * err * x[1]\n            b += lr * err\n    return w, b\n\nw, b = train()\nprint([predict(w, b, x) for x, _ in data])\n',
        check: R`w2, b2 = train()
assert [predict(w2, b2, x) for x, _ in data] == [0, 0, 0, 1], "The perceptron did not learn AND. Update each weight by lr * err * input, and b by lr * err."`,
        hint: '`w[0] += lr * err * x[0]`, `w[1] += lr * err * x[1]`, `b += lr * err`.' },
      { id: 'a6', kind: 'code', title: 'Words as numbers', xp: 30,
        text: 'Computers compare text by turning it into **vectors** (lists of numbers). **Cosine similarity** measures how alike two vectors point: 1 means the same direction, 0 means unrelated.',
        task: 'Write `cosine(a, b)` = dot(a, b) / (|a| × |b|), and return 0 if either vector is all zeros.',
        starter: 'def cosine(a, b):\n    return 0\n\ncat = [1, 1, 0]   # counts of: pet, furry, engine\ndog = [1, 1, 0]\ncar = [0, 0, 1]\nprint(cosine(cat, dog), cosine(cat, car))\n',
        solution: 'def cosine(a, b):\n    dot = sum(x * y for x, y in zip(a, b))\n    na = sum(x * x for x in a) ** 0.5\n    nb = sum(y * y for y in b) ** 0.5\n    if na == 0 or nb == 0:\n        return 0\n    return dot / (na * nb)\n\ncat = [1, 1, 0]\ndog = [1, 1, 0]\ncar = [0, 0, 1]\nprint(cosine(cat, dog), cosine(cat, car))\n',
        check: R`assert abs(cosine([1, 1, 0], [1, 1, 0]) - 1) < 1e-9, "Identical vectors should give 1."
assert abs(cosine([1, 0], [0, 1])) < 1e-9, "Unrelated vectors should give 0."
assert abs(cosine([1, 2], [2, 4]) - 1) < 1e-9, "Vectors pointing the same way give 1, whatever their length."
assert cosine([0, 0], [1, 2]) == 0, "An all-zero vector should give 0."`,
        hint: 'dot = sum of x*y; |a| = square root of the sum of x*x. Guard against dividing by zero.' },
      { id: 'a7', kind: 'code', title: 'A tiny language model', xp: 35,
        text: 'Large language models predict the next word. The simplest version counts which word follows which (**bigrams**) and picks the most common one.',
        task: 'Build `counts[word][next] = how often next followed word`, then write `next_word(word)` returning the most frequent follower.',
        starter: 'text = "the cat sat on the mat the cat ate the fish"\nwords = text.split()\ncounts = {}\nfor a, b in zip(words, words[1:]):\n    pass\n\ndef next_word(word):\n    return None\n\nw = "the"\nfor _ in range(4):\n    print(w, end=" ")\n    w = next_word(w)\n',
        solution: 'text = "the cat sat on the mat the cat ate the fish"\nwords = text.split()\ncounts = {}\nfor a, b in zip(words, words[1:]):\n    counts.setdefault(a, {})\n    counts[a][b] = counts[a].get(b, 0) + 1\n\ndef next_word(word):\n    options = counts.get(word, {})\n    if not options:\n        return None\n    return max(options, key=options.get)\n\nw = "the"\nfor _ in range(4):\n    print(w, end=" ")\n    w = next_word(w)\n',
        check: R`assert counts.get("the") == {"cat": 2, "mat": 1, "fish": 1}, f"counts['the'] is {counts.get('the')}."
assert next_word("the") == "cat", "After 'the', 'cat' is most common."
assert next_word("cat") in ("sat", "ate"), "After 'cat' comes 'sat' or 'ate'."
assert next_word("fish") is None, "'fish' is the last word, so nothing follows it: return None."`,
        hint: 'Use `counts.setdefault(a, {})` then add 1 to `counts[a][b]`. For the next word, `max(options, key=options.get)`.' },
      { id: 'a8', kind: 'code', title: 'A neural network learns XOR', xp: 50,
        text: 'A single perceptron cannot learn **XOR** (1 when inputs differ). Add a **hidden layer** and it can. Here numpy does the maths; **backpropagation** gives the gradients (already written). You make it learn.',
        task: 'Add the four update lines so the network learns XOR (loss below 0.05).',
        starter: 'import numpy as np\nrng = np.random.default_rng(1)\nX = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], float)\nY = np.array([[0], [1], [1], [0]], float)\nW1, b1 = rng.normal(size=(2, 4)), np.zeros(4)\nW2, b2 = rng.normal(size=(4, 1)), np.zeros(1)\nsig = lambda z: 1 / (1 + np.exp(-z))\nlr = 1.0\nfor step in range(5000):\n    H = np.tanh(X @ W1 + b1)          # hidden layer\n    P = sig(H @ W2 + b2)              # prediction\n    loss = float(np.mean((P - Y) ** 2))\n    dP = 2 * (P - Y) / len(X) * P * (1 - P)\n    dW2, db2 = H.T @ dP, dP.sum(0)\n    dH = dP @ W2.T * (1 - H ** 2)\n    dW1, db1 = X.T @ dH, dH.sum(0)\n    # update W1, b1, W2, b2 here\nprint(round(loss, 4), P.round(2).ravel())\n',
        solution: 'import numpy as np\nrng = np.random.default_rng(1)\nX = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], float)\nY = np.array([[0], [1], [1], [0]], float)\nW1, b1 = rng.normal(size=(2, 4)), np.zeros(4)\nW2, b2 = rng.normal(size=(4, 1)), np.zeros(1)\nsig = lambda z: 1 / (1 + np.exp(-z))\nlr = 1.0\nfor step in range(5000):\n    H = np.tanh(X @ W1 + b1)\n    P = sig(H @ W2 + b2)\n    loss = float(np.mean((P - Y) ** 2))\n    dP = 2 * (P - Y) / len(X) * P * (1 - P)\n    dW2, db2 = H.T @ dP, dP.sum(0)\n    dH = dP @ W2.T * (1 - H ** 2)\n    dW1, db1 = X.T @ dH, dH.sum(0)\n    W1 -= lr * dW1\n    b1 -= lr * db1\n    W2 -= lr * dW2\n    b2 -= lr * db2\nprint(round(loss, 4), P.round(2).ravel())\n',
        check: R`assert loss < 0.05, f"The loss is {loss:.3f}. Update each weight: W1 -= lr * dW1, and the same for b1, W2, b2."
assert list((P.ravel() > 0.5).astype(int)) == [0, 1, 1, 0], "The network does not get XOR right yet."`,
        hint: '`W1 -= lr * dW1`, `b1 -= lr * db1`, `W2 -= lr * dW2`, `b2 -= lr * db2` inside the loop.' },
      { id: 'a9', kind: 'quiz', title: 'Train, then test', xp: 15,
        text: 'A model scores 100% on the examples it trained on, but 60% on new examples. What is happening?',
        choices: ['It is underfitting: it is too simple', 'It is overfitting: it memorised the training examples', 'The test examples are wrong', 'It needs fewer test examples'], answer: 1,
        explain: 'That gap is overfitting. Always keep some examples aside (a test set) that the model never trains on, and judge it by those.' },
    ],
  },
  {
    id: 'dl', title: 'Deep Learning', who: 'After AI from Scratch · numpy, step by step', color: '#0c8599', icon: 'dl',
    blurb: 'Activations, softmax, cross-entropy, backpropagation, gradient checks, mini-batches, Adam, dropout, a pattern classifier, convolution and attention.',
    lessons: [
      { id: 'n1', kind: 'code', title: 'Activations', xp: 20,
        text: 'A neuron adds up its weighted inputs, then passes the total through an **activation**. Without one, a stack of layers is still just one straight line.\n\n- **ReLU**: `max(0, z)`. Fast and the usual choice for hidden layers.\n- **Sigmoid**: `1 / (1 + e^-z)`, squashes any number into 0 to 1.',
        task: 'Write `relu(z)` and `sigmoid(z)` for numpy arrays (no Python loops).',
        starter: 'import numpy as np\n\ndef relu(z):\n    return z\n\ndef sigmoid(z):\n    return z\n\nz = np.array([-2.0, 0.0, 3.0])\nprint(relu(z), sigmoid(z).round(3))\n',
        solution: 'import numpy as np\n\ndef relu(z):\n    return np.maximum(0, z)\n\ndef sigmoid(z):\n    return 1 / (1 + np.exp(-z))\n\nz = np.array([-2.0, 0.0, 3.0])\nprint(relu(z), sigmoid(z).round(3))\n',
        check: R`z = np.array([-2.0, 0.0, 3.0])
assert np.allclose(relu(z), [0, 0, 3]), f"relu({z.tolist()}) gave {relu(z)}. Negative numbers should become 0."
assert np.allclose(sigmoid(np.array([0.0])), [0.5]), "sigmoid(0) should be 0.5."
assert np.allclose(sigmoid(z), [0.1192, 0.5, 0.9526], atol=1e-3), f"sigmoid gave {sigmoid(z)}."`,
        hint: '`np.maximum(0, z)` works element by element. `np.exp(-z)` too.' },
      { id: 'n2', kind: 'code', title: 'Softmax', xp: 25,
        text: 'A classifier gives a **score** (logit) per class. **Softmax** turns scores into probabilities that add up to 1: `e^z / sum(e^z)`.\n\nBig scores like 1000 make `e^z` overflow. Subtracting the largest score first gives the same answer safely.',
        task: 'Write `softmax(z)` for a 2-D array: one row per example. Subtract each row\'s max first.',
        starter: 'import numpy as np\n\ndef softmax(z):\n    e = np.exp(z)\n    return e / e.sum()\n\nprint(softmax(np.array([[1.0, 2.0, 3.0]])).round(3))\n',
        solution: 'import numpy as np\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\nprint(softmax(np.array([[1.0, 2.0, 3.0]])).round(3))\n',
        check: R`import warnings
warnings.simplefilter("ignore")
p = softmax(np.array([[1.0, 2.0, 3.0], [0.0, 0.0, 0.0]]))
assert np.allclose(p.sum(axis=1), [1, 1]), f"Each row should add up to 1, got {p.sum(axis=1)}. Sum along axis=1 with keepdims=True."
assert np.allclose(p[0], [0.0900, 0.2447, 0.6652], atol=1e-3), f"Row 0 gave {p[0]}."
big = softmax(np.array([[1000.0, 1001.0]]))
assert np.all(np.isfinite(big)) and np.allclose(big, [[0.2689, 0.7311]], atol=1e-3), "Scores of 1000 overflowed. Subtract each row's max before np.exp."`,
        hint: '`z.max(axis=1, keepdims=True)` keeps the shape so it subtracts row by row. Do the same with `sum`.' },
      { id: 'n3', kind: 'code', title: 'Cross-entropy loss', xp: 25,
        text: '**Cross-entropy** measures how surprised the model is by the right answer: `-log(probability it gave the right class)`, averaged over examples. Sure and right: loss near 0. Sure and wrong: huge loss.',
        task: 'Write `cross_entropy(P, y)`: `P` is probabilities (rows), `y` holds the right class of each row.',
        starter: 'import numpy as np\n\ndef cross_entropy(P, y):\n    return 0.0\n\nP = np.array([[0.7, 0.2, 0.1], [0.1, 0.1, 0.8]])\ny = np.array([0, 2])\nprint(cross_entropy(P, y))\n',
        solution: 'import numpy as np\n\ndef cross_entropy(P, y):\n    picked = P[np.arange(len(y)), y]\n    return float(-np.log(picked + 1e-12).mean())\n\nP = np.array([[0.7, 0.2, 0.1], [0.1, 0.1, 0.8]])\ny = np.array([0, 2])\nprint(cross_entropy(P, y))\n',
        check: R`P = np.array([[0.7, 0.2, 0.1], [0.1, 0.1, 0.8]])
v = cross_entropy(P, np.array([0, 2]))
assert abs(v - 0.2899) < 1e-3, f"Got {v}; expected about 0.290, the mean of -log(0.7) and -log(0.8)."
assert cross_entropy(np.array([[1.0, 0.0]]), np.array([0])) < 1e-6, "A sure, right answer should cost about 0."
assert cross_entropy(np.array([[0.01, 0.99]]), np.array([0])) > 4, "A sure, wrong answer should cost a lot."`,
        hint: '`P[np.arange(len(y)), y]` picks the right-class probability from each row.' },
      { id: 'n4', kind: 'code', title: 'Check a gradient by nudging', xp: 30,
        text: 'Backpropagation code is easy to get wrong. The test: nudge one input by a tiny `eps` up and down and see how the output moves:\n\n`(f(x + eps) - f(x - eps)) / (2 * eps)`\n\nIf this matches your formula, your gradient is right.',
        task: 'Write `numeric_grad(f, x)`: the gradient of a function `f(array) -> number`, one entry at a time.',
        starter: 'import numpy as np\n\ndef numeric_grad(f, x, eps=1e-5):\n    g = np.zeros_like(x)\n    return g\n\nf = lambda v: float((v ** 2).sum())\nprint(numeric_grad(f, np.array([1.0, -2.0, 3.0])))   # should be 2x\n',
        solution: 'import numpy as np\n\ndef numeric_grad(f, x, eps=1e-5):\n    g = np.zeros_like(x)\n    for i in range(x.size):\n        old = x.flat[i]\n        x.flat[i] = old + eps\n        up = f(x)\n        x.flat[i] = old - eps\n        down = f(x)\n        x.flat[i] = old\n        g.flat[i] = (up - down) / (2 * eps)\n    return g\n\nf = lambda v: float((v ** 2).sum())\nprint(numeric_grad(f, np.array([1.0, -2.0, 3.0])))\n',
        check: R`x = np.array([1.0, -2.0, 3.0])
g = numeric_grad(lambda v: float((v ** 2).sum()), x)
assert np.allclose(g, [2, -4, 6], atol=1e-4), f"Got {g}; the gradient of sum(x²) is 2x."
assert np.allclose(x, [1, -2, 3]), "Put each number back after nudging it."
M = np.array([[1.0, 2.0], [3.0, 4.0]])
assert np.allclose(numeric_grad(lambda m: float(np.sin(m).sum()), M), np.cos(M), atol=1e-4), "It should work for 2-D arrays too: use x.flat[i]."`,
        hint: 'Loop `for i in range(x.size)`, change `x.flat[i]`, call `f`, and restore the old value.' },
      { id: 'n5', kind: 'code', title: 'Backprop through a layer', xp: 35,
        text: 'A **dense layer** computes `Y = X @ W + b`. Going backwards, given `dY` (how the loss changes with Y):\n\n- `dW = X.T @ dY`\n- `db = dY.sum(axis=0)`\n- `dX = dY @ W.T` (passed on to the layer before)',
        task: 'Finish `backward` so its gradients match the numeric check.',
        starter: 'import numpy as np\n\ndef forward(X, W, b):\n    return X @ W + b\n\ndef backward(X, W, dY):\n    dX = np.zeros_like(X)\n    dW = np.zeros_like(W)\n    db = np.zeros(W.shape[1])\n    return dX, dW, db\n',
        solution: 'import numpy as np\n\ndef forward(X, W, b):\n    return X @ W + b\n\ndef backward(X, W, dY):\n    dX = dY @ W.T\n    dW = X.T @ dY\n    db = dY.sum(axis=0)\n    return dX, dW, db\n',
        check: R`rng = np.random.default_rng(0)
X, W, b = rng.normal(size=(5, 3)), rng.normal(size=(3, 4)), rng.normal(size=4)
T = rng.normal(size=(5, 4))
loss = lambda X_, W_, b_: float(((forward(X_, W_, b_) - T) ** 2).sum())
dY = 2 * (forward(X, W, b) - T)
dX, dW, db = backward(X, W, dY)
def num(f, a):
    g = np.zeros_like(a)
    for i in range(a.size):
        o = a.flat[i]; a.flat[i] = o + 1e-5; u = f(); a.flat[i] = o - 1e-5; d = f(); a.flat[i] = o; g.flat[i] = (u - d) / 2e-5
    return g
assert np.allclose(dW, num(lambda: loss(X, W, b), W), atol=1e-4), "dW is wrong: it should be X.T @ dY."
assert np.allclose(db, num(lambda: loss(X, W, b), b), atol=1e-4), "db is wrong: add dY up over the examples (axis=0)."
assert np.allclose(dX, num(lambda: loss(X, W, b), X), atol=1e-4), "dX is wrong: it should be dY @ W.T."`,
        hint: 'Shapes guide you: dW has W\'s shape (inputs × outputs), so `X.T @ dY`.' },
      { id: 'n6', kind: 'code', title: 'Softmax meets cross-entropy', xp: 30,
        text: 'Put softmax and cross-entropy together and the gradient of the loss with respect to the scores is beautifully simple:\n\n`dZ = (P - onehot(y)) / N`\n\nwhere `onehot(y)` has a 1 in the right class of each row.',
        task: 'Write `grad_logits(Z, y)` that returns `dZ`.',
        starter: 'import numpy as np\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\ndef grad_logits(Z, y):\n    return np.zeros_like(Z)\n',
        solution: 'import numpy as np\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\ndef grad_logits(Z, y):\n    P = softmax(Z)\n    P[np.arange(len(y)), y] -= 1\n    return P / len(y)\n',
        check: R`rng = np.random.default_rng(3)
Z = rng.normal(size=(4, 3)); y = np.array([0, 2, 1, 2])
loss = lambda: float(-np.log(softmax(Z)[np.arange(4), y]).mean())
num = np.zeros_like(Z)
for i in range(Z.size):
    o = Z.flat[i]; Z.flat[i] = o + 1e-5; u = loss(); Z.flat[i] = o - 1e-5; d = loss(); Z.flat[i] = o; num.flat[i] = (u - d) / 2e-5
assert np.allclose(grad_logits(Z.copy(), y), num, atol=1e-5), "dZ should be (softmax(Z) - onehot) / N."`,
        hint: 'Start from `P = softmax(Z)`, subtract 1 at `P[np.arange(len(y)), y]`, then divide by the number of rows.' },
      { id: 'n7', kind: 'code', title: 'Mini-batch training', xp: 40,
        text: 'Real datasets are too big to use all at once. **Mini-batch SGD** shuffles the data each epoch and updates the weights after every small batch. It is faster and the noise even helps.',
        task: 'Finish the batch loop: take `Xb, yb` from the shuffled order, then step `W` and `b`. Reach 95% accuracy on the two clouds of points.',
        starter: 'import numpy as np\nrng = np.random.default_rng(0)\nX = np.vstack([rng.normal(-2, 1, (200, 2)), rng.normal(2, 1, (200, 2))])\ny = np.array([0] * 200 + [1] * 200)\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\nW, b, lr, batch = np.zeros((2, 2)), np.zeros(2), 0.5, 32\nfor epoch in range(20):\n    order = rng.permutation(len(X))\n    for start in range(0, len(X), batch):\n        idx = order[start:start + batch]\n        # 1. pick Xb, yb   2. P = softmax(Xb @ W + b)   3. dZ   4. update W, b\n        pass\naccuracy = float((np.argmax(X @ W + b, axis=1) == y).mean())\nprint("accuracy", accuracy)\n',
        solution: 'import numpy as np\nrng = np.random.default_rng(0)\nX = np.vstack([rng.normal(-2, 1, (200, 2)), rng.normal(2, 1, (200, 2))])\ny = np.array([0] * 200 + [1] * 200)\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\nW, b, lr, batch = np.zeros((2, 2)), np.zeros(2), 0.5, 32\nfor epoch in range(20):\n    order = rng.permutation(len(X))\n    for start in range(0, len(X), batch):\n        idx = order[start:start + batch]\n        Xb, yb = X[idx], y[idx]\n        P = softmax(Xb @ W + b)\n        P[np.arange(len(yb)), yb] -= 1\n        dZ = P / len(yb)\n        W -= lr * Xb.T @ dZ\n        b -= lr * dZ.sum(axis=0)\naccuracy = float((np.argmax(X @ W + b, axis=1) == y).mean())\nprint("accuracy", accuracy)\n',
        check: R`assert accuracy >= 0.95, f"Accuracy is {accuracy:.2f}. Inside the loop: Xb, yb = X[idx], y[idx]; dZ as in the last lesson; W -= lr * Xb.T @ dZ; b -= lr * dZ.sum(axis=0)."`,
        hint: 'Reuse the last two lessons: `dZ = (P - onehot) / len(yb)`, `dW = Xb.T @ dZ`, `db = dZ.sum(axis=0)`.' },
      { id: 'n8', kind: 'code', title: 'Adam', xp: 40,
        text: 'Plain gradient descent zig-zags in long narrow valleys. **Adam** keeps a running average of the gradient (`m`, momentum) and of its square (`v`), and divides by `sqrt(v)` so every direction moves at a sensible speed.\n\n`m = b1·m + (1−b1)·g`, `v = b2·v + (1−b2)·g²`, `m̂ = m/(1−b1ᵗ)`, `v̂ = v/(1−b2ᵗ)`, `x −= lr·m̂/(√v̂ + eps)`',
        task: 'Write `adam_step` and use it to find the bottom of a narrow valley at (3, −1).',
        starter: 'import numpy as np\n\ndef grad(p):  # the slope of f(x, y) = (x - 3)² + 50·(y + 1)²\n    return np.array([2 * (p[0] - 3), 100 * (p[1] + 1)])\n\ndef adam_step(p, g, m, v, t, lr=0.1, b1=0.9, b2=0.999, eps=1e-8):\n    return p, m, v\n\np, m, v = np.array([0.0, 0.0]), np.zeros(2), np.zeros(2)\nfor t in range(1, 501):\n    p, m, v = adam_step(p, grad(p), m, v, t)\nprint(p.round(3))\n',
        solution: 'import numpy as np\n\ndef grad(p):\n    return np.array([2 * (p[0] - 3), 100 * (p[1] + 1)])\n\ndef adam_step(p, g, m, v, t, lr=0.1, b1=0.9, b2=0.999, eps=1e-8):\n    m = b1 * m + (1 - b1) * g\n    v = b2 * v + (1 - b2) * g * g\n    mh = m / (1 - b1 ** t)\n    vh = v / (1 - b2 ** t)\n    p = p - lr * mh / (np.sqrt(vh) + eps)\n    return p, m, v\n\np, m, v = np.array([0.0, 0.0]), np.zeros(2), np.zeros(2)\nfor t in range(1, 501):\n    p, m, v = adam_step(p, grad(p), m, v, t)\nprint(p.round(3))\n',
        check: R`assert np.allclose(p, [3, -1], atol=0.05), f"Ended at {p.round(3)}, not near (3, -1)."
p1, m1, v1 = adam_step(np.zeros(2), np.array([1.0, -2.0]), np.zeros(2), np.zeros(2), 1, lr=0.1)
assert np.allclose(p1, [-0.1, 0.1], atol=1e-6), f"The first Adam step should move each number by lr against the sign of its slope; got {p1}."`,
        hint: 'Follow the five formulas in order, then return the new `p`, `m` and `v`.' },
      { id: 'n9', kind: 'code', title: 'Dropout', xp: 30,
        text: 'Big networks memorise. **Dropout** fights this: while training, switch off each neuron with probability `p`, so no neuron can rely on another. Scale the rest by `1/(1−p)` so the average stays the same (**inverted dropout**). When testing, do nothing.',
        task: 'Write `dropout(x, p, rng, training)`.',
        starter: 'import numpy as np\n\ndef dropout(x, p, rng, training=True):\n    return x\n',
        solution: 'import numpy as np\n\ndef dropout(x, p, rng, training=True):\n    if not training or p == 0:\n        return x\n    keep = rng.random(x.shape) >= p\n    return x * keep / (1 - p)\n',
        check: R`rng = np.random.default_rng(0)
x = np.ones((200, 200))
y = dropout(x, 0.3, rng)
assert abs((y == 0).mean() - 0.3) < 0.02, f"About 30% should be switched off; got {(y == 0).mean():.2f}."
assert abs(y.mean() - 1) < 0.03, f"The average should stay about 1 (scale by 1/(1-p)); got {y.mean():.3f}."
assert np.array_equal(dropout(x, 0.3, rng, training=False), x), "When testing (training=False), return x unchanged."`,
        hint: '`keep = rng.random(x.shape) >= p` is True for the neurons you keep.' },
      { id: 'n10', kind: 'code', title: 'A pattern classifier', xp: 50,
        text: 'Time to put it all together: a two-layer network (ReLU, then softmax) that tells three 5×5 pictures apart: **|**, **—** and **\\\\**, with random noise. You write the training step; the data, forward pass and test are ready.',
        task: 'Fill in the backward pass and the four updates. Reach 90% accuracy on pictures the network never saw.',
        starter: 'import numpy as np\nrng = np.random.default_rng(42)\nshapes = [np.zeros((5, 5)) for _ in range(3)]\nshapes[0][:, 2] = 1          # |\nshapes[1][2, :] = 1          # —\nnp.fill_diagonal(shapes[2], 1)   # diagonal\ndef make(n):\n    y = rng.integers(0, 3, n)\n    X = np.array([shapes[k].ravel() for k in y]) + rng.normal(0, 0.5, (n, 25))\n    return X, y\nXtr, ytr = make(600)\nXte, yte = make(200)\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\nW1, b1 = rng.normal(0, 0.3, (25, 16)), np.zeros(16)\nW2, b2 = rng.normal(0, 0.3, (16, 3)), np.zeros(3)\nlr = 0.3\nfor epoch in range(150):\n    Z1 = Xtr @ W1 + b1\n    H = np.maximum(0, Z1)\n    P = softmax(H @ W2 + b2)\n    # backward: dZ2, dW2, db2, dH, dZ1, dW1, db1, then update\n\ndef predict(X):\n    return np.argmax(np.maximum(0, X @ W1 + b1) @ W2 + b2, axis=1)\naccuracy = float((predict(Xte) == yte).mean())\nprint("test accuracy", accuracy)\n',
        solution: 'import numpy as np\nrng = np.random.default_rng(42)\nshapes = [np.zeros((5, 5)) for _ in range(3)]\nshapes[0][:, 2] = 1\nshapes[1][2, :] = 1\nnp.fill_diagonal(shapes[2], 1)\ndef make(n):\n    y = rng.integers(0, 3, n)\n    X = np.array([shapes[k].ravel() for k in y]) + rng.normal(0, 0.5, (n, 25))\n    return X, y\nXtr, ytr = make(600)\nXte, yte = make(200)\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\nW1, b1 = rng.normal(0, 0.3, (25, 16)), np.zeros(16)\nW2, b2 = rng.normal(0, 0.3, (16, 3)), np.zeros(3)\nlr = 0.3\nfor epoch in range(150):\n    Z1 = Xtr @ W1 + b1\n    H = np.maximum(0, Z1)\n    P = softmax(H @ W2 + b2)\n    dZ2 = P.copy()\n    dZ2[np.arange(len(ytr)), ytr] -= 1\n    dZ2 /= len(ytr)\n    dW2, db2 = H.T @ dZ2, dZ2.sum(axis=0)\n    dH = dZ2 @ W2.T\n    dZ1 = dH * (Z1 > 0)\n    dW1, db1 = Xtr.T @ dZ1, dZ1.sum(axis=0)\n    W1 -= lr * dW1\n    b1 -= lr * db1\n    W2 -= lr * dW2\n    b2 -= lr * db2\n\ndef predict(X):\n    return np.argmax(np.maximum(0, X @ W1 + b1) @ W2 + b2, axis=1)\naccuracy = float((predict(Xte) == yte).mean())\nprint("test accuracy", accuracy)\n',
        check: R`assert accuracy >= 0.9, f"Test accuracy is {accuracy:.2f}. Backward: dZ2 = (P - onehot)/N; dW2 = H.T @ dZ2; dH = dZ2 @ W2.T; dZ1 = dH * (Z1 > 0); dW1 = Xtr.T @ dZ1. Then step every weight."`,
        hint: 'ReLU\'s slope is 1 where `Z1 > 0` and 0 elsewhere, so `dZ1 = dH * (Z1 > 0)`.' },
      { id: 'n11', kind: 'code', title: 'Convolution', xp: 40,
        text: 'Pictures have structure: nearby pixels belong together. A **convolution** slides a small **kernel** over the image and takes a weighted sum at each place. A kernel like `[[-1, 1]]` lights up where brightness changes: an edge detector. CNNs learn their kernels.',
        task: 'Write `conv2d(img, k)` with no padding ("valid"): the output is `(H − kh + 1) × (W − kw + 1)`.',
        starter: 'import numpy as np\n\ndef conv2d(img, k):\n    return img\n\nimg = np.array([[0, 0, 1, 1],\n                [0, 0, 1, 1],\n                [0, 0, 1, 1]], float)\nprint(conv2d(img, np.array([[-1.0, 1.0]])))\n',
        solution: 'import numpy as np\n\ndef conv2d(img, k):\n    kh, kw = k.shape\n    H, W = img.shape\n    out = np.zeros((H - kh + 1, W - kw + 1))\n    for r in range(out.shape[0]):\n        for c in range(out.shape[1]):\n            out[r, c] = (img[r:r + kh, c:c + kw] * k).sum()\n    return out\n\nimg = np.array([[0, 0, 1, 1],\n                [0, 0, 1, 1],\n                [0, 0, 1, 1]], float)\nprint(conv2d(img, np.array([[-1.0, 1.0]])))\n',
        check: R`img = np.array([[0, 0, 1, 1], [0, 0, 1, 1], [0, 0, 1, 1]], float)
o = conv2d(img, np.array([[-1.0, 1.0]]))
assert o.shape == (3, 3), f"The output should be 3 × 3, got {o.shape}."
assert np.allclose(o, [[0, 1, 0]] * 3), f"The edge is between columns 1 and 2; got {o.tolist()}."
a = np.arange(16.0).reshape(4, 4)
assert np.allclose(conv2d(a, np.ones((2, 2))), [[10, 14, 18], [26, 30, 34], [42, 46, 50]]), "A 2 × 2 kernel of ones should add up each 2 × 2 block."`,
        hint: 'For each output position, take the patch `img[r:r+kh, c:c+kw]`, multiply by `k` and sum.' },
      { id: 'n12', kind: 'code', title: 'Attention', xp: 50,
        text: '**Attention** is the heart of transformers like the ones behind chatbots. Each word asks a question (**query**), every word offers a label (**key**) and some content (**value**). A word takes a weighted mix of all values, weighted by how well its query matches each key:\n\n`Attention(Q, K, V) = softmax(Q Kᵀ / √d) V`',
        task: 'Write `attention(Q, K, V)` and return both the output and the weights.',
        starter: 'import numpy as np\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\ndef attention(Q, K, V):\n    weights = np.zeros((len(Q), len(K)))\n    return weights @ V, weights\n',
        solution: 'import numpy as np\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n\ndef attention(Q, K, V):\n    d = Q.shape[1]\n    weights = softmax(Q @ K.T / np.sqrt(d))\n    return weights @ V, weights\n',
        check: R`rng = np.random.default_rng(1)
Q, K, V = rng.normal(size=(3, 4)), rng.normal(size=(5, 4)), rng.normal(size=(5, 2))
out, w = attention(Q, K, V)
assert w.shape == (3, 5) and out.shape == (3, 2), f"Shapes: weights should be 3 × 5 and output 3 × 2; got {w.shape} and {out.shape}."
assert np.allclose(w.sum(axis=1), 1), "Each row of weights should add up to 1 (softmax)."
s = Q @ K.T / 2.0
e = np.exp(s - s.max(axis=1, keepdims=True)); ref = e / e.sum(axis=1, keepdims=True)
assert np.allclose(w, ref), "Divide Q @ K.T by the square root of the key size (here √4 = 2) before softmax."
Kc = np.array([[10.0, 0], [0, 10.0]]); out2, w2 = attention(np.array([[10.0, 0]]), Kc, np.array([[1.0], [2.0]]))
assert w2[0, 0] > 0.99, "A query that matches the first key strongly should attend almost only to it."`,
        hint: '`softmax(Q @ K.T / np.sqrt(Q.shape[1]))` gives the weights; multiply them by `V`.' },
      { id: 'n13', kind: 'quiz', title: 'Why ReLU?', xp: 15,
        text: 'Deep networks with sigmoid in every layer learn very slowly in their first layers. Why does ReLU help?',
        choices: ['ReLU uses less memory', 'Sigmoid\'s slope is at most 0.25, so gradients shrink layer after layer; ReLU\'s slope is 1 for positive inputs', 'ReLU outputs probabilities', 'Sigmoid cannot be used with numpy'], answer: 1,
        explain: 'Backpropagation multiplies one slope per layer. Many factors below 0.25 make the gradient vanish. ReLU passes gradients through unchanged where it is active.' },
      { id: 'n14', kind: 'quiz', title: 'What attention does', xp: 15,
        text: 'In "The animal didn\'t cross the street because **it** was tired", what lets a transformer link **it** to **animal**?',
        choices: ['Convolution over neighbouring words only', 'Attention: the query for "it" matches the key for "animal", so "it" mixes in animal\'s value', 'Dropout', 'A bigger learning rate'], answer: 1,
        explain: 'Attention lets every word look at every other word, however far apart, and take what it needs.' },
    ],
  },
];

export const BADGES = [
  { id: 'first', name: 'First bite', how: 'Finish your first lesson', icon: '🍪' },
  { id: 'streak3', name: 'On a roll', how: 'Learn 3 days in a row', icon: '🔥' },
  { id: 'streak7', name: 'Week warrior', how: 'Learn 7 days in a row', icon: '🏆' },
  { id: 'firsttry', name: 'Bullseye', how: 'Solve 5 coding lessons on the first try', icon: '🎯' },
  { id: 'debugger', name: 'Bug squasher', how: 'Solve a lesson after a failed try', icon: '🐞' },
  { id: 'corgi', name: 'Pip’s best friend', how: 'Finish Corgi Quest', icon: '🐶' },
  { id: 'python', name: 'Pythonista', how: 'Finish Python Basics', icon: '🐍' },
  { id: 'dsa', name: 'Algorithm ace', how: 'Finish Data Structures & Algorithms', icon: '🧩' },
  { id: 'ai', name: 'AI builder', how: 'Finish AI from Scratch', icon: '🤖' },
  { id: 'dl', name: 'Deep diver', how: 'Finish Deep Learning', icon: '🧠' },
];
export const LEVELS = ['Puppy', 'Explorer', 'Builder', 'Coder', 'Hacker', 'Engineer', 'Wizard', 'Legend'];
export { GRID_CHECK };

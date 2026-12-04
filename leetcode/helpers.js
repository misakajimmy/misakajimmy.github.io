/** Runtime helpers for LeetCode playground tests (list / tree / grid / ops). */

export class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}

export class TreeNode {
  constructor(val = 0, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

/** Node with random pointer (problem 138). */
export class Node {
  constructor(val = 0, next = null, random = null) {
    this.val = val;
    this.next = next;
    this.random = random;
  }
}

let sharedIntersectB = null;

export function createLinkedList(values = []) {
  const dummy = new ListNode(0);
  let cur = dummy;
  for (const v of values) {
    cur.next = new ListNode(v);
    cur = cur.next;
  }
  return dummy.next;
}

export function linkedListToArray(head) {
  const out = [];
  const seen = new Set();
  let cur = head;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    out.push(cur.val);
    cur = cur.next;
  }
  return out;
}

export function createCycleLinkedList(values = [], pos = -1) {
  const nodes = values.map((v) => new ListNode(v));
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].next = nodes[i + 1];
  if (nodes.length && pos >= 0 && pos < nodes.length) {
    nodes[nodes.length - 1].next = nodes[pos];
  }
  return nodes[0] || null;
}

export function createRandomLinkedList(pairs = []) {
  const nodes = pairs.map(([val]) => new Node(val));
  for (let i = 0; i < nodes.length; i++) {
    if (i + 1 < nodes.length) nodes[i].next = nodes[i + 1];
    const idx = pairs[i][1];
    nodes[i].random = idx >= 0 && idx < nodes.length ? nodes[idx] : null;
  }
  return nodes[0] || null;
}

export function randomLinkedListToArray(head) {
  const nodes = [];
  const idx = new Map();
  let cur = head;
  while (cur && !idx.has(cur)) {
    idx.set(cur, nodes.length);
    nodes.push(cur);
    cur = cur.next;
  }
  return nodes.map((n) => [n.val, n.random == null ? -1 : idx.get(n.random) ?? -1]);
}

/**
 * Build intersecting lists A/B from LeetCode skip encoding.
 * Returns headA and stores headB in sharedIntersectB for a following "intersectB:" arg.
 */
export function createIntersectLists(listA, listB, skipA, skipB) {
  const nodesA = listA.map((v) => new ListNode(v));
  for (let i = 0; i < nodesA.length - 1; i++) nodesA[i].next = nodesA[i + 1];

  const prefix = listB.slice(0, skipB).map((v) => new ListNode(v));
  for (let i = 0; i < prefix.length - 1; i++) prefix[i].next = prefix[i + 1];
  const join = skipA < nodesA.length ? nodesA[skipA] : null;
  if (prefix.length) prefix[prefix.length - 1].next = join;
  sharedIntersectB = prefix.length ? prefix[0] : join;

  return nodesA[0] || null;
}

export function createBinaryTree(values = []) {
  if (!values.length || values[0] == null) return null;
  const root = new TreeNode(values[0]);
  const q = [root];
  let i = 1;
  while (q.length && i < values.length) {
    const node = q.shift();
    if (i < values.length && values[i] != null) {
      node.left = new TreeNode(values[i]);
      q.push(node.left);
    }
    i += 1;
    if (i < values.length && values[i] != null) {
      node.right = new TreeNode(values[i]);
      q.push(node.right);
    }
    i += 1;
  }
  return root;
}

export function binaryTreeToArray(root) {
  if (!root) return [];
  const out = [];
  const q = [root];
  while (q.length) {
    const cur = q.shift();
    if (cur == null) {
      out.push(null);
      continue;
    }
    out.push(cur.val);
    q.push(cur.left);
    q.push(cur.right);
  }
  while (out.length && out[out.length - 1] == null) out.pop();
  return out;
}

function isListLike(v) {
  return (
    v instanceof ListNode ||
    (v &&
      typeof v === "object" &&
      "val" in v &&
      "next" in v &&
      !("left" in v) &&
      !("random" in v))
  );
}

function isRandomNode(v) {
  return v instanceof Node || (v && typeof v === "object" && "val" in v && "next" in v && "random" in v);
}

function isTreeLike(v) {
  return (
    v instanceof TreeNode ||
    (v && typeof v === "object" && "val" in v && "left" in v && "right" in v)
  );
}

/** Decode a Hot100 / LeetCode core-mode arg marker into a runtime value. */
export function buildValue(v) {
  if (typeof v === "string") {
    if (v.startsWith("list:")) return createLinkedList(JSON.parse(v.slice(5)));
    if (v.startsWith("tree:")) return createBinaryTree(JSON.parse(v.slice(5)));
    if (v.startsWith("cycleList:")) {
      const [arr, pos] = JSON.parse(v.slice("cycleList:".length));
      return createCycleLinkedList(arr, pos);
    }
    if (v.startsWith("randomList:")) {
      return createRandomLinkedList(JSON.parse(v.slice("randomList:".length)));
    }
    if (v.startsWith("intersectList:")) {
      const [la, lb, sa, sb] = JSON.parse(v.slice("intersectList:".length));
      return createIntersectLists(la, lb, sa, sb);
    }
    if (v === "intersectB:" || v.startsWith("intersectB:")) return sharedIntersectB;
    if (v.startsWith("grid:")) {
      return JSON.parse(v.slice(5)).map((row) => [...row]);
    }
  }
  if (Array.isArray(v)) return v.map(buildValue);
  return v;
}

/** Serialize runtime values (nodes / trees) back to JSON-comparable data. */
export function serializeValue(v) {
  if (v == null) return null;
  if (isRandomNode(v)) return randomLinkedListToArray(v);
  if (isListLike(v)) return linkedListToArray(v);
  if (isTreeLike(v)) return binaryTreeToArray(v);
  if (Array.isArray(v)) return v.map(serializeValue);
  return v;
}

/** Normalize an expected marker or runtime value for deep equality. */
export function normalizeExpected(expected) {
  if (typeof expected === "string" && /^(list|tree|cycleList|randomList|grid):/.test(expected)) {
    return serializeValue(buildValue(expected));
  }
  return expected;
}

/** Deep-sort for order-insensitive multi-result problems. */
export function sortDeep(v) {
  if (!Array.isArray(v)) return v;
  const items = v.map(sortDeep);
  if (items.every((x) => typeof x !== "object" || x == null)) {
    return [...items].sort((a, b) => {
      const sa = JSON.stringify(a);
      const sb = JSON.stringify(b);
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
  }
  if (items.every((x) => Array.isArray(x))) {
    return [...items]
      .map((row) => sortDeep(row))
      .sort((a, b) => {
        const sa = JSON.stringify(a);
        const sb = JSON.stringify(b);
        return sa < sb ? -1 : sa > sb ? 1 : 0;
      });
  }
  return items;
}

export function previewValue(v) {
  try {
    return JSON.stringify(serializeValue(v), null, 0);
  } catch {
    return String(v);
  }
}

function valuesMatch(left, right, { unordered = false, close = false } = {}) {
  let a = left;
  let b = right;
  if (unordered) {
    a = sortDeep(a);
    b = sortDeep(b);
  }
  if (close && typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) < 1e-5;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

export function assertEqual(got, expected, { unordered = false, close = false } = {}) {
  let left = serializeValue(got);
  let right = normalizeExpected(expected);
  if (unordered) {
    left = sortDeep(left);
    right = sortDeep(right);
  }
  if (close && typeof left === "number" && typeof right === "number") {
    expect(left).toBeCloseTo(right, 5);
    return;
  }
  expect(left).toEqual(right);
}

function logRunResult(label, payload) {
  const { input, output, expected, ok } = payload;
  const mark = ok ? "✓" : "✗";
  // Visible in LiveCodes Console while Tests panel shows pass/fail.
  console.log(
    `${mark} ${label}\n  输入: ${input}\n  输出: ${output}\n  预期: ${expected}`
  );
}

/**
 * Run a normal function case: build args → call → log 输入/输出/预期 → assert.
 */
export function runFunctionCase(label, fn, rawArgs, expected, opts = {}) {
  const args = (rawArgs || []).map(buildValue);
  const got = fn(...args);
  const output = serializeValue(got);
  const expectNorm = normalizeExpected(expected);
  const ok = valuesMatch(output, expectNorm, opts);
  logRunResult(label, {
    input: previewValue(rawArgs),
    output: previewValue(output),
    expected: previewValue(expectNorm),
    ok,
  });
  assertEqual(got, expected, opts);
  return got;
}

/**
 * In-place mutate case: call fn(...args), then compare args[mutates] to expected.
 */
export function runMutateCase(label, fn, rawArgs, expected, mutates = 0, opts = {}) {
  const args = (rawArgs || []).map(buildValue);
  fn(...args);
  const got = args[mutates];
  const output = serializeValue(got);
  const expectNorm = normalizeExpected(expected);
  const ok = valuesMatch(output, expectNorm, opts);
  logRunResult(label, {
    input: previewValue(rawArgs),
    output: previewValue(output),
    expected: previewValue(expectNorm),
    ok,
  });
  assertEqual(got, expected, opts);
  return got;
}

/**
 * Class / design problem: replay ops and log the full result vector.
 */
export function runOpsCase(label, ClassRef, className, c) {
  let obj = null;
  const got = [];
  for (let j = 0; j < c.ops.length; j++) {
    const op = c.ops[j];
    const args = c.args[j] || [];
    if (op === className) {
      obj = new ClassRef(...args);
      got.push(null);
    } else {
      const ret = obj[op](...args);
      got.push(ret === undefined ? null : ret);
    }
  }

  const expected = c.expected || [];
  let ok = true;
  for (let k = 0; k < expected.length; k++) {
    const exp = expected[k];
    if (typeof exp === "number" && !Number.isInteger(exp)) {
      if (!valuesMatch(got[k], exp, { close: true })) ok = false;
    } else if (JSON.stringify(got[k]) !== JSON.stringify(exp)) {
      ok = false;
    }
  }

  logRunResult(label, {
    input: previewValue({ ops: c.ops, args: c.args }),
    output: previewValue(got),
    expected: previewValue(expected),
    ok,
  });

  expected.forEach((exp, k) => {
    if (typeof exp === "number" && !Number.isInteger(exp)) {
      assertEqual(got[k], exp, { close: true });
    } else {
      expect(got[k]).toEqual(exp);
    }
  });
  return got;
}

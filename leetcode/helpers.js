/** Runtime helpers injected into user script scope via tests/starter when needed. */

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
  let cur = head;
  while (cur) {
    out.push(cur.val);
    cur = cur.next;
  }
  return out;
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

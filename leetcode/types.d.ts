/** Shared LeetCode helper types for Monaco IntelliSense. */

declare class ListNode {
  val: number;
  next: ListNode | null;
  constructor(val?: number, next?: ListNode | null);
}

declare class TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
  constructor(val?: number, left?: TreeNode | null, right?: TreeNode | null);
}

/** Build a singly linked list from an array. */
declare function createLinkedList(values: number[]): ListNode | null;

/** Serialize a singly linked list to an array. */
declare function linkedListToArray(head: ListNode | null): number[];

/** Build a binary tree from level-order array (`null` for empty children). */
declare function createBinaryTree(values: Array<number | null>): TreeNode | null;

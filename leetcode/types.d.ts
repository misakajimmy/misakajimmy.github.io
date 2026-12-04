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

declare class Node {
  val: number;
  next: Node | null;
  random: Node | null;
  constructor(val?: number, next?: Node | null, random?: Node | null);
}

declare function createLinkedList(values: number[]): ListNode | null;
declare function linkedListToArray(head: ListNode | null): number[];
declare function createCycleLinkedList(values: number[], pos?: number): ListNode | null;
declare function createRandomLinkedList(pairs: Array<[number, number]>): Node | null;
declare function randomLinkedListToArray(head: Node | null): Array<[number, number]>;
declare function createIntersectLists(
  listA: number[],
  listB: number[],
  skipA: number,
  skipB: number
): ListNode | null;
declare function createBinaryTree(values: Array<number | null>): TreeNode | null;
declare function binaryTreeToArray(root: TreeNode | null): Array<number | null>;
declare function buildValue(v: unknown): unknown;
declare function serializeValue(v: unknown): unknown;
declare function normalizeExpected(expected: unknown): unknown;
declare function sortDeep(v: unknown): unknown;
declare function previewValue(v: unknown): string;
declare function assertEqual(
  got: unknown,
  expected: unknown,
  opts?: { unordered?: boolean; close?: boolean }
): void;
declare function runFunctionCase(
  label: string,
  fn: (...args: unknown[]) => unknown,
  rawArgs: unknown[],
  expected: unknown,
  opts?: { unordered?: boolean; close?: boolean }
): unknown;
declare function runMutateCase(
  label: string,
  fn: (...args: unknown[]) => unknown,
  rawArgs: unknown[],
  expected: unknown,
  mutates?: number,
  opts?: { unordered?: boolean; close?: boolean }
): unknown;
declare function runOpsCase(
  label: string,
  ClassRef: new (...args: unknown[]) => Record<string, Function>,
  className: string,
  c: { ops: string[]; args: unknown[][]; expected: unknown[] }
): unknown[];

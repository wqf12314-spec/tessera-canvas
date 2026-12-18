import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wrapLine } from './wrapLine.ts'

const ten = () => 10

test('每字 10、最宽 25 → 两个字一行', () => {
  assert.deepEqual(wrapLine('abcde', 25, ten), ['ab', 'cd', 'e'])
})
test('正好放满不换行', () => {
  assert.deepEqual(wrapLine('abc', 30, ten), ['abc'])
})
test('空字符串也有一行；一个字比整行宽也得放', () => {
  assert.deepEqual(wrapLine('', 30, ten), [''])
  assert.deepEqual(wrapLine('ab', 5, ten), ['a', 'b'])
})

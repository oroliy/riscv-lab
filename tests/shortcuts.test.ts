import assert from 'node:assert/strict'
import test from 'node:test'
import { parseProgram, simulate } from '../src/cpu.ts'
import { assemble, decode } from '../src/isa.ts'
import {
  type Edit,
  atEnd,
  insertTemplate,
  insertOperand,
  operandOptions,
  targetOperand,
  template,
  templates,
} from '../src/shortcuts.ts'

const selected = ({ text, start, end }: Edit) => text.slice(start, end)

test('every shortcut is a runnable, encodable single instruction', () => {
  const keys = new Set(Object.values(templates).flatMap((s) => s.split(' ')))
  assert.equal(keys.size, 55)
  for (const key of keys) {
    const line = template(key)
    const program = parseProgram(line)
    assert.equal(program.length, 1, key)
    assert.equal(simulate(program).frames.at(-1)?.completed, 1, key)
    assert.equal(decode(assemble(line).word).word, program[0].word, key)
  }
})

test('program templates respect lines, selections, comments, indentation and trailing newlines', () => {
  const add = (text: string, start: number, end = start) =>
    insertTemplate({ text, start, end }, 'LI x1, 1', true)
  assert.equal(add('', 0).text, 'LI x1, 1')
  assert.equal(add('\nNOP', 0).text, 'LI x1, 1\nNOP')
  assert.equal(add('NOP\n', 4).text, 'NOP\nLI x1, 1')
  assert.equal(add('NOP\n  \nRET', 5).text, 'NOP\n  LI x1, 1\nRET')
  assert.equal(add('  NOP # 注释\nRET', 3).text, '  NOP # 注释\n  LI x1, 1\nRET')
  assert.equal(add('NOP\nRET', 0, 4).text, 'LI x1, 1\nRET')
  assert.equal(add('NOP\nRET\nNOP', 0, 7).text, 'LI x1, 1\nNOP')
  const first = add('NOP\nRET', 1)
  assert.equal(selected(first), 'x1')
  const more = insertTemplate(first, 'NOP', true)
  assert.equal(more.text, 'NOP\nLI x1, 1\nNOP\nRET')
  assert.equal(selected(more), '')
  assert.equal(insertTemplate(first, 'MV x1, x2', false).text, 'MV x1, x2')
})

test('operand shortcuts retain address syntax and labels, and advance across registers', () => {
  const source = 'loop: LW a0, 8(sp) # x0, 10\nBNE a0, x0, loop'
  const initial = { text: source, start: 9, end: 11 }
  assert.deepEqual(
    operandOptions(initial, true).map((range) => selected({ text: source, ...range })),
    ['a0', 'sp'],
  )
  assert.equal(selected(targetOperand(initial, false)), '8')
  const rd = insertOperand(initial, 'x20')
  assert.equal(selected(rd), 'sp')
  const base = insertOperand(rd, 'zero')
  assert.equal(insertOperand(base, '-16').text, 'loop: LW x20, -16(zero) # x0, 10\nBNE a0, x0, loop')
  assert.equal(insertOperand(atEnd('SW x4, 4(x8)'), 'x3').text, 'SW x4, 4(x3)')
  assert.equal(insertOperand(atEnd('SW x4, 4(x8)'), '-8').text, 'SW x4, -8(x8)')
  assert.equal(insertOperand(atEnd('ADD'), 'x1').text, 'ADD x1')
  assert.equal(insertOperand(atEnd('ADD x1, '), 'x2').text, 'ADD x1, x2')
  assert.equal(insertOperand({ text: 'addi a0,zero,-0x20', start: 14, end: 14 }, '1').text, 'addi a0,zero,1')
})

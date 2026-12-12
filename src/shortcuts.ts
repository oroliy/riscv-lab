import { abi, defs, example } from './isa.ts'
import { fpAbi } from './operands.ts'

// Keep the examples in sync with the instruction reference. The overrides
// cover aliases and the examples previously offered by the converter.
export const templates = {
  常用: 'ADD ADDI SUB MUL LW SW BEQ BNE JAL LI MV NOP',
  运算: 'AND OR XOR ANDI ORI XORI SLLI SRLI SRAI SLT DIV REM',
  访存: 'LB LBU LH LHU LW SB SH SW LUI AUIPC LR.W SC.W',
  跳转: 'BEQ BNE BLT BGE BLTU BGEU BEQZ BNEZ J JAL JALR RET',
  扩展: 'C.ADDI C.LW AMOADD.W BSETI FADD.S FADD.D FMADD.S VSETIVLI VLE32.V VADD.VV CSRRS RDCYCLE',
}
const custom: Record<string, string> = {
  LI: 'LI x1, 1',
  MV: 'MV x1, x2',
  NOP: 'NOP',
  RET: 'RET',
  J: 'J 8',
  BEQZ: 'BEQZ x1, 8',
  BNEZ: 'BNEZ x1, 8',
  LW: 'LW a0, 8(sp)',
  'VADD.VV': 'VADD.VV v1, v2, v3',
  CSRRS: 'CSRRS a0, cycle, x0',
}
export const template = (name: string) => custom[name] ?? example(defs[name])

export interface Edit {
  text: string
  start: number
  end: number
}
export const atEnd = (text: string): Edit => ({ text, start: text.length, end: text.length })
const lineStart = (text: string, pos: number) => text.slice(0, pos).lastIndexOf('\n') + 1
function lineEnd(text: string, pos: number) {
  const index = text.indexOf('\n', pos)
  return index < 0 ? text.length : index
}
// Treat the displacement and base register in 8(sp) as separate editable
// operands. Never walk into the next instruction, a label, or a comment.
function operands(text: string, pos: number) {
  const offset = lineStart(text, pos)
  const line = text.slice(offset, lineEnd(text, pos)).split(/#|;|\/\//, 1)[0]
  const prefix = line.match(/^\s*(?:[\w.$]+:\s*)?[\w.]+\s+/)?.[0]
  if (!prefix) return []
  return Array.from(line.slice(prefix.length).matchAll(/[^,()\s]+/g), (m) => {
    const start = offset + prefix.length + m.index
    return { start, end: start + m[0].length }
  })
}

export function insertTemplate({ text, start, end }: Edit, instruction: string, multiline: boolean): Edit {
  let offset = 0
  if (!multiline) text = instruction
  else {
    const first = lineStart(text, start)
    // A selection made with Shift+Down may also include the final newline.
    const last = lineEnd(text, end > start && text[end - 1] === '\n' ? end - 1 : end)
    const complete = !text.slice(first, start).trim() && !text.slice(end, last).trim()
    const indent = text.slice(first, last).match(/^[ \t]*/)?.[0] ?? ''
    const before = complete ? text.slice(0, first) : text.slice(0, last) + '\n'
    offset = before.length + indent.length
    text = before + indent + instruction + text.slice(last)
  }
  const caret = offset + instruction.length
  return { text, ...(operands(text, offset)[0] ?? { start: caret, end: caret }) }
}

const aliases = new Set([...abi, ...fpAbi, 'fp'])
const isRegister = (s: string) => /^[xfv]\d+$/i.test(s) || aliases.has(s.toLowerCase())

export function operandOptions(edit: Edit, registers: boolean) {
  return operands(edit.text, edit.start).filter(({ start, end }) => {
    const word = edit.text.slice(start, end)
    return registers ? isRegister(word) : /^[+-]?(?:0x[0-9a-f]+|0b[01]+|\d+)$/i.test(word)
  })
}

// Only move an existing operand selection. A free caret after a comma or
// inside an unfinished instruction is still an insertion point.
export function targetOperand(edit: Edit, registers: boolean) {
  const { text, start, end } = edit
  // At the end of an address, keep edits inside the parentheses.
  const position = start === end && text[start - 1] === ')' ? start - 1 : start
  const current = operands(text, start).find(
    (op) => op.start <= position && (start === end ? position : end) <= op.end,
  )
  if (!current || (start !== end && (current.start !== start || current.end !== end))) return edit
  const choices = operandOptions(edit, registers)
  const target = choices.find((op) => op.start >= current.start) ?? choices[0] ?? current
  return { text, ...target }
}

export function insertOperand(edit: Edit, token: string): Edit {
  const registers = isRegister(token)
  const { text, start, end } = targetOperand(edit, registers)
  if (start === end && /[\w.]$/.test(text.slice(0, start))) token = ' ' + token
  const next = text.slice(0, start) + token + text.slice(end)
  const caret = start + token.length
  const result = { text: next, start: caret, end: caret }
  const following = operandOptions(result, registers).find((op) => op.start > caret)
  return following ? { ...result, ...following } : result
}

// RV32C and Zcb. Each array lists instruction bit positions from the most
// significant bit of an operand to its least significant encoded bit.
import type { Def, Inst, assemble } from '../isa.ts'
import { address, bankReg, immediate, register } from '../operands.ts'

type Reg = { at: number; short?: boolean; float?: boolean; nonzero?: boolean }
type Imm = { bits: number[]; shift: number; signed: boolean; nz: boolean }
type Rule = { fixed: number; mask: number; regs: Reg[]; imm?: Imm; expand: string }
const reg = (at: number, short = false, float = false, nonzero = false): Reg => ({
  at,
  short,
  float,
  nonzero,
})
const r = reg(7, false, false, true),
  s = reg(2, false, false, true),
  p = reg(7, true),
  q = reg(2, true)
const imm = (bits: number[], shift = 0, signed = false, nz = false): Imm => ({ bits, shift, signed, nz })
const ci = imm([12, 6, 5, 4, 3, 2], 0, true)
const cj = imm([12, 8, 10, 9, 6, 7, 2, 11, 5, 4, 3], 1, true)
const cb = imm([12, 6, 5, 2, 11, 10, 4, 3], 1, true)
const sh = imm([6, 5, 4, 3, 2], 0, false, true)
const rules = new Map<string, Rule>()
export const compressed: Def[] = []
function add(
  name: string,
  fixed: number,
  form: string,
  title: string,
  expand: string,
  regs: Reg[],
  im?: Imm,
  ext = 'C',
) {
  name = 'C.' + name
  let mask = 0xffff
  for (const r of regs) mask &= ~((r.short ? 7 : 31) << r.at)
  for (const pos of im?.bits || []) mask &= ~(1 << pos)
  const detail =
    '16 位压缩指令，' +
    (form.includes('′') ? '带 ′ 的寄存器编号限于 8 到 15。' : '可与 32 位指令混排。') +
    (im
      ? '立即数为 ' +
        (im.bits.length + im.shift) +
        ' 位' +
        (im.signed ? '有' : '无') +
        '符号值' +
        (im.nz ? '，不能为 0' : '') +
        (im.shift ? '，步长为 ' + (1 << im.shift) : '') +
        '。'
      : '')
  const sample = form
    .replace(
      /(rd|rs1|rs2|fd|fs2)′?/g,
      (x) => (x[0] === 'f' ? 'f' : 'x') + (x.startsWith('rs1') ? '9' : x.includes('2') ? '10' : '8'),
    )
    .replace('imm', name === 'C.ADDI16SP' ? '16' : ext === 'Zcb' ? '2' : im?.shift ? '8' : '1')
    .replace('offset', '8')
    .replace('shamt', '2')
  const op = expand
    .replaceAll('$0', regs[0]?.float ? (form.startsWith('fs') ? 'fs2' : 'fd') : form.split(',')[0])
    .replaceAll('$1', form.includes('(') ? 'rs1' : 'rs2')
    .replaceAll('$i', form.includes('offset') ? 'offset' : form.includes('shamt') ? 'shamt' : 'imm')
  compressed.push({
    name,
    ext,
    title,
    form,
    op,
    detail,
    opcode: fixed & 3,
    fmt: 'C',
    group: '压缩',
    sample: (name + ' ' + sample).trim(),
  })
  rules.set(name, { mask, fixed, regs, imm: im, expand })
}
add('NOP', 1, '', '空操作', 'ADDI x0, x0, 0', [])
add('ADDI', 1, 'rd, imm', '立即数加法', 'ADDI $0, $0, $i', [r], { ...ci, nz: true })
add('LI', 0x4001, 'rd, imm', '加载立即数', 'ADDI $0, x0, $i', [r], ci)
add(
  'ADDI16SP',
  0x6101,
  'sp, imm',
  '调整栈指针',
  'ADDI sp, sp, $i',
  [],
  imm([12, 4, 3, 5, 2, 6], 4, true, true),
)
add(
  'ADDI4SPN',
  0,
  'rd′, sp, imm',
  '生成栈内地址',
  'ADDI $0, sp, $i',
  [q],
  imm([10, 9, 8, 7, 12, 11, 5, 6], 2, false, true),
)
add('LUI', 0x6001, 'rd, imm', '加载高位立即数', 'LUI $0, $i', [r], { ...ci, nz: true })
add('SLLI', 2, 'rd, shamt', '逻辑左移', 'SLLI $0, $0, $i', [r], sh)
add('SRLI', 0x8001, 'rd′, shamt', '逻辑右移', 'SRLI $0, $0, $i', [p], sh)
add('SRAI', 0x8401, 'rd′, shamt', '算术右移', 'SRAI $0, $0, $i', [p], sh)
add('ANDI', 0x8801, 'rd′, imm', '立即数按位与', 'ANDI $0, $0, $i', [p], ci)
for (const [i, name] of ['SUB', 'XOR', 'OR', 'AND'].entries())
  add(
    name,
    0x8c01 + (i << 5),
    'rd′, rs2′',
    ['减法', '按位异或', '按位或', '按位与'][i],
    name + ' $0, $0, $1',
    [p, q],
  )
add('EBREAK', 0x9002, '', '断点', 'EBREAK', [])
add('JR', 0x8002, 'rs1', '寄存器跳转', 'JALR x0, 0($0)', [r])
add('JALR', 0x9002, 'rs1', '寄存器跳转并链接', 'JALR x1, 0($0)', [r])
add('MV', 0x8002, 'rd, rs2', '复制寄存器', 'ADD $0, x0, $1', [r, s])
add('ADD', 0x9002, 'rd, rs2', '寄存器加法', 'ADD $0, $0, $1', [r, s])
add('J', 0xa001, 'offset', '无条件跳转', 'JAL x0, $i', [], cj)
add('JAL', 0x2001, 'offset', '跳转并链接', 'JAL x1, $i', [], cj)
add('BEQZ', 0xc001, 'rs1′, offset', '等于零分支', 'BEQ $0, x0, $i', [p], cb)
add('BNEZ', 0xe001, 'rs1′, offset', '非零分支', 'BNE $0, x0, $i', [p], cb)
for (const [i, load] of ['FLD', 'LW', 'FLW'].entries()) {
  const flt = i !== 1,
    wide = i === 0,
    base = (i + 1) << 13
  for (const store of [false, true]) {
    const name = store ? load.replace('L', 'S') : load
    const key = (flt ? 'f' : 'r') + (store ? 's2' : 'd')
    const title = (store ? '存储' : '加载') + ['双精度浮点数', '字', '单精度浮点数'][i]
    const fixed = base | (store ? 0x8000 : 0)
    add(
      name,
      fixed,
      key + '′, imm(rs1′)',
      title,
      name + ' $0, $i($1)',
      [reg(2, true, flt), p],
      wide ? imm([6, 5, 12, 11, 10], 3) : imm([5, 12, 11, 10, 6], 2),
    )
    const stack = store
      ? wide
        ? imm([9, 8, 7, 12, 11, 10], 3)
        : imm([8, 7, 12, 11, 10, 9], 2)
      : wide
        ? imm([4, 3, 2, 12, 6, 5], 3)
        : imm([3, 2, 12, 6, 5, 4], 2)
    add(
      name + 'SP',
      fixed + 2,
      key + ', imm(sp)',
      '栈上' + title,
      name + ' $0, $i(sp)',
      [reg(store ? 2 : 7, false, flt, !store && !flt)],
      stack,
    )
  }
}
for (const [name, value, title] of [
  ['LBU', 0, '加载无符号字节'],
  ['LHU', 0x400, '加载无符号半字'],
  ['LH', 0x440, '加载半字'],
  ['SB', 0x800, '存储字节'],
  ['SH', 0xc00, '存储半字'],
] as const) {
  add(
    name,
    0x8000 + value,
    (name[0] === 'L' ? 'rd' : 'rs2') + '′, imm(rs1′)',
    title,
    name + ' $0, $i($1)',
    [q, p],
    name.includes('B') ? imm([5, 6]) : imm([5], 1),
    'Zcb',
  )
}
for (const [i, name] of ['ZEXT.B', 'SEXT.B', 'ZEXT.H', 'SEXT.H', '', 'NOT'].entries())
  if (name) {
    const op = i === 0 ? 'ANDI $0, $0, 255' : i === 5 ? 'XORI $0, $0, -1' : name + ' $0, $0'
    add(
      name,
      0x9c61 + (i << 2),
      'rd′',
      ['字节零扩展', '字节符号扩展', '半字零扩展', '半字符号扩展', '', '按位取反'][i],
      op,
      [p],
      undefined,
      'Zcb',
    )
  }
add('MUL', 0x9c41, 'rd′, rs2′', '寄存器乘法', 'MUL $0, $0, $1', [p, q], undefined, 'Zcb')

type Assemble = typeof assemble
function finish(d: Def, rs: string[], value: number, word: number, text: string, asm: Assemble): Inst {
  const expanded = asm(
    rules.get(d.name)!.expand.replaceAll('$0', rs[0]).replaceAll('$1', rs[1]).replaceAll('$i', String(value)),
  )
  return { ...expanded, d, word, text, expanded }
}
export function packC(d: Def, input: string[], pc: number, labels: Map<string, number>, asm: Assemble) {
  const { regs, imm, fixed } = rules.get(d.name)!
  let word = fixed,
    value = 0
  const p = [...input]
  const fail = () => {
    throw Error('用法为 ' + d.name + ' ' + d.form)
  }
  if (d.form!.includes('(')) {
    if (p.length !== 2) fail()
    const { base, offset } = address(p.pop()!)
    if (d.form!.includes('(sp)')) {
      if (base !== 2) fail()
    } else p.push('x' + base)
    p.push(String(offset))
  }
  if (d.name === 'C.ADDI16SP' || d.name === 'C.ADDI4SPN') {
    if (p.length === regs.length + 2 && register(p.splice(regs.length, 1)[0]) !== 2) fail()
  }
  if (p.length !== regs.length + Number(!!imm) || p.some((x) => !x)) fail()
  const rs = regs.map(({ at, short, float, nonzero }, i) => {
    const n = bankReg(p[i], float ? 'f' : 'x')
    if (short && (n < 8 || n > 15)) throw Error('该压缩寄存器编号必须在 8 到 15 之间')
    if ((nonzero && !n) || (d.name === 'C.LUI' && n === 2)) throw Error('该寄存器编号在此压缩指令中保留')
    word |= (n - (short ? 8 : 0)) << at
    return p[i]
  })
  if (imm) {
    const last = p.at(-1)!
    value = d.form!.includes('offset') && labels.has(last) ? labels.get(last)! - pc : immediate(last, 21)
    if (d.name === 'C.LUI' && value >= 0xfffe0) value -= 0x100000
    const n = imm.bits.length + imm.shift
    const max = 2 ** (n - Number(imm.signed))
    if ((imm.nz && !value) || value < (imm.signed ? -max : 0) || value >= max || value % (1 << imm.shift))
      throw Error('立即数超出范围、为零或未对齐。' + d.detail)
    imm.bits.forEach((pos, i) => {
      word |= ((value >> (n - i - 1)) & 1) << pos
    })
  }
  return finish(d, rs, value, word, (d.name + ' ' + input.join(', ')).trim(), asm)
}
export function unpackC(word: number, asm: Assemble): Inst {
  for (const d of compressed) {
    const { fixed, mask, regs, imm } = rules.get(d.name)!
    if ((word & mask) !== fixed) continue
    const p = regs.map(
      ({ at, float, short }) => (float ? 'f' : 'x') + (((word >> at) & (short ? 7 : 31)) + (short ? 8 : 0)),
    )
    if (imm) {
      let n = imm.bits.reduce((a, pos) => (a << 1) | ((word >> pos) & 1), 0)
      if (imm.signed) n = (n << (32 - imm.bits.length)) >> (32 - imm.bits.length)
      n <<= imm.shift
      if (d.form!.includes('(')) p.push(n + '(' + (d.form!.includes('(sp)') ? 'sp' : p.pop()) + ')')
      else {
        if (d.form!.includes('sp,')) p.push('sp')
        p.push(String(n))
      }
    }
    return packC(d, p, 0, new Map(), asm)
  }
  throw Error('保留或尚未支持的压缩指令')
}
export function cLayout(d: Def) {
  const { regs, imm } = rules.get(d.name)!
  const names: string[] = Array.from({ length: 16 }, (_, n) => (n < 2 ? 'op' : n >= 13 ? 'funct3' : '固定'))
  for (const [i, r] of regs.entries())
    for (let j = 0; j < (r.short ? 3 : 5); j++)
      names[r.at + j] =
        i === 0 ? d.form!.split(',')[0] : d.form!.includes('(') ? 'rs1′' : d.form!.split(', ')[1]
  imm?.bits.forEach((n) => (names[n] = 'imm'))
  const fields: string[] = []
  for (let hi = 15; hi >= 0;) {
    let lo = hi
    while (lo > 0 && names[lo - 1] === names[hi]) lo--
    fields.push(names[hi] + ':' + (hi - lo + 1))
    hi = lo - 1
  }
  return fields.join(' ')
}

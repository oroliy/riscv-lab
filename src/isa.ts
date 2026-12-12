import { bits, register, immediate } from './operands.ts'
export { abi, roles, hex, bits } from './operands.ts'
import { extensions, encodeExtension, decodeExtension, extensionLayout } from './extensions/codec.ts'
import { compressed, packC, unpackC, cLayout } from './extensions/compressed.ts'
export type Format = 'R4' | 'V' | 'C' | 'R' | 'I' | 'S' | 'B' | 'U' | 'J'
export interface Def {
  name: string
  title: string
  group: string
  fmt: Format
  opcode: number
  f3?: number
  f7?: number
  ext: string
  rv64?: boolean
  rule?: { fixed: number; mask: number; args: string[] }
  form?: string
  sample?: string
  op: string
  detail: string
}
export const all: Def[] = []
function add(
  name: string,
  title: string,
  group: string,
  op: string,
  detail: string,
  fmt: Format,
  opcode: number,
  f3?: number,
  f7?: number,
) {
  all.push({ ext: group === '乘除' ? 'M' : 'I', name, title, group, fmt, opcode, f3, f7, op, detail })
}
type Op = [string, string, string, string, number, number?]
const base: Op[] = [
  ['ADD', '加法', 'rs1 + rs2', '将两个源操作数相加，只保留结果的低 32 位。', 0],
  ['SUB', '减法', 'rs1 − rs2', '从第一个操作数减去第二个操作数，溢出时按 32 位回绕。', 0, 32],
  ['AND', '按位与', 'rs1 & rs2', '仅在两个操作数的对应位都为 1 时，结果的该位才为 1。', 7],
  ['OR', '按位或', 'rs1 | rs2', '两个操作数的对应位只要有一位为 1，结果的该位就为 1。', 6],
  ['XOR', '按位异或', 'rs1 ^ rs2', '两个操作数的对应位不同时，结果的该位为 1。', 4],
  ['SLL', '逻辑左移', 'rs1 << rs2', '向左移动指定位数，低位补 0。', 1],
  ['SRL', '逻辑右移', 'rs1 >>> rs2', '向右移动指定位数，高位补 0。', 5],
  ['SRA', '算术右移', 'rs1 >> rs2', '向右移动指定位数，高位复制原符号位。', 5, 32],
  ['SLT', '小于置位', 'signed(rs1) < signed(rs2)', '按有符号整数比较，小于时写入 1，否则写入 0。', 2],
  [
    'SLTU',
    '无符号小于置位',
    'unsigned(rs1) < unsigned(rs2)',
    '按无符号整数比较，小于时写入 1，否则写入 0。',
    3,
  ],
]
for (const immediate of [false, true])
  for (const [name, title, op, detail, f3, f7 = 0] of base) {
    if (immediate && name === 'SUB') continue
    const shift = [1, 5].includes(f3)
    const group = shift ? '移位' : f3 === 0 ? '算术' : f3 < 4 ? '比较' : '逻辑'
    const m = immediate ? (name === 'SLTU' ? 'SLTIU' : name + 'I') : name
    add(
      m,
      (immediate ? '立即数' : '') + title,
      group,
      'rd ← ' + (immediate ? op.replace('rs2', shift ? 'shamt' : 'imm') : shift ? op + '[4:0]' : op),
      detail +
        (immediate
          ? shift
            ? ' 移位量为 0 到 31。'
            : ' 12 位立即数先符号扩展至 32 位。'
          : shift
            ? ' 只使用 rs2 的低 5 位。'
            : ''),
      immediate ? 'I' : 'R',
      immediate ? 19 : 51,
      f3,
      !immediate || shift ? f7 : undefined,
    )
  }
for (const [f3, s] of ['B', 'H', 'W', '', 'BU', 'HU'].entries()) {
  if (!s) continue
  const width = 8 << (f3 % 4),
    size = ['字节', '半字', '字'][f3 % 4],
    u = f3 > 3
  const extend = width === 32 ? '' : u ? '零扩展' : '符号扩展'
  add(
    'L' + s,
    '加载' + (u ? '无符号' : '') + size,
    '访存',
    'rd ← ' + extend + '(M' + width + '[rs1 + imm])',
    '从基址与有符号偏移量之和指向的内存中读取 ' +
      width +
      ' 位数据，' +
      (extend ? extend + '至 32 位后' : '') +
      '写入 rd。',
    'I',
    3,
    f3,
  )
  if (!u)
    add(
      'S' + s,
      '存储' + size,
      '访存',
      'M' + width + '[rs1 + imm] ← rs2[' + (width - 1) + ':0]',
      '将 rs2 的低 ' + width + ' 位写到基址加有符号偏移量所指的内存地址。',
      'S',
      35,
      f3,
    )
}
for (const [f3, s] of ['EQ', 'NE', '', '', 'LT', 'GE', 'LTU', 'GEU'].entries()) {
  if (!s) continue
  const cmp = ['相等', '不等', '', '', '有符号小于', '有符号大于等于', '无符号小于', '无符号大于等于'][f3]
  add(
    'B' + s,
    cmp + '分支',
    '分支跳转',
    'if rs1 ' + ['=', '≠', '', '', '<', '≥', '<ᵤ', '≥ᵤ'][f3] + ' rs2: PC ← PC + offset',
    '若 rs1 与 rs2 满足' + cmp + '条件，将当前指令地址加上字节偏移量作为新 PC，否则顺序执行下一条。',
    'B',
    99,
    f3,
  )
}
add(
  'JAL',
  '跳转并链接',
  '分支跳转',
  'rd ← PC + 4, PC ← PC + offset',
  '保存返回地址，并跳转到 PC 加上字节偏移量的位置。rd 为 x0 时仅跳转。',
  'J',
  111,
)
add(
  'JALR',
  '寄存器间接跳转',
  '分支跳转',
  'rd ← PC + 4, PC ← (rs1 + imm) & ~1',
  '将寄存器加立即数的结果最低位清零，作为跳转目标。将下一条指令地址保存到 rd。',
  'I',
  103,
  0,
)
add(
  'LUI',
  '加载高位立即数',
  '算术',
  'rd ← imm20 << 12',
  '将 20 位立即数置于目标寄存器的高 20 位，低 12 位清零。',
  'U',
  55,
)
add(
  'AUIPC',
  'PC 加高位立即数',
  '算术',
  'rd ← PC + (imm20 << 12)',
  '将 20 位立即数左移 12 位，再加上当前指令地址。',
  'U',
  23,
)
add(
  'FENCE',
  '内存屏障',
  '系统',
  'pred → succ',
  '约束前后访存与 I/O 的可见顺序。i、o、r、w 分别表示设备输入、输出、内存读、内存写。',
  'I',
  15,
  0,
)
add(
  'ECALL',
  '环境调用',
  '系统',
  'trap → environment',
  '触发环境调用异常，将控制权交给执行环境。',
  'I',
  115,
  0,
)
add('EBREAK', '断点', '系统', 'trap → breakpoint', '触发断点异常，供调试器等处理。', 'I', 115, 0)
const mul = [
  ['MUL', '乘法', '(rs1 × rs2)[31:0]', '取乘积的低 32 位。'],
  ['MULH', '有符号高位乘法', '(s32(rs1) × s32(rs2))[63:32]', '取两个有符号数乘积的高 32 位。'],
  [
    'MULHSU',
    '混合高位乘法',
    '(s32(rs1) × u32(rs2))[63:32]',
    '将有符号的 rs1 与无符号的 rs2 相乘，取高 32 位。',
  ],
  ['MULHU', '无符号高位乘法', '(u32(rs1) × u32(rs2))[63:32]', '取两个无符号数乘积的高 32 位。'],
  ['DIV', '有符号除法', 's32(rs1) ÷ s32(rs2)', '商向零取整。除数为零时返回 −1，最小负数除以 −1 返回原值。'],
  ['DIVU', '无符号除法', 'u32(rs1) ÷ u32(rs2)', '商向下取整。除数为零时返回 0xFFFFFFFF。'],
  ['REM', '有符号求余', 's32(rs1) % s32(rs2)', '非零余数与被除数同号，除数为零时返回被除数。'],
  ['REMU', '无符号求余', 'u32(rs1) % u32(rs2)', '返回无符号除法的余数，除数为零时返回被除数。'],
]
mul.forEach(([m, t, o, d], i) => add(m, t, '乘除', 'rd ← ' + o, d, 'R', 51, i, 1))
const baseDefs = [...all]
all.push(...compressed, ...extensions)
export const defs = Object.fromEntries(all.map((d) => [d.name, d]))
export const syntax = (d: Def) =>
  d.form !== undefined
    ? (d.name + ' ' + d.form).trim()
    : d.name +
      ' ' +
      (d.opcode === 115
        ? ''
        : d.opcode === 15
          ? 'pred, succ'
          : d.opcode === 3 || d.opcode === 103
            ? 'rd, imm(rs1)'
            : d.fmt === 'I' && d.f7 != null
              ? 'rd, rs1, shamt'
              : {
                  I: 'rd, rs1, imm',
                  R: 'rd, rs1, rs2',
                  S: 'rs2, imm(rs1)',
                  B: 'rs1, rs2, offset',
                  U: 'rd, imm20',
                  J: 'rd, offset',
                }[d.fmt as 'R' | 'I' | 'S' | 'B' | 'U' | 'J'])
export const example = (d: Def) =>
  d.sample ??
  syntax(d)
    .replace('rd', 'x1')
    .replace('rs1', 'x2')
    .replace('rs2', 'x3')
    .replace('imm20', '0x12345')
    .replace('imm', '8')
    .replace('offset', '12')
    .replace('shamt', '2')
    .replace('pred, succ', 'rw, rw')
    .trim()
export interface Inst {
  d: Def
  rd: number
  a: number
  b: number
  imm: number
  word: number
  text: string
  extra?: Record<string, number>
  expanded?: Inst
}
export const lengthOf = (d: Def) => (d.fmt === 'C' ? 2 : 4)
export const machineHex = (i: Inst) =>
  '0x' +
  i.word
    .toString(16)
    .toUpperCase()
    .padStart(lengthOf(i.d) * 2, '0')
const fenceMask = (s: string) => {
  if (!/^(0|i?o?r?w?)$/.test(s) || !s) throw Error('FENCE 的集合按 iorw 排列，或用 0 表示空集')
  return [...'iorw'].reduce((v, ch) => v * 2 + Number(s.includes(ch)), 0)
}
export function assemble(line: string, pc = 0, labels: Map<string, number> = new Map()): Inst {
  const match = /^([a-z0-9.]+)(?:\s+(.*))?$/i.exec(line.trim())
  if (!match) throw Error('请输入一条有效的汇编指令')
  const name = match[1].toUpperCase()
  const order = name.match(/\.(AQRL|AQ|RL)$/)?.[1]
  const d: Def = defs[order ? name.slice(0, -1 - order.length) : name]
  const p = match[2]
    ? match[2]
        .toLowerCase()
        .split(',')
        .map((s) => s.trim())
    : []
  if (order && !d?.rule?.args.includes('aq')) throw Error('仅原子访存指令接受 .aq、.rl 或 .aqrl 后缀')
  if (d?.fmt === 'C') return packC(d, p, pc, labels, assemble)
  if (d?.rule) return encodeExtension(d, p, order)
  function count(n: number) {
    if (p.length !== n || p.some((x) => !x))
      throw Error('用法为 ' + (d ? syntax(d) : name + '，需要 ' + n + ' 个操作数'))
  }
  const alias: Record<string, [number, string]> = {
    CSRR: [2, 'CSRRS ' + p[0] + ',' + p[1] + ',x0'],
    CSRW: [2, 'CSRRW x0,' + p.join(',')],
    CSRS: [2, 'CSRRS x0,' + p.join(',')],
    CSRC: [2, 'CSRRC x0,' + p.join(',')],
    CSRWI: [2, 'CSRRWI x0,' + p.join(',')],
    CSRSI: [2, 'CSRRSI x0,' + p.join(',')],
    CSRCI: [2, 'CSRRCI x0,' + p.join(',')],
    NOP: [0, 'ADDI x0,x0,0'],
    MV: [2, 'ADDI ' + p[0] + ',' + p[1] + ',0'],
    NOT: [2, 'XORI ' + p[0] + ',' + p[1] + ',-1'],
    NEG: [2, 'SUB ' + p[0] + ',x0,' + p[1]],
    J: [1, 'JAL x0,' + p[0]],
    JR: [1, 'JALR x0,0(' + p[0] + ')'],
    RET: [0, 'JALR x0,0(ra)'],
    LI: [2, 'ADDI ' + p[0] + ',x0,' + p[1]],
    BEQZ: [2, 'BEQ ' + p[0] + ',x0,' + p[1]],
    BNEZ: [2, 'BNE ' + p[0] + ',x0,' + p[1]],
  }
  if (alias[name]) {
    count(alias[name][0])
    return assemble(alias[name][1], pc, labels)
  }
  if (!d) throw Error('不支持的指令 ' + name)
  let rd = 0,
    a = 0,
    b = 0,
    imm = 0
  const { fmt, opcode, f3 = 0, f7 = 0 } = d
  const offset = (s: string, w: number) => immediate(labels.has(s) ? String(labels.get(s)! - pc) : s, w, true)
  if (opcode === 115) {
    count(0)
    imm = Number(name === 'EBREAK')
  } else if (opcode === 15) {
    if (p.length === 0) p.push('iorw', 'iorw')
    count(2)
    imm = (fenceMask(p[0]) << 4) | fenceMask(p[1])
  } else if (fmt === 'S' || opcode === 3 || (opcode === 103 && p.length !== 3)) {
    count(2)
    const addr = /^([^()]*?)\s*\(\s*(\w+)\s*\)$/.exec(p[1])
    if (!addr) throw Error('地址请使用 偏移量(寄存器) 格式，如 8(x2)')
    a = register(addr[2])
    imm = immediate(addr[1] || '0', 12)
    if (fmt === 'S') b = register(p[0])
    else rd = register(p[0])
  } else if (fmt === 'B') {
    count(3)
    a = register(p[0])
    b = register(p[1])
    imm = offset(p[2], 13)
  } else if (fmt === 'U' || fmt === 'J') {
    if (fmt === 'J' && p.length === 1) p.unshift('ra')
    count(2)
    rd = register(p[0])
    imm = fmt === 'U' ? immediate(p[1], 20, false, true) & 0xfffff : offset(p[1], 21)
  } else {
    count(3)
    rd = register(p[0])
    a = register(p[1])
    if (fmt === 'R') b = register(p[2])
    else imm = immediate(p[2], d.f7 == null ? 12 : 5)
  }
  let word = opcode | (rd << 7) | (f3 << 12) | (a << 15) | (b << 20) | (f7 << 25)
  switch (fmt) {
    case 'I':
      word |= imm << 20
      break
    case 'U':
      word |= imm << 12
      break
    case 'S':
      word |= ((imm & 0xfe0) << 20) | ((imm & 31) << 7)
      break
    case 'B':
      word |= ((imm & 0x1000) << 19) | ((imm & 0x7e0) << 20) | ((imm & 30) << 7) | ((imm & 0x800) >> 4)
      break
    case 'J':
      word |= ((imm & 0x100000) << 11) | ((imm & 0x7fe) << 20) | ((imm & 0x800) << 9) | (imm & 0xff000)
  }
  return { d, rd, a, b, imm, word: word >>> 0, text: (name + ' ' + p.join(', ')).trim() }
}
const sign = (x: number, n: number) => (x << (32 - n)) >> (32 - n)
const maskName = (n: number) => [...'iorw'].filter((_, i) => n & (8 >> i)).join('') || '0'
export function decode(word: number, width?: 16 | 32): Inst {
  if (!Number.isInteger(word) || word < 0 || word > 0xffffffff) throw Error('无效机器码')
  if ((word & 3) !== 3) {
    if (width === 32 || word > 65535) throw Error('压缩指令请使用 16 位机器码')
    return unpackC(word, assemble)
  }
  if (width === 16) throw Error('该编码需要完整的 32 位')
  const extended = decodeExtension(word)
  if (extended) return extended
  const opcode = word & 127,
    rd = (word >>> 7) & 31,
    a = (word >>> 15) & 31,
    b = (word >>> 20) & 31,
    f3 = (word >>> 12) & 7
  const d = baseDefs.find(
    (x) =>
      x.opcode === opcode &&
      (x.f3 == null || x.f3 === f3) &&
      (x.f7 == null || x.f7 === word >>> 25) &&
      (opcode !== 115 || word === (x.name === 'ECALL' ? 115 : 1048691)),
  )
  if (!d) throw Error('未识别或暂未支持的机器码')
  let imm = word >> 20
  if (d.fmt === 'S') imm = sign(((word >>> 25) << 5) | rd, 12)
  if (d.fmt === 'B')
    imm = sign(((word >>> 31) << 12) | ((word & 128) << 4) | ((word >>> 20) & 2016) | (rd & 30), 13)
  if (d.fmt === 'U') imm = word >>> 12
  if (d.fmt === 'J')
    imm = sign(((word >>> 31) << 20) | (word & 0xff000) | ((word >>> 9) & 2048) | ((word >>> 20) & 2046), 21)
  const line = syntax(d)
    .replace('rd', 'x' + rd)
    .replace('rs1', 'x' + a)
    .replace('rs2', 'x' + b)
    .replace('imm20', '0x' + imm.toString(16))
    .replace('imm', '' + imm)
    .replace('shamt', '' + b)
    .replace('offset', '' + imm)
    .replace('pred, succ', maskName(imm >> 4) + ', ' + maskName(imm))
  const inst = assemble(line)
  if (inst.word !== word >>> 0) throw Error('保留字段或暂不支持的编码')
  return inst
}
export function fields(inst: Inst) {
  const { fmt, opcode, f7 } = inst.d
  const spec =
    fmt === 'C'
      ? cLayout(inst.d)
      : inst.d.rule
        ? extensionLayout(inst.d)
        : {
            R: 'funct7:7 rs2:5 rs1:5 funct3:3 rd:5 opcode:7',
            I:
              (opcode === 15 ? 'fm:4 pred:4 succ:4' : f7 != null ? 'funct7:7 shamt:5' : 'imm[11:0]:12') +
              ' rs1:5 funct3:3 rd:5 opcode:7',
            U: 'imm[31:12]:20 rd:5 opcode:7',
            J: 'imm[20]:1 imm[10:1]:10 imm[11]:1 imm[19:12]:8 rd:5 opcode:7',
            S: 'imm[11:5]:7 rs2:5 rs1:5 funct3:3 imm[4:0]:5 opcode:7',
            B: 'imm[12]:1 imm[10:5]:6 rs2:5 rs1:5 funct3:3 imm[4:1]:4 imm[11]:1 opcode:7',
          }[fmt as 'R' | 'I' | 'S' | 'B' | 'U' | 'J']
  let i = lengthOf(inst.d) * 8
  return spec.split(' ').map((field) => {
    const sep = field.lastIndexOf(':'),
      name = field.slice(0, sep),
      width = +field.slice(sep + 1)
    const hi = i - 1
    i -= width
    return { name, hi, lo: i, width, bin: bits(inst.word >>> i, width) }
  })
}

import type { Def, Inst, Format } from '../isa.ts'
import { address, bankReg, immediate } from '../operands.ts'
import { encodings, csrs, ranges } from './opcodes.ts'
import { describe } from './descriptions.ts'

const csrNames = Object.fromEntries(Object.entries(csrs).map(([k, v]) => [v, k]))
const rounding = ['rne', 'rtz', 'rdn', 'rup', 'rmm', '', '', 'dyn']
const lmul = ['m1', 'm2', 'm4', 'm8', '', 'mf8', 'mf4', 'mf2']
const sew = ['e8', 'e16', 'e32', 'e64']
const constants = [
  '-1',
  'min',
  '0.0000152587890625',
  '0.000030517578125',
  '0.00390625',
  '0.0078125',
  '0.0625',
  '0.125',
  '0.25',
  '0.3125',
  '0.375',
  '0.4375',
  '0.5',
  '0.625',
  '0.75',
  '0.875',
  '1',
  '1.25',
  '1.5',
  '1.75',
  '2',
  '2.5',
  '3',
  '4',
  '8',
  '16',
  '128',
  '256',
  '32768',
  '65536',
  'inf',
  'nan',
]
// Exact widening conversions use rm=000 in the canonical GNU assembler spelling.
const defaultRm = (name: string) =>
  /^FCVT\.(S\.(H|BF16)|D\.(S|H|WU?)|Q\.(S|H|D|WU?|LU?))$/.test(name) ? 0 : 7
const dataReg = /^(rd|rs[12]|fd|fs[123]|vd|vs[123])$/
const examples: Record<string, string> = {
  rd: 'x4',
  rs1: 'x2',
  rs2: 'x3',
  fd: 'f1',
  fs1: 'f2',
  fs2: 'f3',
  fs3: 'f4',
  vd: 'v8',
  vs2: 'v16',
  vs1: 'v24',
  vs3: 'v8',
  mem: '(x2)',
  imm12: '8',
  addr: '8(x2)',
  prefetch: '32(x2)',
  csr: 'mscratch',
  bs: '1',
  rnum: '3',
  shamtw: '3',
  shamtd: '3',
  zimm5: '3',
  simm5: '3',
  uimm6: '3',
  vtype: 'e32, m1, ta, ma',
  v0: 'v0',
  constant: '1.0',
  rtz: 'rtz',
}
const labels: Record<string, string> = {
  addr: 'imm(rs1)',
  prefetch: 'offset(rs1)',
  mem: '(rs1)',
  vm: '[v0.t]',
  rm: '[rm]',
  shamtw: 'shamt',
  shamtd: 'shamt',
  zimm5: 'uimm',
  simm5: 'imm',
  constant: '常数',
}

// Assembly order often differs from both the bit order and the upstream table order.
function operands(name: string, args: string[], opcode: number) {
  if (args.includes('aq')) return name.startsWith('LR.') ? ['rd', 'mem'] : ['rd', 'rs2', 'mem']
  if (name.startsWith('CSR')) return ['rd', 'csr', args.includes('rs1') ? 'rs1' : 'zimm5']
  if (name.startsWith('CBO.')) return ['mem']
  if (name.startsWith('PREFETCH.')) return ['prefetch']
  if (name.startsWith('HLV')) return ['rd', 'mem']
  if (name.startsWith('HSV')) return ['rs2', 'mem']
  if (name.startsWith('FLI.')) return ['fd', 'constant']
  if (name === 'FCVTMOD.W.D') return ['rd', 'fs1', 'rtz']
  if (name.startsWith('VSET'))
    return name === 'VSETVL' ? ['rd', 'rs1', 'rs2'] : ['rd', name === 'VSETIVLI' ? 'zimm5' : 'rs1', 'vtype']
  if (name.startsWith('V')) {
    const keys: string[] = []
    for (const k of ['vd', 'vs3', 'rd', 'fd']) if (args.includes(k)) keys.push(k)
    if (opcode === 7 || opcode === 39) {
      keys.push('mem')
      for (const k of ['rs2', 'vs2']) if (args.includes(k)) keys.push(k)
    } else {
      const acc = /^VF?W?N?M(ADD|SUB|ACC|SAC)/.test(name)
      if (!acc && args.includes('vs2')) keys.push('vs2')
      for (const k of ['vs1', 'rs1', 'fs1', 'simm5', 'zimm5']) if (args.includes(k)) keys.push(k)
      if (args.includes('zimm6lo')) keys.push('uimm6')
      if (acc && args.includes('vs2')) keys.push('vs2')
      if (/\.V[IVXF]M$/.test(name)) keys.push('v0')
    }
    if (args.includes('vm')) keys.push('vm')
    return keys
  }
  if (name === 'ADDIW') return ['rd', 'rs1', 'imm12']
  if (args.includes('imm12')) return [args.includes('fd') ? 'fd' : 'rd', 'addr']
  if (args.includes('imm12lo')) return [args.includes('fs2') ? 'fs2' : 'rs2', 'addr']
  return args
}
const keysByName = new Map<string, string[]>()
export const extensions: Def[] = encodings.map(([name, ext, rv64, fixed, mask, fields]) => {
  const args = fields ? fields.split(' ') : []
  const opcode = fixed & 127
  const keys = operands(name, args, opcode)
  keysByName.set(name, keys)
  const fmt: Format = name.startsWith('V')
    ? 'V'
    : args.includes('fs3')
      ? 'R4'
      : args.includes('imm12lo')
        ? 'S'
        : [3, 7, 15, 19, 27, 115].includes(opcode) && !args.includes('rs2')
          ? 'I'
          : 'R'
  const form = keys.map((k) => labels[k] || k).join(', ')
  const sample = name.startsWith('AMOCAS.')
    ? name + ' x4, x6, (x2)'
    : [
        name,
        keys
          .map((k) => examples[k])
          .filter(Boolean)
          .join(', '),
      ]
        .join(' ')
        .trim()
  return {
    name,
    ext,
    rv64,
    fmt,
    opcode,
    rule: { fixed, mask, args },
    form,
    sample,
    ...describe(name, ext, keys),
  }
})
// Prefer narrower patterns, e.g. ZEXT.H over PACK with rs2 = x0, and RDCYCLE over CSRRS.
const rulesByOpcode = new Map<number, Def[]>()
for (const d of extensions) {
  if (!rulesByOpcode.has(d.opcode)) rulesByOpcode.set(d.opcode, [])
  rulesByOpcode.get(d.opcode)!.push(d)
}
for (const rules of rulesByOpcode.values()) rules.sort((a, b) => b.rule!.mask - a.rule!.mask)
function unsigned(s: string, max: number) {
  const n = immediate(s, 16, false, true)
  if (n < 0 || n > max) throw Error('无符号立即数范围为 0 到 ' + max)
  return n
}
function encodeType(p: string[]) {
  const [s, l, t, m] = p
  if (p.length === 1) return unsigned(s, 255)
  if (
    p.length !== 4 ||
    !sew.includes(s) ||
    !l ||
    !lmul.includes(l) ||
    !['ta', 'tu'].includes(t) ||
    !['ma', 'mu'].includes(m)
  )
    throw Error('向量配置示例为 e32, m1, ta, ma')
  return (m === 'ma' ? 128 : 0) | (t === 'ta' ? 64 : 0) | (sew.indexOf(s) << 3) | lmul.indexOf(l)
}
function typeText(n: number) {
  if (n > 255 || (n & 7) === 4 || (n & 56) > 24) throw Error('保留的 vtype 配置')
  return [sew[(n >> 3) & 7], lmul[n & 7], n & 64 ? 'ta' : 'tu', n & 128 ? 'ma' : 'mu'].join(', ')
}
function construct(d: Def, w: number, v: Record<string, number>, text: string): Inst {
  const rd = v.fd != null ? 32 + v.fd : v.vd != null ? 64 + v.vd : (v.rd ?? 0)
  const a = v.fs1 != null ? 32 + v.fs1 : v.vs1 != null ? 64 + v.vs1 : (v.rs1 ?? 0)
  const b =
    v.fs2 != null ? 32 + v.fs2 : v.vs2 != null ? 64 + v.vs2 : v.vs3 != null ? 64 + v.vs3 : (v.rs2 ?? 0)
  return {
    d,
    word: w >>> 0,
    rd,
    a,
    b,
    imm: v.imm ?? v.shamtw ?? v.shamtd ?? v.zimm5 ?? v.simm5 ?? 0,
    text,
    extra: v,
  }
}
export function encodeExtension(d: Def, p: string[], order?: string) {
  const { args, fixed } = d.rule!
  const keys = keysByName.get(d.name)!
  const v: Record<string, number> = { aq: +!!order?.includes('AQ'), rl: +!!order?.includes('RL'), nf: 0 }
  const fail = () => {
    throw Error('用法为 ' + d.name + ' ' + d.form)
  }
  let i = 0
  for (const k of keys) {
    const s = p[i]
    if (k === 'vm') {
      if (s !== undefined && s !== 'v0.t') fail()
      v.vm = +(s === undefined)
      if (s) i++
      continue
    }
    if (k === 'rm') {
      if (s !== undefined && (!s || !rounding.includes(s)))
        throw Error('舍入模式为 rne、rtz、rdn、rup、rmm 或 dyn')
      v.rm = s === undefined ? defaultRm(d.name) : rounding.indexOf(s)
      if (s) i++
      continue
    }
    if (!s) fail()
    if (dataReg.test(k)) v[k] = bankReg(s, k.startsWith('f') ? 'f' : k.startsWith('v') ? 'v' : 'x')
    else if (k === 'vtype') {
      const value = encodeType(p.slice(i))
      typeText(value)
      v[args.includes('zimm10') ? 'zimm10' : 'zimm11'] = value
      i = p.length
      break
    } else if (k === 'v0' || k === 'rtz') {
      if (s !== k) fail()
    } else if (k === 'mem' || k === 'addr' || k === 'prefetch') {
      const { base, offset } = address(s)
      if (k === 'mem' && offset) throw Error('该指令仅接受零偏移地址')
      if (k === 'prefetch' && offset % 32) throw Error('预取偏移量必须为 32 的倍数')
      Object.assign(v, { rs1: base, imm: offset, imm12: offset, imm12hi: offset >> 5, imm12lo: offset & 31 })
    } else if (k === 'csr') {
      v.csr = Object.hasOwn(csrs, s) ? csrs[s] : unsigned(s, 4095)
    } else if (k === 'imm12') {
      v.imm = v.imm12 = immediate(s, 12)
    } else if (k === 'simm5') {
      v.simm5 = immediate(s, 6)
      if (v.simm5 < -16 || v.simm5 > 15) throw Error('向量有符号立即数需在 −16 到 15 之间')
    } else if (k === 'uimm6') {
      const x = unsigned(s, 63)
      v.zimm5 = x
      v.zimm6lo = x & 31
      v.zimm6hi = x >> 5
    } else if (k === 'constant') {
      v.rs1 = constants.indexOf(Number.isFinite(+s) ? String(+s) : s)
      if (v.rs1 < 0) throw Error('请使用 FLI 常数表中的值，如 1.0 或 min')
    } else v[k] = unsigned(s, k === 'bs' ? 3 : k === 'rnum' ? 10 : k === 'shamtd' ? 63 : 31)
    i++
  }
  if (i !== p.length) fail()
  if (d.name === 'AMOCAS.Q' && (v.rd | v.rs2) & 1) throw Error('AMOCAS.Q 要求偶数寄存器对')
  if (/^V(MV|L|S)[248]R/.test(d.name)) {
    const group = Number(d.name.match(/[248]/)![0])
    if ([v.vd, v.vs2, v.vs3].some((n) => n != null && n % group))
      throw Error('寄存器组需要按 ' + group + ' 对齐')
  }
  let word = fixed
  for (const key of args) {
    const [hi, lo] = ranges[key]
    if (v[key] === undefined) throw Error('缺少操作数 ' + key)
    word |= (v[key] & ((1 << (hi - lo + 1)) - 1)) << lo
  }
  return construct(d, word, v, (d.name + (order ? '.' + order : '') + ' ' + p.join(', ')).trim())
}
export function decodeExtension(word: number): Inst | undefined {
  const d = rulesByOpcode.get(word & 127)?.find((d) => (word & d.rule!.mask) >>> 0 === d.rule!.fixed)
  if (!d) return
  const v: Record<string, number> = {}
  for (const k of d.rule!.args) {
    const [hi, lo] = ranges[k]
    v[k] = (word >>> lo) & ((1 << (hi - lo + 1)) - 1)
  }
  if (v.nf) throw Error('暂不支持多字段分段向量访存')
  const p = keysByName
    .get(d.name)!
    .map((k) => {
      if (dataReg.test(k)) return (k.startsWith('f') ? 'f' : k.startsWith('v') ? 'v' : 'x') + v[k]
      switch (k) {
        case 'addr':
        case 'mem':
        case 'prefetch': {
          const off = v.imm12 ?? ((v.imm12hi || 0) << 5) | (v.imm12lo || 0)
          return (k === 'mem' ? '' : String((off << 20) >> 20)) + '(x' + v.rs1 + ')'
        }
        case 'csr':
          return csrNames[v.csr] || '0x' + v.csr.toString(16)
        case 'vm':
          return v.vm ? '' : 'v0.t'
        case 'v0':
        case 'rtz':
          return k
        case 'constant':
          return constants[v.rs1]
        case 'vtype':
          return typeText(v.zimm10 ?? v.zimm11)
        case 'imm12':
          return String((v.imm12 << 20) >> 20)
        case 'simm5':
          return String((v.simm5 << 27) >> 27)
        case 'uimm6':
          return String((v.zimm6hi << 5) | v.zimm6lo)
        case 'rm':
          if (!rounding[v.rm]) throw Error('保留的浮点舍入模式')
          return v.rm === defaultRm(d.name) ? '' : rounding[v.rm]
        default:
          return String(v[k])
      }
    })
    .filter(Boolean)
  const inst = encodeExtension(
    d,
    p.flatMap((s) => s.split(', ')),
    v.aq ? (v.rl ? 'AQRL' : 'AQ') : v.rl ? 'RL' : undefined,
  )
  if (inst.word !== word) throw Error('保留或暂不支持的指令编码')
  return inst
}
export function extensionLayout(d: Def) {
  const { args } = d.rule!
  const pieces: string[] = []
  const fixed: Record<number, [string, number]> = {
    31:
      d.fmt === 'R4'
        ? ['rs3', 27]
        : d.fmt === 'V'
          ? ['funct6', 26]
          : args.includes('aq')
            ? ['funct5', 27]
            : d.ext === 'Zicntr'
              ? ['csr', 20]
              : ['funct7', 25],
    29: ['funct5', 25],
    26: ['fmt', 25],
    25: ['vm', 25],
    24: ['rs2', 20],
    19: ['rs1', 15],
    14: ['funct3', 12],
    11: ['rd', 7],
    6: ['opcode', 0],
  }
  if (d.fmt === 'V' && (d.opcode === 7 || d.opcode === 39)) {
    fixed[31] = ['nf', 29]
    fixed[28] = ['mew', 28]
    fixed[27] = ['mop', 26]
    fixed[24] = [d.opcode === 7 ? 'lumop' : 'sumop', 20]
    fixed[14] = ['width', 12]
  } else if (d.opcode === 83) {
    fixed[31] = ['funct5', 27]
  } else if (d.name === 'VSETVL') {
    fixed[31] = ['funct7', 25]
  }
  const names: Record<string, string> = {
    zimm6hi: 'uimm[5]',
    zimm6lo: 'uimm[4:0]',
    imm12hi: 'imm[11:5]',
    imm12lo: 'imm[4:0]',
    imm12: 'imm',
    shamtw: 'shamt',
    shamtd: 'shamt',
    zimm10: 'vtype',
    zimm11: 'vtype',
  }
  for (let pos = 31; pos >= 0;) {
    const key = args.find((k) => ranges[k][0] === pos)
    let [name, lo] = key ? [names[key] || key, ranges[key][1]] : fixed[pos] || ['固定', pos]
    if (!key)
      for (const k of args) {
        const hi = ranges[k][0]
        if (hi < pos && hi >= lo) lo = hi + 1
      }
    if (name.startsWith('funct') && name !== 'funct' + (pos - lo + 1)) name = 'funct' + (pos - lo + 1)
    pieces.push(name + ':' + (pos - lo + 1))
    pos = lo - 1
  }
  return pieces.join(' ')
}

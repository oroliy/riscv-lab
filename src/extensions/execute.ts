import type { Def, Inst } from '../isa.ts'
import { hex } from '../operands.ts'
const vectorOps = new Set(
  'VADD VSUB VRSUB VAND VOR VXOR VMUL VMIN VMAX VMINU VMAXU VSLL VSRL VSRA VANDN VROL VROR VID VMULH VMULHSU VMULHU VDIV VDIVU VREM VREMU VBREV VBREV8 VREV8 VCLZ VCTZ'.split(
    ' ',
  ),
)
const simulated = new Set(
  'I M C Zcb A Zabha Zba Zbb Zbc Zbs Zbkb Zbkx Zicond Zicsr Zicntr Zifencei Ztso Zihintpause Zihintntl F D'.split(
    ' ',
  ),
)
export const maskCompare = (d: Def) => /^VMS(EQ|NE|L[TE]U?|GTU?)\./.test(d.name)
export function runnable(d: Def) {
  if (d.rv64) return false
  if (d.ext === 'Zacas') return /^AMOCAS\.[BHW]$/.test(d.name)
  if (d.fmt === 'V')
    return (
      maskCompare(d) ||
      d.name === 'VCPOP.V' ||
      vectorOps.has(d.name.split('.')[0]) ||
      /^(VSETI?VLI|VLE32\.V|VSE32\.V|VMV\.V\.[XIV])$/.test(d.name)
    )
  return simulated.has(d.ext)
}
export function unsupported(i: Inst) {
  const { d, extra: v } = i.expanded || i
  if (!runnable(d)) return d.name + ' 支持速查和编解码，当前教学流水线不模拟该指令'
  if (d.fmt === 'V') {
    if (v?.vm === 0 && v.vd === 0 && !maskCompare(d)) return '掩码执行时目标寄存器不能覆盖 v0，请使用其他 vd'
    if (d.name.startsWith('VSET') && ((v!.zimm10 ?? v!.zimm11) & 63) !== 16)
      return '向量模拟采用 e32, m1，请调整 SEW 和 LMUL'
  }
  if (v?.rm != null && ![0, 7].includes(v.rm) && !d.name.startsWith('FCVT.W'))
    return '浮点模拟使用 RNE，其他舍入模式仅支持编解码或转整数'
  if (d.ext === 'Zicsr') {
    const address = v!.csr
    if (![0x140, 0x340, 0xc00, 0xc01, 0xc02, 0xc80, 0xc81, 0xc82].includes(address))
      return 'CSR 模拟支持 mscratch、sscratch 和 cycle、time、instret 计数器'
    if (address >= 0xc00 && (d.name.startsWith('CSRRW') || v!.rs1 || v!.zimm5)) return '标准计数器为只读 CSR'
  }
  return ''
}
export function regName(id: number) {
  return (id >= 64 ? 'v' : id >= 32 ? 'f' : 'x') + (id % 32)
}
const rol = (x: number, n: number) => (x << n) | (x >>> -n)
const ror = (x: number, n: number) => (x >>> n) | (x << -n)
const chain = (n: number, get: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => get(i)).reduce((a, b) => a | b, 0)
export function mulDiv(name: string, a: number, b: number) {
  const u = a >>> 0,
    w = b >>> 0
  switch (name) {
    case 'MUL':
      return Math.imul(a, b)
    case 'MULH':
      return Number((BigInt(a) * BigInt(b)) >> 32n)
    case 'MULHSU':
      return Number((BigInt(a) * BigInt(w)) >> 32n)
    case 'MULHU':
      return Number((BigInt(u) * BigInt(w)) >> 32n) | 0
    case 'DIV':
      return b === 0 ? -1 : (a / b) | 0
    case 'DIVU':
      return b === 0 ? -1 : (u / w) | 0
    case 'REM':
      return b === 0 ? a : (a % b) | 0
    case 'REMU':
      return b === 0 ? a : (u % w) | 0
    default:
      throw Error('无乘除实现 ' + name)
  }
}
function carryless(x: number, y: number, shift: number) {
  let z = 0n
  for (let j = 0; j < 32; j++) if ((y >>> j) & 1) z ^= BigInt(x >>> 0) << BigInt(j)
  return Number(BigInt.asIntN(32, z >> BigInt(shift)))
}
function reverseBits(x: number, mask: number) {
  return chain(32, (j) => ((x >>> j) & 1) << (j ^ mask))
}
function reverseBytes(x: number) {
  return chain(4, (j) => ((x >>> (8 * j)) & 255) << (24 - 8 * j))
}
export function bitResult(i: Inst, x: number, y: number) {
  const name = i.d.name
  const u = x >>> 0,
    w = y >>> 0,
    k = (name.endsWith('I') ? i.imm : y) & 31
  if (name.startsWith('SH')) return ((x << Number(name[2])) + y) | 0
  switch (name) {
    case 'CZERO.EQZ':
      return y ? x : 0
    case 'CZERO.NEZ':
      return y ? 0 : x
    case 'ANDN':
      return x & ~y
    case 'ORN':
      return x | ~y
    case 'XNOR':
      return ~(x ^ y)
    case 'CLZ':
      return Math.clz32(x)
    case 'CTZ':
      return x ? 31 - Math.clz32(x & -x) : 32
    case 'CPOP':
      return u.toString(2).replaceAll('0', '').length
    case 'MAX':
      return Math.max(x, y)
    case 'MIN':
      return Math.min(x, y)
    case 'MINU':
      return u < w ? x : y
    case 'MAXU':
      return u > w ? x : y
    case 'SEXT.B':
      return (x << 24) >> 24
    case 'SEXT.H':
      return (x << 16) >> 16
    case 'ZEXT.H':
      return x & 65535
    case 'ROL':
      return rol(x, k)
    case 'ROR':
    case 'RORI':
      return ror(x, k)
    case 'ORC.B':
      return chain(4, (j) => (x & (255 << (8 * j)) ? 255 << (8 * j) : 0))
    case 'REV8':
      return reverseBytes(x)
    case 'BCLR':
    case 'BCLRI':
      return x & ~(1 << k)
    case 'BEXT':
    case 'BEXTI':
      return (x >>> k) & 1
    case 'BINV':
    case 'BINVI':
      return x ^ (1 << k)
    case 'BSET':
    case 'BSETI':
      return x | (1 << k)
    case 'CLMUL':
    case 'CLMULH':
    case 'CLMULR':
      return carryless(x, y, name === 'CLMUL' ? 0 : name === 'CLMULH' ? 32 : 31)
    case 'PACK':
      return (x & 65535) | (y << 16)
    case 'PACKH':
      return (x & 255) | ((y & 255) << 8)
    case 'BREV8':
      return reverseBits(x, 7)
    case 'ZIP':
      return chain(32, (j) => ((x >>> j) & 1) << ((j % 16) * 2 + (j >> 4)))
    case 'UNZIP':
      return chain(32, (j) => ((x >>> j) & 1) << ((j >> 1) + (j % 2) * 16))
    case 'XPERM4':
    case 'XPERM8': {
      const size = name === 'XPERM4' ? 4 : 8,
        mask = (1 << size) - 1
      return chain(32 / size, (j) => {
        const idx = (y >>> (j * size)) & mask
        return idx * size >= 32 ? 0 : ((x >>> (idx * size)) & mask) << (j * size)
      })
    }
    default:
      throw Error('无位运算实现 ' + name)
  }
}
const compare: Record<string, (a: number, b: number) => boolean> = {
  VMSEQ: (a, b) => a === b,
  VMSNE: (a, b) => a !== b,
  VMSLT: (a, b) => a < b,
  VMSLTU: (a, b) => a >>> 0 < b >>> 0,
  VMSLE: (a, b) => a <= b,
  VMSLEU: (a, b) => a >>> 0 <= b >>> 0,
  VMSGT: (a, b) => a > b,
  VMSGTU: (a, b) => a >>> 0 > b >>> 0,
}
export function vectorResult(
  i: Inst,
  left: number[],
  right: number[],
  vl: number,
  mask: number,
  previous: number[],
) {
  const [op] = i.d.name.split('.')
  if (maskCompare(i.d)) {
    const result = previous.slice()
    for (let n = 0; n < vl; n++) {
      const bit = 1 << n
      if (mask & bit) result[0] = compare[op](left[n], right[n]) ? result[0] | bit : result[0] & ~bit
    }
    return result
  }
  return Array.from({ length: 4 }, (_, n) => {
    if (n >= vl || !(mask & (1 << n))) return previous[n]
    const a = left[n],
      b = right[n]
    switch (op) {
      case 'VID':
        return n
      case 'VMV':
        return b
      case 'VADD':
        return (a + b) | 0
      case 'VSUB':
        return (a - b) | 0
      case 'VRSUB':
        return (b - a) | 0
      case 'VMUL':
      case 'VMULH':
      case 'VMULHSU':
      case 'VMULHU':
      case 'VDIV':
      case 'VDIVU':
      case 'VREM':
      case 'VREMU':
        return mulDiv(op.slice(1), a, b)
      case 'VBREV':
        return reverseBits(a, 31)
      case 'VBREV8':
        return reverseBits(a, 7)
      case 'VREV8':
        return reverseBytes(a)
      case 'VCLZ':
        return Math.clz32(a)
      case 'VCTZ':
        return a ? 31 - Math.clz32(a & -a) : 32
      case 'VCPOP':
        return (a >>> 0).toString(2).replaceAll('0', '').length
      case 'VAND':
        return a & b
      case 'VANDN':
        return a & ~b
      case 'VOR':
        return a | b
      case 'VXOR':
        return a ^ b
      case 'VMIN':
        return Math.min(a, b)
      case 'VMAX':
        return Math.max(a, b)
      case 'VMINU':
        return a >>> 0 < b >>> 0 ? a : b
      case 'VMAXU':
        return a >>> 0 > b >>> 0 ? a : b
      case 'VSLL':
        return a << b
      case 'VSRL':
        return (a >>> b) | 0
      case 'VSRA':
        return a >> b
      case 'VROL':
        return rol(a, b)
      case 'VROR':
        return ror(a, b)
      default:
        throw Error('无向量运算实现 ' + op)
    }
  })
}
export function atomicResult(name: string, old: number, data: number, size: number) {
  const n = 32 - size * 8,
    x = (data << n) >> n
  switch (name.split('.')[0]) {
    case 'AMOSWAP':
      return x
    case 'AMOADD':
      return (old + x) | 0
    case 'AMOXOR':
      return old ^ x
    case 'AMOOR':
      return old | x
    case 'AMOAND':
      return old & x
    case 'AMOMIN':
      return Math.min(old, x)
    case 'AMOMAX':
      return Math.max(old, x)
    case 'AMOMINU':
      return old >>> 0 < x >>> 0 ? old : x
    case 'AMOMAXU':
      return old >>> 0 > x >>> 0 ? old : x
    default:
      throw Error('无原子运算实现 ' + name)
  }
}
export function csrResult(i: Inst, x: number, cycle: number, completed: number, state: Map<number, number>) {
  const addr = i.word >>> 20
  const old = addr === 0xc00 || addr === 0xc01 ? cycle : addr === 0xc02 ? completed : state.get(addr) || 0
  const op = i.d.name[4],
    v = i.extra?.zimm5 ?? x
  if (addr < 0xc00 && (op === 'W' || v)) state.set(addr, op === 'W' ? v : op === 'S' ? old | v : old & ~v)
  return {
    value: old,
    info:
      'CSR ' +
      hex(addr) +
      ' 旧值为 ' +
      old +
      (addr < 0xc00 ? '，操作后为 ' + (state.get(addr) ?? 0) : '') +
      '。',
  }
}

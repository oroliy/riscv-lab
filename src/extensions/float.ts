// Store raw FLEN=64 register bits so moves, NaNs and memory round-trip losslessly.
import type { Inst } from '../isa.ts'
const view = new DataView(new ArrayBuffer(8))
const box = 0xffffffff00000000n
export const box32 = (bits: number) => box | BigInt(bits >>> 0)
export function floatBits(n: number, single = false) {
  if (Number.isNaN(n)) return single ? box32(0x7fc00000) : 0x7ff8000000000000n
  if (single) {
    view.setFloat32(0, n)
    return box32(view.getUint32(0))
  }
  view.setFloat64(0, n)
  return view.getBigUint64(0)
}
export function floatValue(bits: bigint, single = (bits & box) === box) {
  view.setBigUint64(0, bits)
  if (!single) return view.getFloat64(0)
  return (bits & box) === box ? view.getFloat32(4) : NaN
}
function round(n: number, mode: number) {
  if (mode === 1) return Math.trunc(n)
  if (mode === 2) return Math.floor(n)
  if (mode === 3) return Math.ceil(n)
  if (mode === 4) return Math.sign(n) * Math.round(Math.abs(n))
  const a = Math.floor(n)
  return n - a === 0.5 && a % 2 === 0 ? a : Math.round(n)
}
function classify(v: number, bits: bigint, single: boolean) {
  if (Number.isNaN(v))
    return (single && (bits & box) !== box) || bits & (1n << (single ? 22n : 51n)) ? 512 : 256
  if (!Number.isFinite(v)) return v < 0 ? 1 : 128
  if (v === 0) return Object.is(v, -0) ? 8 : 16
  if (Math.abs(v) < 2 ** (single ? -126 : -1022)) return v < 0 ? 4 : 32
  return v < 0 ? 2 : 64
}
// Align the exact product and addend as integers before the single RNE rounding.
function fused(x: number, y: number, z: number, single: boolean) {
  if (![x, y, z].every(Number.isFinite) || !x || !y) return x * y + z
  function split(v: number) {
    const bits = floatBits(v),
      exp = Number((bits >> 52n) & 2047n)
    const frac = (bits & ((1n << 52n) - 1n)) | (exp ? 1n << 52n : 0n)
    return { n: v < 0 ? -frac : frac, p: (exp || 1) - 1075 }
  }
  const a = split(x),
    b = split(y),
    c = split(z),
    p = Math.min(a.p + b.p, c.p)
  const sum = ((a.n * b.n) << BigInt(a.p + b.p - p)) + (c.n << BigInt(c.p - p))
  if (sum === 0n) return 0
  const abs = sum < 0n ? -sum : sum
  const cut = Math.max(0, abs.toString(2).length - (single ? 24 : 53), (single ? -149 : -1074) - p)
  let top = abs >> BigInt(cut)
  if (cut) {
    const tail = abs - (top << BigInt(cut)),
      half = 1n << BigInt(cut - 1)
    if (tail > half || (tail === half && top & 1n)) top++
  }
  return (sum < 0n ? -1 : 1) * Number(top) * 2 ** (p + cut)
}
export function floatResult(i: Inst, a: bigint, b: bigint, c: bigint, int: number): number | bigint {
  const [op, t, src] = i.d.name.split('.'),
    single = (src || t) === 'S'
  const x = floatValue(a, single),
    y = floatValue(b, single),
    z = floatValue(c, single)
  const output = (n: number) => floatBits(n, t === 'S')
  if (op === 'FCVT') {
    if (t === 'W' || t === 'WU') {
      const unsigned = t === 'WU',
        lo = unsigned ? 0 : -2147483648,
        hi = unsigned ? 4294967295 : 2147483647
      return (Number.isNaN(x) ? hi : Math.min(hi, Math.max(lo, round(x, i.extra!.rm)))) | 0
    }
    return output(src === 'W' ? int : src === 'WU' ? int >>> 0 : x)
  }
  switch (op) {
    case 'FMV':
      return t === 'X' ? Number(BigInt.asIntN(32, a)) : box32(int)
    case 'FADD':
      return output(x + y)
    case 'FSUB':
      return output(x - y)
    case 'FMUL':
      return output(x * y)
    case 'FDIV':
      return output(x / y)
    case 'FSQRT':
      return output(Math.sqrt(x))
    case 'FMADD':
    case 'FMSUB':
    case 'FNMSUB':
    case 'FNMADD':
      return output(
        fused(op.startsWith('FN') ? -x : x, y, op === 'FMSUB' || op === 'FNMADD' ? -z : z, single),
      )
    case 'FSGNJ':
    case 'FSGNJN':
    case 'FSGNJX': {
      const sign = 1n << (single ? 31n : 63n)
      if (single && (a & box) !== box) a = floatBits(NaN, true)
      if (single && (b & box) !== box) b = floatBits(NaN, true)
      return (a & ~sign) | ((op === 'FSGNJ' ? b : op === 'FSGNJN' ? ~b : a ^ b) & sign)
    }
    case 'FMIN':
    case 'FMAX':
      return output(
        Number.isNaN(x) ? y : Number.isNaN(y) ? x : op === 'FMIN' ? Math.min(x, y) : Math.max(x, y),
      )
    case 'FEQ':
      return +(x === y)
    case 'FLT':
      return +(x < y)
    case 'FLE':
      return +(x <= y)
    case 'FCLASS':
      return classify(x, a, single)
    default:
      throw Error('无浮点运算实现 ' + op)
  }
}

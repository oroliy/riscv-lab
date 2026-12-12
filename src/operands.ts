// Shared register names, operand parsing and bit formatting.
export const abi =
  'zero ra sp gp tp t0 t1 t2 s0 s1 a0 a1 a2 a3 a4 a5 a6 a7 s2 s3 s4 s5 s6 s7 s8 s9 s10 s11 t3 t4 t5 t6'.split(
    ' ',
  )
export const roles = [
  '常量 0',
  '返回地址',
  '栈指针',
  '全局指针',
  '线程指针',
  ...Array(3).fill('临时寄存器'),
  '保存寄存器 / 帧指针 fp',
  '保存寄存器',
  '参数 / 返回值',
  '参数 / 返回值',
  ...Array(6).fill('函数参数'),
  ...Array(10).fill('保存寄存器'),
  ...Array(4).fill('临时寄存器'),
]
export const hex = (n: number) => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(8, '0')
export const bits = (n: number, width = 32) => (n >>> 0).toString(2).padStart(width, '0').slice(-width)
export function register(s: string) {
  const n = s === 'fp' ? 8 : /^x([0-9]|[12][0-9]|3[01])$/.test(s) ? Number(s.slice(1)) : abi.indexOf(s)
  if (n < 0) throw Error('无效寄存器 ' + (s || '，请输入 x0 到 x31 或 ABI 名称'))
  return n
}
export function immediate(s: string, width: number, aligned = false, upper = false) {
  if (!/^[+-]?(0x[\da-f]+|0b[01]+|\d+)$/.test(s)) throw Error('无效立即数或未定义的标签 ' + s)
  const n = Number(s.replace(/^[+-]/, '')) * (s.startsWith('-') ? -1 : 1)
  const min = width === 5 ? 0 : -(2 ** (width - 1))
  const max = 2 ** (upper || width === 5 ? width : width - 1) - 1
  if (n < min || n > max) throw Error('立即数范围为 ' + min + ' 到 ' + max)
  if (aligned && n & 1) throw Error('分支和跳转偏移量必须是 2 的倍数')
  return n
}
export const fpAbi =
  'ft0 ft1 ft2 ft3 ft4 ft5 ft6 ft7 fs0 fs1 fa0 fa1 fa2 fa3 fa4 fa5 fa6 fa7 fs2 fs3 fs4 fs5 fs6 fs7 fs8 fs9 fs10 fs11 ft8 ft9 ft10 ft11'.split(
    ' ',
  )
export function bankReg(s: string, bank: 'x' | 'f' | 'v') {
  if (bank === 'x') return register(s)
  const i =
    s[0] === bank && /^(?:[0-9]|[12][0-9]|3[01])$/.test(s.slice(1))
      ? +s.slice(1)
      : bank === 'f'
        ? fpAbi.indexOf(s)
        : -1
  if (i < 0) throw Error('请输入 ' + bank + '0 到 ' + bank + '31 范围的寄存器')
  return i
}
export function address(s: string) {
  const m = /^([^()]*?)\s*\(\s*(\w+)\s*\)$/.exec(s)
  if (!m) throw Error('地址请使用 偏移量(寄存器) 格式，如 8(x2)')
  return { base: register(m[2]), offset: immediate(m[1] || '0', 12) }
}

// Independent assembler check. Requires Node 24 and RISC-V GNU binutils 2.44+.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { all, assemble, example, lengthOf } from '../src/isa.ts'

const prefix = process.env.CROSS_COMPILE ?? 'riscv64-unknown-elf-'
const extensions = [
  'imafdqcvh',
  'zicsr',
  'zifencei',
  'zba',
  'zbb',
  'zbc',
  'zbs',
  'zbkb',
  'zbkx',
  'zicond',
  'zfh',
  'zfa',
  'zcb',
  'zkne',
  'zknd',
  'zknh',
  'zksed',
  'zksh',
  'zicbom',
  'zicboz',
  'zicbop',
  'zawrs',
  'zacas',
  'zabha',
  'zihintpause',
  'zihintntl',
  'svinval',
  'zvbb',
  'zvbc',
  'zvkned',
  'zvknhb',
  'zvksed',
  'zvksh',
  'zvkg',
  'zfbfmin',
  'zvfbfmin',
  'zvfbfwma',
].join('_')
const cwd = mkdtempSync(join(tmpdir(), 'riscv-lab-'))
try {
  for (const def of all) {
    const arch = (def.rv64 ? 'rv64' : 'rv32') + extensions
    const line = example(def)
    let source = line.toLowerCase()
    // Branch operands in this app are byte offsets relative to the current PC.
    if (/^(c\.)?(beq|bne|blt|bge|j( |al ))/.test(source)) source = source.replace(/ (\d+)$/, ' .+$1')
    if (lengthOf(def) === 4) source = '.option norvc\n' + source
    writeFileSync(join(cwd, 'test.s'), source + '\n')
    execFileSync(prefix + 'as', ['-march=' + arch, 'test.s', '-o', 'test.o'], { cwd })
    execFileSync(prefix + 'objcopy', ['-j', '.text', '-Obinary', 'test.o', 'test.bin'], { cwd })
    const expected = readFileSync(join(cwd, 'test.bin')).readUIntLE(0, lengthOf(def))
    assert.equal(assemble(line).word, expected, line)
  }
  console.log('GNU as matched all ' + all.length + ' examples.')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}

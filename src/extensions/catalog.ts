import type { Def } from '../isa.ts'

// Shared encodings should have a single detail page even when they belong to
// multiple standard subsets. Group membership only applies to the entries here.
export function memberships({ ext, name }: Def) {
  const groups = [ext]
  if (ext === 'C') groups.push(/^C\.F[LS]W/.test(name) ? 'Zcf' : /^C\.F[LS]D/.test(name) ? 'Zcd' : 'Zca')
  if ((ext === 'M' || ext === 'RV64M') && name.startsWith('MUL')) groups.push('Zmmul')
  if (ext === 'A') groups.push(/^(LR|SC)\./.test(name) ? 'Zalrsc' : 'Zaamo')
  if (ext === 'Zfh' && /^(FLH|FSH|FMV\.[XH]\.[HX]|FCVT\.(H\.[SDQ]|[SDQ]\.H))$/.test(name))
    groups.push('Zfhmin')
  if (['Zba', 'Zbb', 'Zbs'].includes(ext)) groups.push('B')
  if (['I', 'M', 'A', 'F', 'D', 'RV64I', 'RV64M', 'Zicsr', 'Zifencei'].includes(ext)) groups.push('G')
  if (ext === 'Zbb' && /^(ANDN|ORN|XNOR|ROLW?|RORI?W?|REV8)$/.test(name)) groups.push('Zbkb')
  if (ext === 'Zbc' && name !== 'CLMULR') groups.push('Zbkc')
  if (ext === 'Zknd' && name.startsWith('AES64KS')) groups.push('Zkne')
  if (ext === 'Zvknha') groups.push('Zvknhb')
  if (ext === 'Zvbb' && /^V(ANDN|BREV8|REV8|ROL|ROR)\./.test(name)) groups.push('Zvkb')
  const scalar = groups.some((e) => ['Zbkb', 'Zbkc', 'Zbkx'].includes(e))
  if (scalar || ['Zkne', 'Zknd', 'Zknh'].includes(ext)) groups.push('Zkn', 'Zk')
  if (scalar || ['Zksed', 'Zksh'].includes(ext)) groups.push('Zks')
  if (groups.includes('Zvkb') || ['Zvkned', 'Zvknha'].includes(ext)) groups.push('Zvkn')
  if (groups.includes('Zvkb') || ['Zvksed', 'Zvksh'].includes(ext)) groups.push('Zvks')
  return groups
}

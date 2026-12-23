import { readFile } from 'node:fs/promises'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'

export async function pageReadImport() {
  const file = new URL('../../src/composables/usePageRead.ts', import.meta.url)
  const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  const js = outputText.replace(/from ['"]vue['"]/g, `from '${import.meta.resolve('vue')}'`)
  return ['@/composables/usePageRead', `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`]
}

export async function listUiImports() {
  const pairs = []
  for (const name of ['FpPagination', 'FpListState', 'FpPagedList']) {
    const file = new URL(`../../src/components/${name}.vue`, import.meta.url)
    const { descriptor } = parse(await readFile(file, 'utf8'))
    const { content } = compileScript(descriptor, { id: name, inlineTemplate: true })
    const { outputText } = ts.transpileModule(content, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    })
    let js = outputText.replace(/from ['"]vue['"]/g, `from '${import.meta.resolve('vue')}'`)
    for (const [key, value] of pairs) js = js.replace(key, value)
    pairs.push([`@/components/${name}.vue`, `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`])
  }
  return [...pairs, await pageReadImport()]
}

import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'

export const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const components = moduleUrl('export default { inheritAttrs: false, render: () => null }')
const itemHint = new URL('../../src/components/cultivation/itemHint.ts', import.meta.url).href
const cultivationImages = new URL('../../src/utils/cultivationImages.ts', import.meta.url).href
registerHooks({ resolve(specifier, context, next) {
  if (specifier === '@/utils/cultivationImages') return { url: cultivationImages, shortCircuit: true }
  return next(specifier, context)
} })
export async function moduleFrom(file, aliases = {}) {
  const paths = new URL('../../src/components/cultivation/pathDetails.ts', import.meta.url).href
  const imports = { '@/utils/time': new URL('../../src/utils/time.ts', import.meta.url).href, '../../utils/cultivationImages.ts': cultivationImages, './useSparReport': new URL('../../src/components/cultivation/useSparReport.ts', import.meta.url).href, './itemHint': itemHint, './pathDetails': paths, '@/components/cultivation/pathDetails': paths,
    '@/composables/useDialog': new URL('../../src/composables/useDialog.ts', import.meta.url).href,
    '@/components/cultivation/materialDescription': new URL('../../src/components/cultivation/materialDescription.ts', import.meta.url).href,
    '@/components/cultivation/inventoryPill': new URL('../../src/components/cultivation/inventoryPill.ts', import.meta.url).href,
    './inventoryPill': new URL('../../src/components/cultivation/inventoryPill.ts', import.meta.url).href,
    './gearBattleReport': new URL('../../src/components/cultivation/gearBattleReport.ts', import.meta.url).href,
    '@/components/cultivation/quantity': new URL('../../src/components/cultivation/quantity.ts', import.meta.url).href,
    './quantity': new URL('../../src/components/cultivation/quantity.ts', import.meta.url).href,
    '@/components/pets/animations': new URL('../../src/components/pets/animations.ts', import.meta.url).href,
    '@/components/cultivation/encounterPages': new URL('../../src/components/cultivation/encounterPages.ts', import.meta.url).href, ...aliases }
  let source = await readFile(file, 'utf8')
  if (file.endsWith('.vue')) {
    const { descriptor } = parse(source, { filename: file })
    source = compileScript(descriptor, { id: file, inlineTemplate: true }).content
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  return moduleUrl(outputText.replaceAll('import.meta.env.SSR', 'false').replace(
    /from (['"])([^'"]+)\1/g, (_, quote, path) => 'from ' + quote
      + (imports[path] ?? (path.endsWith('.vue') ? components : import.meta.resolve(path))) + quote,
  ))
}

export async function inventoryPanelModule() {
  const dir = 'src/components/cultivation/'
  return moduleFrom(dir + 'InventoryPanel.vue', {
    './WorkshopTabs.vue': await moduleFrom(dir + 'WorkshopTabs.vue'),
    '@/components/FpPagination.vue': await moduleFrom('src/components/FpPagination.vue'),
    './PillIcon.vue': await moduleFrom(dir + 'PillIcon.vue', { './itemArt': await moduleFrom(dir + 'itemArt.ts') }),
    './MaterialIcon.vue': await moduleFrom(dir + 'MaterialIcon.vue'),
    './materialDescription': await moduleFrom(dir + 'materialDescription.ts'),
    './inventoryPill': await moduleFrom(dir + 'inventoryPill.ts'),
  })
}

export async function equipmentPanelModule(api, avatar) {
  const dir = 'src/components/cultivation/'
  const materials = await moduleFrom(dir + 'materialDescription.ts')
  const details = await moduleFrom(dir + 'gearDetails.ts', { './materialDescription': materials })
  const materialCost = await moduleFrom(dir + 'MaterialCost.vue', { './materialDescription': materials })
  const art = { './itemArt': await moduleFrom(dir + 'itemArt.ts'), './paperDoll': await moduleFrom(dir + 'paperDoll.ts') }
  return moduleFrom(dir + 'EquipmentPanel.vue', {
    './PointsPaymentDialog.vue': await moduleFrom(dir + 'PointsPaymentDialog.vue'),
    './CultivationPathPanel.vue': await moduleFrom(dir + 'CultivationPathPanel.vue', { '@/api/v3-cultivation': api, './gearDetails': details, './MaterialCost.vue': materialCost }),
    './WorkshopTabs.vue': await moduleFrom(dir + 'WorkshopTabs.vue'),
    './MaterialCost.vue': materialCost,
    './gearDetails': details, './materialDescription': materials,
    './GearFittingMirror.vue': await moduleFrom(dir + 'GearFittingMirror.vue', {
      ...art, './CultivationLook.vue': await moduleFrom(dir + 'CultivationLook.vue', avatar ? { ...art, './CultivationAvatar.vue': avatar } : art),
    }),
    './SparPanel.vue': await moduleFrom(dir + 'SparPanel.vue', { '@/api/v3-cultivation': api, './gearDetails': details }),
    './PetSparPanel.vue': await moduleFrom(dir + 'PetSparPanel.vue', { '@/api/v3-cultivation': api, './gearDetails': details }),
  })
}

export async function trialPanelModule() {
  const dir = 'src/components/cultivation/'
  return moduleFrom(dir + 'TrialPanel.vue', {
    './PillIcon.vue': await moduleFrom(dir + 'PillIcon.vue', { './itemArt': await moduleFrom(dir + 'itemArt.ts') }),
    './materialDescription': await moduleFrom(dir + 'materialDescription.ts'),
    './inventoryPill': await moduleFrom(dir + 'inventoryPill.ts'),
  })
}

// jsdom does not implement opening and closing a native modal.
export function installWorkspaceDialog(window) {
  const prototype = window.HTMLDialogElement.prototype
  prototype.showModal ??= function () {
    this.open = true
    this.querySelector('[autofocus]')?.focus()
  }
  prototype.close ??= function () { this.open = false }
}

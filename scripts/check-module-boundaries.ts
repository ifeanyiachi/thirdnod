import { readdir, readFile } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

type Violation = {
  file: string
  importPath: string
  reason: string
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const modulesRoot = join(projectRoot, 'src', 'modules')
const moduleNames = new Set([
  'shared',
  'identity',
  'workspaces',
  'recognition',
  'commerce',
  'notifications',
  'analytics',
  'platform',
])

async function listTypeScriptFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await listTypeScriptFiles(path))
    else if (['.ts', '.tsx'].includes(extname(entry.name)) && !entry.name.endsWith('.test.ts')) files.push(path)
  }
  return files
}

function moduleNameForPath(path: string) {
  const rel = relative(modulesRoot, path).split('\\').join('/')
  return rel.split('/')[0]
}

function layerForPath(path: string) {
  const rel = relative(modulesRoot, path).split('\\').join('/')
  if (rel === 'composition-root.ts') return 'composition-root'
  if (rel.startsWith('shared/')) return 'shared'
  if (rel.endsWith('/public.ts')) return 'public'
  if (rel.includes('/domain/')) return 'domain'
  if (rel.includes('/application/')) return 'application'
  if (rel.includes('/infrastructure/')) return 'infrastructure'
  return 'module-root'
}

function resolveModuleImport(importPath: string, importingFile: string) {
  if (importPath.startsWith('@/modules/')) return join(projectRoot, 'src', importPath.slice('@/'.length))
  if (importPath.startsWith('./') || importPath.startsWith('../')) return resolve(dirname(importingFile), importPath)
  return null
}

function checkImport(importPath: string, file: string): Violation | null {
  const importedPath = resolveModuleImport(importPath, file)
  if (!importedPath) return null

  const importingModule = moduleNameForPath(file)
  const importedModule = moduleNameForPath(importedPath)
  if (importingModule === 'shared' && importedModule !== 'shared') {
    return { file, importPath, reason: 'shared kernel cannot depend on a product module' }
  }
  if (importedModule === 'shared' || !moduleNames.has(importedModule) || importingModule === importedModule) return null

  const layer = layerForPath(file)
  if (layer === 'composition-root') return null
  return { file, importPath, reason: `${layer} code cannot import another module (${importedModule})` }
}

export async function findModuleBoundaryViolations(root = modulesRoot): Promise<Violation[]> {
  const files = await listTypeScriptFiles(root)
  const violations: Violation[] = []
  const importPattern = /\b(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g

  for (const file of files) {
    const source = await readFile(file, 'utf8')
    for (const match of source.matchAll(importPattern)) {
      const violation = checkImport(match[1], file)
      if (violation) violations.push(violation)
    }
  }
  return violations
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const violations = await findModuleBoundaryViolations()
  if (violations.length > 0) {
    for (const violation of violations) {
      console.error(`${relative(projectRoot, violation.file)} imports ${violation.importPath}: ${violation.reason}`)
    }
    process.exitCode = 1
  } else {
    console.log('Module boundary check passed.')
  }
}

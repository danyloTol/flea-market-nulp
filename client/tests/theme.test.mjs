import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/utils/theme.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'theme.ts')
const themeModule = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('isThemePreference accepts only light, dark, or system', () => {
  assert.equal(themeModule.isThemePreference('light'), true)
  assert.equal(themeModule.isThemePreference('dark'), true)
  assert.equal(themeModule.isThemePreference('system'), true)
  assert.equal(themeModule.isThemePreference('midnight'), false)
  assert.equal(themeModule.isThemePreference(null), false)
})

test('resolveTheme respects explicit choices and falls back to system preference', () => {
  assert.equal(themeModule.resolveTheme('light', true), 'light')
  assert.equal(themeModule.resolveTheme('dark', false), 'dark')
  assert.equal(themeModule.resolveTheme('system', true), 'dark')
  assert.equal(themeModule.resolveTheme('system', false), 'light')
})

test('readStoredTheme reads valid storage preference and defaults to light', () => {
  assert.equal(themeModule.readStoredTheme({ getItem: () => 'dark' }), 'dark')
  assert.equal(themeModule.readStoredTheme({ getItem: () => 'system' }), 'system')
  assert.equal(themeModule.readStoredTheme({ getItem: () => 'invalid' }), 'light')
  assert.equal(themeModule.readStoredTheme({
    getItem: () => {
      throw new Error('storage blocked')
    },
  }), 'light')
  assert.equal(themeModule.readStoredTheme(null), 'light')
})

test('applyThemeToDocument toggles dark class and colorScheme on root element', () => {
  const classes = new Set()
  const root = {
    style: { colorScheme: '' },
    classList: {
      toggle(name, force) {
        if (force) classes.add(name)
        else classes.delete(name)
      },
    },
  }

  themeModule.applyThemeToDocument('dark', root)
  assert.equal(classes.has('dark'), true)
  assert.equal(root.style.colorScheme, 'dark')

  themeModule.applyThemeToDocument('light', root)
  assert.equal(classes.has('dark'), false)
  assert.equal(root.style.colorScheme, 'light')
})

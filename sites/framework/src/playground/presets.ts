import { enPlaygroundPresets } from '../i18n/playground-en.js'

export type PlaygroundPresetId = 'counter' | 'static-card' | 'dynamic-list' | 'error-demo'

export interface PlaygroundPresetMeta {
  id: PlaygroundPresetId
  label: string
  chip: string
  summary: string
  docSlug: string
  docLabel: string
}

const ZH_PRESET_METAS: PlaygroundPresetMeta[] = [
  {
    id: 'counter',
    label: '计数器',
    chip: '',
    summary: '标量 ref、computed、@click 和 <style scoped> 经 0 B 共享运行时擦除编译为原生 ESM。',
    docSlug: 'reactivity',
    docLabel: '轻响应式指南',
  },
  {
    id: 'static-card',
    label: '纯静态卡片',
    chip: '0 B JS',
    summary: '静态常量数组与 v-for 在编译期直接展开为纯 HTML，产出 0 B JS。',
    docSlug: 'syntax',
    docLabel: '静态语法指南',
  },
  {
    id: 'dynamic-list',
    label: '动态列表',
    chip: '',
    summary: '综合体验 v-model、v-for、v-if / v-else 与惰性 Proxy 响应式内核。',
    docSlug: 'reactivity',
    docLabel: '轻响应式指南',
  },
  {
    id: 'error-demo',
    label: '报错体验',
    chip: '',
    summary: '故意使用禁止的生命周期钩子，触发带行列号与修复建议的编译诊断。',
    docSlug: 'troubleshooting',
    docLabel: '编译边界与错误码',
  },
]

export function getPlaygroundPresetMeta(isEn: boolean): PlaygroundPresetMeta[] {
  if (!isEn) return ZH_PRESET_METAS
  return ZH_PRESET_METAS.map((item) => {
    const en = enPlaygroundPresets[item.id]
    return {
      ...item,
      label: en?.label ?? item.label,
      chip: en?.chip ?? '',
      summary: en?.summary ?? item.summary,
      docLabel: en?.docLabel ?? item.docLabel,
    }
  })
}

export function findPlaygroundPresetMeta(
  presetId: string,
  isEn: boolean,
): PlaygroundPresetMeta | undefined {
  return getPlaygroundPresetMeta(isEn).find((item) => item.id === presetId)
}

export const DEFAULT_PRESET_ID: PlaygroundPresetId = 'counter'

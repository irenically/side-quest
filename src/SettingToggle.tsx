import type { ComponentProps } from 'react'

type SettingToggleProps = Omit<ComponentProps<'input'>, 'type' | 'children' | 'className'> & {
  label: string
}

export function SettingToggle({ label, ...input }: SettingToggleProps) {
  return (
    <label className="setting-toggle">
      <span>{label}</span>
      <input {...input} type="checkbox" className="toggle-control" />
    </label>
  )
}

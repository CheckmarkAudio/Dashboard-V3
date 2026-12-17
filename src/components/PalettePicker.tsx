import { Check, Headphones, Mic, FolderOpen, Disc3, SlidersHorizontal, Music2 } from 'lucide-react'
import { useAppearance } from '../contexts/AppearanceContext'
import { palettes } from '../lib/appearance'
import fuzz from '../../desktop/companions/Fuzz.svg'

const artwork = [Headphones, Mic, Disc3, FolderOpen, Music2, SlidersHorizontal]

export default function PalettePicker({ compact = false }: { compact?: boolean }) {
  const { palette, setPalette } = useAppearance()
  const check = <span className="palette-check"><Check size={compact ? 10 : 14} strokeWidth={3} aria-hidden="true"/></span>
  return <section className={compact ? 'palette-picker is-compact' : 'palette-picker'} aria-label="Workspace colors">
    <div className="palette-heading">
      <h2>Color theme</h2>
      {compact ? <span>{palettes.find(p => p.id === palette)?.name}</span>
        : <span>Applies immediately on this device</span>}
    </div>
    <div className="palette-options">
      {palettes.map(({ id, name, note }) =>
        <button key={id} type="button" aria-label={name} title={name} className="palette-option focus-ring"
          aria-pressed={palette === id} onClick={() => setPalette(id)}>
          <span className="palette-preview" data-palette={id} aria-hidden="true">
            {!compact && <span className="palette-rail"><i/><i/><i/><i/></span>}
            <span className="palette-tiles">
              {artwork.map((Icon, i) => <span key={i} data-workbench-tone={i}>
                {!compact && (id === 'headliner' && i === 0 ? <img src={fuzz} alt="" /> : <Icon size={16}/>)}
              </span>)}
            </span>
          </span>
          {!compact && <span className="palette-caption"><strong>{name}{palette === id && check}</strong><span>{note}</span></span>}
          {compact && palette === id && check}
        </button>)}
    </div>
  </section>
}

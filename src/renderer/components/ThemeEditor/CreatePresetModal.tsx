import {useEffect, useMemo, useState} from 'react'
import type {ProjectTheme, ThemeColors} from '../../store/types'
import ColorField from './ColorField'
import './CreatePresetModal.css'

const COLOR_FIELDS: { key: keyof ThemeColors; label: string }[] = [
    {key: 'primary', label: 'Primary'},
    {key: 'secondary', label: 'Secondary'},
    {key: 'accent', label: 'Accent'},
    {key: 'background', label: 'Background'},
    {key: 'surface', label: 'Surface'},
    {key: 'text', label: 'Text'},
    {key: 'textMuted', label: 'Text Muted'},
    {key: 'border', label: 'Border'},
    {key: 'success', label: 'Success'},
    {key: 'warning', label: 'Warning'},
    {key: 'danger', label: 'Danger'}
];

export default function CreatePresetModal({
                                              isOpen,
                                              initialTheme,
                                              onClose,
                                              onCreate
                                          }: {
    isOpen: boolean
    initialTheme: ProjectTheme
    onClose: () => void
    onCreate: (name: string, colors: ThemeColors) => void
}): JSX.Element | null {
    const [name, setName] = useState('');
    const [colors, setColors] = useState<ThemeColors>(initialTheme.colors);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setName('');
        setColors(initialTheme.colors);
        setError(null);
    }, [initialTheme.colors, isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            onClose()
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true)
    }, [isOpen, onClose]);

    const previewColors = useMemo(
        () => COLOR_FIELDS.map(({key, label}) => ({key, label, value: colors[key]})),
        [colors]
    );

    if (!isOpen) return null;

    const handleCreate = () => {
        const trimmed = name.trim();
        if (!trimmed) {
            setError('Preset name is required.');
            return
        }
        onCreate(trimmed, colors);
        onClose()
    };

    return (
        <div className="create-preset-overlay" onClick={onClose}>
            <div className="create-preset-dialog" data-tutorial="create-preset-dialog"
                 onClick={(e) => e.stopPropagation()}>
                <div className="create-preset-header">
                    <h3>Create Theme Preset</h3>
                </div>

                <div className="create-preset-body">
                    <div className="create-preset-manual">
                        <div className="theme-color-grid">
                            {COLOR_FIELDS.map(({key, label}) => (
                                <ColorField
                                    key={key}
                                    label={label}
                                    value={colors[key]}
                                    onChange={(value) => setColors((prev) => ({...prev, [key]: value}))}
                                />
                            ))}
                        </div>

                        <div className="create-preset-preview" aria-label="Color preview strip">
                            {previewColors.map(({key, label, value}) => (
                                <div
                                    key={key}
                                    className="create-preset-preview-swatch"
                                    title={`${label}: ${value}`}
                                    style={{backgroundColor: value}}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="theme-field">
                        <label className="theme-field-label">Preset Name</label>
                        <input
                            className="theme-field-input"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="My preset name"
                            autoFocus
                        />
                    </div>

                    {error && <div className="create-preset-error">{error}</div>}
                </div>

                <div className="create-preset-footer">
                    <button className="theme-btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        className="theme-btn theme-btn-primary"
                        onClick={handleCreate}
                        disabled={!name.trim()}
                    >
                        Save Preset
                    </button>
                </div>
            </div>
        </div>
    )
}

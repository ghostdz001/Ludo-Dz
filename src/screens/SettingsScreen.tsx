import { useState } from 'react';
import type { Translations } from '../i18n/translations';
import type { AppSettings, Lang, ScreenId } from '../lib/types';
import { getCharacterById, type GameCharacter } from '../data/characters';
import { CharacterArt } from '../components/CharacterArt';
import { playClick } from '../lib/sound';
import { Icon } from '../components/Icon';
import { Badge, Panel, ScreenHeader, Toggle } from '../components/ui';
import { cn } from '../lib/cn';

const LANGS: Array<{ value: Lang; labelKey: 'langAr' | 'langFr' | 'langEn' }> = [
  { value: 'ar', labelKey: 'langAr' },
  { value: 'fr', labelKey: 'langFr' },
  { value: 'en', labelKey: 'langEn' },
];

function SettingRow({
  title,
  desc,
  checked,
  onToggle,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onToggle: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div>
        <p className="font-extrabold text-cream-50">{title}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-cream-200/70">{desc}</p>
      </div>
      <Toggle checked={checked} onChange={onToggle} label={title} />
    </div>
  );
}

export function SettingsScreen({
  t,
  lang = 'ar',
  character = getCharacterById('fares-alger'),
  settings,
  onChange,
  onResetAll,
  onNavigate,
}: {
  t: Translations;
  lang?: Lang;
  character?: GameCharacter;
  settings: AppSettings;
  onChange: (s: AppSettings) => void;
  onResetAll: () => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const patch = (p: Partial<AppSettings>) => onChange({ ...settings, ...p });

  const toggleSound = (v: boolean) => {
    patch({ sound: v });
    if (v) window.setTimeout(playClick, 30);
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    onResetAll();
    setConfirmReset(false);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 3000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <ScreenHeader
        title={t.settingsTitle}
        subtitle={t.settingsSubtitle}
        icon={<Icon name="gear" className="h-7 w-7" />}
        onBack={() => onNavigate('home')}
        backLabel={t.back}
      />

      <Panel className="animate-fade-up p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-black text-cream-50">
          <Icon name="globe" className="h-5 w-5 text-gold-400" />
          {t.langLabel}
        </h2>
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-night-900/80 p-1.5" role="radiogroup" aria-label={t.langLabel}>
          {LANGS.map((l) => (
            <button
              key={l.value}
              type="button"
              role="radio"
              aria-checked={settings.lang === l.value}
              onClick={() => patch({ lang: l.value })}
              className={cn(
                'rounded-xl py-3 font-extrabold transition',
                settings.lang === l.value
                  ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop'
                  : 'text-cream-200/75 hover:bg-cream-100/10 hover:text-cream-50',
              )}
            >
              {t[l.labelKey]}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-cream-200/60">
          <span className="dz-ltr font-bold text-gold-400">{settings.lang.toUpperCase()}</span>
          {' — '}
          {settings.lang === 'ar' ? 'RTL' : 'LTR'}
        </p>
      </Panel>

      <Panel className="animate-fade-up p-6" >
        <div className="divide-y divide-cream-100/8">
          <SettingRow title={t.soundLabel} desc={t.soundDesc} checked={settings.sound} onToggle={toggleSound} />
          <SettingRow title={t.musicLabel} desc={t.musicDesc} checked={settings.music} onToggle={(v) => patch({ music: v })} />
          <SettingRow title={t.hapticsLabel} desc={t.hapticsDesc} checked={settings.haptics} onToggle={(v) => patch({ haptics: v })} />
          <SettingRow title={t.motionLabel} desc={t.motionDesc} checked={settings.reducedMotion} onToggle={(v) => patch({ reducedMotion: v })} />
          <div className="py-4">
            <p className="font-black text-cream-50">{t.speedLabel}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-cream-200/60">{t.speedDesc}</p>
            <div
              className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-night-950/60 p-1"
              role="radiogroup"
              aria-label={t.speedLabel}
            >
              {(['slow', 'normal', 'fast'] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  role="radio"
                  aria-checked={settings.gameSpeed === sp}
                  onClick={() => patch({ gameSpeed: sp })}
                  className={cn(
                    'rounded-xl py-2.5 text-sm font-extrabold transition',
                    settings.gameSpeed === sp
                      ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop'
                      : 'text-cream-200/75 hover:bg-cream-100/10 hover:text-cream-50',
                  )}
                >
                  {sp === 'slow' ? t.speedSlow : sp === 'normal' ? t.speedNormal : t.speedFast}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      {/* Phase 2: active character theme readout */}
      <Panel className="animate-fade-up p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[var(--theme-line)] shadow-dz-pop">
            <CharacterArt character={character} />
          </div>
          <div className="min-w-52 flex-1">
            <h2 className="font-black text-cream-50">{t.settingsThemeTitle}</h2>
            <p className="text-sm font-extrabold text-[var(--theme-accent)]">{character.name[lang]}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-cream-200/70">{t.settingsThemeDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('characters')}
            className="rounded-2xl border border-cream-100/20 bg-cream-100/5 px-5 py-3 text-sm font-extrabold text-cream-100 transition hover:bg-cream-100/10"
          >
            {t.changeCharacter}
          </button>
        </div>
      </Panel>

      <Panel className="animate-fade-up border-dzred-500/30 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-52 flex-1">
            <h2 className="flex items-center gap-2 font-black text-cream-50">
              <Icon name="trash" className="h-5 w-5 text-red-300" />
              {t.resetTitle}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-cream-200/70">{t.resetDesc}</p>
            {resetDone ? (
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-300" role="status">
                <Icon name="check" className="h-4 w-4" /> {t.resetDone}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleReset}
            className={cn(
              'inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-extrabold transition active:scale-[0.98]',
              confirmReset
                ? 'bg-dzred-500 text-white shadow-dz-pop hover:bg-dzred-400'
                : 'border border-dzred-400/50 bg-dzred-500/10 text-red-200 hover:bg-dzred-500/20',
            )}
          >
            <Icon name="trash" className="h-5 w-5" />
            {confirmReset ? t.resetConfirm : t.resetButton}
          </button>
        </div>
        <div className="mt-4">
          <Badge tone="muted">LocalStorage · ludo-dz:* · v1</Badge>
        </div>
      </Panel>
    </div>
  );
}

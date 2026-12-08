import { useState } from 'react';
import Toggle from '../Toggle';
import ColorPickerButton from '../ColorPickerButton';
import ModeSwitcher from '../ModeSwitcher';
import HelpButton from '../HelpButton';
import ShortcutHelpDialog from '../ShortcutHelpDialog';
import LanguageSwitcher from '../LanguageSwitcher';
import GitHubButton from '../GitHubButton';
import logo from '../../assets/logo.png';
import { useI18n } from '../../i18n';

interface VideoTopNavProps {
  histogramEnabled: boolean;
  onHistogramToggle: () => void;
  colorPickerEnabled: boolean;
  colorPickerDisabled: boolean;
  onColorPickerToggle: () => void;
  onWatermarkClick: () => void;
  annotationActive: boolean;
  onAnnotationToggle: () => void;
  blindActive: boolean;
  onBlindToggle: () => void;
  wipeActive: boolean;
  onWipeToggle: () => void;
  freeActive: boolean;
  onFreeToggle: () => void;
}

function VideoTopNav({
  histogramEnabled,
  onHistogramToggle,
  colorPickerEnabled,
  colorPickerDisabled,
  onColorPickerToggle,
  onWatermarkClick,
  annotationActive,
  onAnnotationToggle,
  blindActive,
  onBlindToggle,
  wipeActive,
  onWipeToggle,
  freeActive,
  onFreeToggle,
}: VideoTopNavProps) {
  const { t } = useI18n();
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <header className="h-12 shrink-0 flex items-center justify-between px-3 bg-[#252525] border-b border-[#3c3c3c]">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <img src={logo} alt="" className="w-6 h-6 rounded" />
          <span className="text-base text-[#e0e0e0]">{t('brand.name')}</span>
          <span
            className="text-xs px-1.5 py-0.5 rounded"
            style={{ color: '#9a4eff', backgroundColor: 'rgba(154,78,255,0.15)' }}
          >
            {t('brand.video')}
          </span>
        </div>
        <div className="w-px h-5 bg-[#3c3c3c]" />
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={onWatermarkClick}
            title={t('nav.watermarkTip')}
            className="text-sm text-[#888888] hover:text-[#e0e0e0] cursor-pointer select-none px-2 py-1 rounded hover:bg-[#2b2b2b]"
          >
            {t('nav.watermark')}
          </button>
          <Toggle
            checked={histogramEnabled}
            onChange={onHistogramToggle}
            color="#4a9eff"
            label={t('nav.histogram')}
            title={t('nav.histogramTip')}
          />
          <Toggle
            checked={freeActive}
            onChange={onFreeToggle}
            color="#4a9eff"
            label={t('nav.free')}
            title={t('nav.freeTip')}
          />
          <Toggle
            checked={wipeActive}
            onChange={onWipeToggle}
            color="#4a9eff"
            label={t('nav.wipe')}
            title={t('nav.wipeTip')}
          />
          <Toggle
            checked={annotationActive}
            onChange={onAnnotationToggle}
            color="#4a9eff"
            label={t('nav.annotation')}
            title={t('nav.annotationTip')}
          />
          <Toggle
            checked={blindActive}
            onChange={onBlindToggle}
            color="#ff8c00"
            label={t('nav.blind')}
            title={t('nav.blindTip')}
          />
          <ColorPickerButton
            active={colorPickerEnabled}
            disabled={colorPickerDisabled}
            onClick={onColorPickerToggle}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <LanguageSwitcher />
        <ModeSwitcher />
        <HelpButton onClick={() => setHelpOpen(true)} />
        <GitHubButton />
      </div>
      {helpOpen && (
        <ShortcutHelpDialog mode="video" onClose={() => setHelpOpen(false)} />
      )}
    </header>
  );
}

export default VideoTopNav;

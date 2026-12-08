import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import TopNav from '../components/TopNav';
import Sidebar from '../components/Sidebar';
import ThumbnailPanel from '../components/ThumbnailPanel';
import ImageCompareArea from '../components/ImageCompareArea';
import WatermarkDialog from '../components/WatermarkDialog';
import BlindEvalSetupDialog from '../components/BlindEvalSetupDialog';
import BlindEvalBar from '../components/BlindEvalBar';
import BlindEvalInfoDialog from '../components/BlindEvalInfoDialog';
import BlindEvalResultDialog from '../components/BlindEvalResultDialog';
import AnnotationSetupDialog from '../components/AnnotationSetupDialog';
import AnnotationBar from '../components/AnnotationBar';
import AnnotationInfoDialog from '../components/AnnotationInfoDialog';
import { useImageCompare } from '../hooks/useImageCompare';
import { useImagePrefetch } from '../hooks/useImagePrefetch';
import { useFolderTree } from '../hooks/useFolderTree';
import { useWatermark } from '../hooks/useWatermark';
import {
  FREE_IMAGE_WATERMARK_KEY,
  IMAGE_WATERMARK_KEY,
} from '../utils/watermarkStorage';
import { IMAGE_TREE_KEY } from '../utils/treeStorage';
import { showAlert, showConfirm } from '../dialog/store';

export default function ImageComparePage() {
  const { t, lang } = useI18n();
  const compare = useImageCompare();
  const tree = useFolderTree(IMAGE_TREE_KEY);
  const treeRoots = tree.roots.map((root) => root.path);
  const stage = compare.free ? compare.freeStage : compare;
  const [histogramEnabled, setHistogramEnabled] = useState(false);
  const [colorPickerEnabled, setColorPickerEnabled] = useState(false);
  const watermark = useWatermark(IMAGE_WATERMARK_KEY, false);
  const freeWatermark = useWatermark(FREE_IMAGE_WATERMARK_KEY, false);
  const activeWatermark = compare.free ? freeWatermark : watermark;
  const [watermarkDialogOpen, setWatermarkDialogOpen] = useState(false);
  const [blindSetupOpen, setBlindSetupOpen] = useState(false);
  const [blindInfoOpen, setBlindInfoOpen] = useState(false);
  const [blindResultOpen, setBlindResultOpen] = useState(false);
  const [annotationSetupOpen, setAnnotationSetupOpen] = useState(false);
  const [annotationInfoOpen, setAnnotationInfoOpen] = useState(false);

  useImagePrefetch(stage);

  useEffect(() => {
    document.title = `${t('brand.name')} · ${t('brand.image')}`;
  }, [t, lang]);

  useEffect(() => {
    if (!colorPickerEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColorPickerEnabled(false);
    };
    const onContextMenu = () => setColorPickerEnabled(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('contextmenu', onContextMenu);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }, [colorPickerEnabled]);

  const handleBlindToggle = async () => {
    if (compare.free) {
      void showAlert(t('free.exitFirst'));
      return;
    }
    if (compare.wipe) {
      void showAlert(t('wipe.exitFirst'));
      return;
    }
    if (compare.blind) {
      if (
        compare.blind.votedCount > 0 &&
        !(await showConfirm(t('blind.exitConfirm')))
      ) {
        return;
      }
      compare.exitBlind();
      return;
    }
    if (compare.annotation) {
      void showAlert(t('nav.alert.annotationBlindConflict'));
      return;
    }
    if (compare.selectedFolders.length < 2) {
      void showAlert(t('blind.needFolders'));
      return;
    }
    setBlindSetupOpen(true);
  };

  const handleAnnotationToggle = () => {
    if (compare.free) {
      void showAlert(t('free.exitFirst'));
      return;
    }
    if (compare.wipe) {
      void showAlert(t('wipe.exitFirst'));
      return;
    }
    if (compare.annotation) {
      compare.exitAnnotation();
      return;
    }
    if (compare.blind) {
      void showAlert(t('nav.alert.annotationBlindConflict'));
      return;
    }
    const count = compare.selectedFolders.length;
    if (count === 0) {
      void showAlert(t('annotation.needFolders'));
      return;
    }
    if (count > 3) {
      void showAlert(t('annotation.tooManyFolders'));
      return;
    }
    setAnnotationSetupOpen(true);
  };

  const handleWipeToggle = () => {
    if (compare.wipe) {
      compare.setWipe(false);
      return;
    }
    if (compare.free) {
      void showAlert(t('free.exitFirst'));
      return;
    }
    if (compare.annotation || compare.blind) {
      void showAlert(t('wipe.exitOtherFirst'));
      return;
    }
    if (compare.selectedFolders.length !== 2) {
      void showAlert(t('wipe.needTwoFolders'));
      return;
    }
    setWatermarkDialogOpen(false);
    compare.setWipe(true);
  };

  const handleFreeToggle = () => {
    if (compare.free) {
      compare.setFree(false);
      return;
    }
    if (compare.wipe || compare.annotation || compare.blind) {
      void showAlert(t('free.exitOtherFirst'));
      return;
    }
    if (compare.selectedFolders.length === 0) {
      void showAlert(t('free.needFolders'));
      return;
    }
    setWatermarkDialogOpen(false);
    compare.setFree(true);
  };

  const handleMoveFolder = (from: number, to: number) => {
    if (compare.moveFolder(from, to)) watermark.reorder(from, to);
  };

  const handleRemoveFolder = (path: string) => {
    const index = compare.selectedFolders.findIndex((f) => f.path === path);
    if (compare.removeFolder(path) && index >= 0) watermark.removeAt(index);
  };

  const handleClearFolders = () => {
    if (compare.clearFolders()) {
      watermark.clearTexts();
      freeWatermark.clearTexts();
    }
  };

  const handleRemoveFreeWindow = (index: number) => {
    if (compare.clearFreeWindow(index)) freeWatermark.clearAt(index);
  };

  const handleClearFreeWindows = () => {
    compare.clearFreeWindows();
    freeWatermark.clearTexts();
  };

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#1e1e1e] text-[#e0e0e0]">
      <TopNav
        histogramEnabled={histogramEnabled}
        onHistogramToggle={() => setHistogramEnabled((v) => !v)}
        colorPickerEnabled={colorPickerEnabled}
        onColorPickerToggle={() => setColorPickerEnabled((v) => !v)}
        onWatermarkClick={() => setWatermarkDialogOpen(true)}
        annotationActive={!!compare.annotation}
        onAnnotationToggle={handleAnnotationToggle}
        blindActive={!!compare.blind}
        onBlindToggle={handleBlindToggle}
        wipeActive={compare.wipe}
        onWipeToggle={handleWipeToggle}
        freeActive={compare.free}
        onFreeToggle={handleFreeToggle}
      />
      <div className="flex-1 flex min-h-0">
        <Sidebar
          compare={compare}
          tree={tree}
          onMoveFolder={handleMoveFolder}
          onRemoveFolder={handleRemoveFolder}
          onClearFolders={handleClearFolders}
        />
        <ThumbnailPanel
          compare={compare}
          onClearFreeWindows={handleClearFreeWindows}
        />
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <ImageCompareArea
            compare={stage}
            histogramEnabled={histogramEnabled}
            colorPickerEnabled={colorPickerEnabled}
            watermarkConfigs={activeWatermark.configs}
            treeRoots={treeRoots}
            onRemoveWindow={compare.free ? handleRemoveFreeWindow : undefined}
            emptyText={compare.free ? t('free.emptyStage') : undefined}
          />
          {compare.annotation && (
            <AnnotationBar
              annotation={compare.annotation}
              onInfo={() => setAnnotationInfoOpen(true)}
            />
          )}
        </div>
      </div>
      {compare.blind && (
        <BlindEvalBar
          blind={compare.blind}
          onInfo={() => setBlindInfoOpen(true)}
          onResult={() => setBlindResultOpen(true)}
        />
      )}
      {watermarkDialogOpen && (
        <WatermarkDialog
          folders={stage.selectedFolders}
          style={activeWatermark.style}
          onStyleChange={activeWatermark.setStyle}
          texts={activeWatermark.texts}
          onTextChange={activeWatermark.setText}
          onFillFolderNames={() =>
            activeWatermark.fillFolderNames(stage.selectedFolders)
          }
          onClearTexts={activeWatermark.clearTexts}
          onClose={() => setWatermarkDialogOpen(false)}
          fillNamesKey={
            compare.free ? 'watermark.fillImageNames' : 'watermark.fillNames'
          }
        />
      )}
      {blindSetupOpen && (
        <BlindEvalSetupDialog
          folders={compare.selectedFolders}
          filesPerFolder={compare.imagesPerFolder}
          media="image"
          recursive={compare.recursiveMode}
          onEnter={(result) => {
            compare.enterBlind(result);
            setBlindSetupOpen(false);
          }}
          onClose={() => setBlindSetupOpen(false)}
        />
      )}
      {blindInfoOpen && compare.blind && (
        <BlindEvalInfoDialog
          outputPath={compare.blind.outputPath}
          onClose={() => setBlindInfoOpen(false)}
        />
      )}
      {blindResultOpen && compare.blind && (
        <BlindEvalResultDialog
          blind={compare.blind}
          onClose={() => setBlindResultOpen(false)}
        />
      )}
      {annotationSetupOpen && (
        <AnnotationSetupDialog
          folders={compare.selectedFolders}
          onEnter={(outputPath, entries) => {
            compare.enterAnnotation(outputPath, entries);
            setAnnotationSetupOpen(false);
          }}
          onClose={() => setAnnotationSetupOpen(false)}
        />
      )}
      {annotationInfoOpen && compare.annotation && (
        <AnnotationInfoDialog
          outputPath={compare.annotation.outputPath}
          onClose={() => setAnnotationInfoOpen(false)}
        />
      )}
    </div>
  );
}

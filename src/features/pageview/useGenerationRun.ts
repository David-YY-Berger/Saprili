// bisiyata dishmaya, leharbot ahava biyisral
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book } from '@/domain/book';
import type { UserSettings } from '@/domain/settings';
import type { GenerationOptions, GenerationResult } from '@/ai/generationService';
import { createGenerationService } from '@/ai/generationService';
import { requestGeminiPermission } from '@/ai/geminiPermission';
import { createProvider } from '@/ai/providers';
import { systemClock } from '@/shared/clock';
import { AppError, toAppError } from '@/shared/errors';
import { bookRepository, getSettingsRepository, imageRepository } from '@/storage/repositories';

export type GenerationAction =
  | 'illustration'
  | 'colouring'
  | 'cover'
  | 'coverCharacters'
  | 'backCover';

interface RunState {
  running: boolean;
  error: unknown;
  omittedPhotoCount: number;
}

const idleState: RunState = { running: false, error: null, omittedPhotoCount: 0 };
const coverTarget = 'cover';

export function useGenerationRun(
  bookId: string,
  beforeGeneration: () => Promise<unknown>,
  onComplete: (book: Book) => Promise<unknown> | unknown,
  activePageId?: string,
) {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [settingsError, setSettingsError] = useState<unknown>(null);
  const [runs, setRuns] = useState<Record<string, RunState>>({});
  const runningRef = useRef(new Set<string>());
  const activeRun = runs[activePageId ?? coverTarget] ?? idleState;

  const updateRun = useCallback((target: string, patch: Partial<RunState>) => {
    setRuns((current) => ({
      ...current,
      [target]: { ...(current[target] ?? idleState), ...patch },
    }));
  }, []);

  const startRun = useCallback(
    (target: string) => {
      if (runningRef.current.has(target)) return false;
      runningRef.current.add(target);
      updateRun(target, { running: true, error: null, omittedPhotoCount: 0 });
      return true;
    },
    [updateRun],
  );

  const finishRun = useCallback(
    (target: string) => {
      runningRef.current.delete(target);
      updateRun(target, { running: false });
    },
    [updateRun],
  );

  const loadSettings = useCallback(async () => {
    setSettingsError(null);
    try {
      setSettings(await getSettingsRepository().getUserSettings());
    } catch (loadError) {
      setSettingsError(loadError);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const run = useCallback(
    async (action: GenerationAction, pageId?: string, options: GenerationOptions = {}) => {
      const target = pageId ?? coverTarget;
      if (runningRef.current.has(target)) return;
      updateRun(target, { error: null, omittedPhotoCount: 0 });
      if (settingsError !== null) {
        updateRun(target, { error: settingsError });
        return;
      }
      if (settings === null) {
        updateRun(target, {
          error: new AppError('STORAGE_FAILED', { detail: 'AI settings have not loaded' }),
        });
        return;
      }
      if (!settings.apiKey?.trim()) {
        updateRun(target, { error: new AppError('AI_NO_KEY') });
        return;
      }
      if (!startRun(target)) return;
      if (__SAPRILI_PROVIDER__ !== 'mock') {
        const permission = requestGeminiPermission();
        try {
          await permission;
        } catch (permissionError) {
          updateRun(target, { error: permissionError });
          finishRun(target);
          return;
        }
      }
      try {
        await beforeGeneration();
        const service = createGenerationService({
          providerFactory: createProvider,
          imageRepository,
          bookRepository,
          settingsRepository: getSettingsRepository(),
          clock: systemClock,
        });
        let result: GenerationResult;
        switch (action) {
          case 'cover':
            result = await service.generateCoverIllustration(bookId, options);
            break;
          case 'coverCharacters':
            result = await service.generateCoverCharacterPortraits(bookId, options);
            break;
          case 'backCover':
            if (!options.referenceImageIds?.length) {
              throw new AppError('AI_BAD_RESPONSE', {
                userMessage: 'Upload an original photo before generating back-cover artwork.',
                nextStep: 'Choose a reference photo, then try again.',
              });
            }
            result = await service.generateBackCoverIllustration(
              bookId,
              options.referenceImageIds,
              options,
            );
            break;
          case 'illustration':
            if (!pageId) throw new AppError('STORAGE_FAILED', { detail: 'Missing story page id' });
            result = await service.generateIllustrationForPage(bookId, pageId, options);
            break;
          case 'colouring':
            if (!pageId) throw new AppError('STORAGE_FAILED', { detail: 'Missing story page id' });
            result = await service.generateColouringForPage(bookId, pageId);
            break;
        }
        updateRun(target, { omittedPhotoCount: result.omittedPhotoCount });
        await onComplete(result.book);
      } catch (runError) {
        updateRun(target, { error: runError });
      } finally {
        finishRun(target);
      }
    },
    [beforeGeneration, bookId, finishRun, onComplete, settings, settingsError, startRun, updateRun],
  );

  const runLocal = useCallback(
    async (pageId: string, file: File) => {
      if (!startRun(pageId)) return;
      try {
        await beforeGeneration();
        const service = createGenerationService({
          providerFactory: createProvider,
          imageRepository,
          bookRepository,
          settingsRepository: getSettingsRepository(),
          clock: systemClock,
        });
        const book = await service.uploadOwnIllustration(bookId, pageId, file);
        await onComplete(book);
      } catch (runError) {
        updateRun(pageId, { error: runError });
      } finally {
        finishRun(pageId);
      }
    },
    [beforeGeneration, bookId, finishRun, onComplete, startRun, updateRun],
  );

  const restoreVersion = useCallback(
    async (pageId: string, imageId: string) => {
      if (!startRun(pageId)) return;
      try {
        await beforeGeneration();
        const service = createGenerationService({
          providerFactory: createProvider,
          imageRepository,
          bookRepository,
          settingsRepository: getSettingsRepository(),
          clock: systemClock,
        });
        const book = await service.restoreIllustrationVersion(bookId, pageId, imageId);
        await onComplete(book);
      } catch (restoreError) {
        updateRun(pageId, { error: restoreError });
      } finally {
        finishRun(pageId);
      }
    },
    [beforeGeneration, bookId, finishRun, onComplete, startRun, updateRun],
  );

  const restoreCoverVersion = useCallback(
    async (imageId: string) => {
      if (!startRun(coverTarget)) return;
      try {
        await beforeGeneration();
        const service = createGenerationService({
          providerFactory: createProvider,
          imageRepository,
          bookRepository,
          settingsRepository: getSettingsRepository(),
          clock: systemClock,
        });
        const book = await service.restoreCoverIllustrationVersion(bookId, imageId);
        await onComplete(book);
      } catch (restoreError) {
        updateRun(coverTarget, { error: restoreError });
      } finally {
        finishRun(coverTarget);
      }
    },
    [beforeGeneration, bookId, finishRun, onComplete, startRun, updateRun],
  );

  return {
    error: activeRun.error === null ? null : toAppError(activeRun.error),
    omittedPhotoCount: activeRun.omittedPhotoCount,
    run,
    runLocal,
    restoreCoverVersion,
    restoreVersion,
    running: activeRun.running,
    settings,
    settingsLoaded: settings !== null || settingsError !== null,
  };
}

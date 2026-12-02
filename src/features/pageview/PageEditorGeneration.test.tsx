// bisiyata dishmaya, leharbot ahava biyisral
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '@/domain/book';
import { createEmptyBook, createStoryPagePair } from '@/domain/factories';
import {
  getSettingsRepository,
  setSettingsRepositoryForTests,
  setStorageForTests,
} from '@/storage/repositories';
import { InMemorySettingsRepository } from '@/storage/settingsStore';
import { createTestStorage } from '@/storage/testing';
import { ToastHost } from '@/ui/ToastHost';
import { PageEditorPanel } from './PageEditorPanel';

const generation = vi.hoisted(() => ({
  illustration: vi.fn(),
  colouring: vi.fn(),
}));

vi.mock('@/ai/generationService', () => ({
  createGenerationService: () => ({
    generateIllustrationForPage: generation.illustration,
    generateColouringForPage: generation.colouring,
  }),
}));
vi.mock('@/ai/geminiPermission', () => ({
  requestGeminiPermission: vi.fn().mockResolvedValue(undefined),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(async () => {
  setStorageForTests(createTestStorage());
  setSettingsRepositoryForTests(new InMemorySettingsRepository());
  const settings = await getSettingsRepository().getUserSettings();
  await getSettingsRepository().saveUserSettings({ ...settings, apiKey: 'test-key' });
  generation.illustration.mockReset();
  generation.colouring.mockReset();
});

afterEach(() => {
  cleanup();
  setSettingsRepositoryForTests(null);
  setStorageForTests(null);
});

describe('page-specific generation', () => {
  it('allows different pages to generate concurrently and keeps each page locked until its work finishes', async () => {
    const book = createEmptyBook({ id: 'book', nowIso: '2026-01-01T00:00:00.000Z' });
    book.storyPages = createStoryPagePair();
    const first = book.storyPages[0]!;
    const second = book.storyPages[1]!;
    second.illustration.currentImageId = 'existing-image';
    const firstResult = deferred<{ book: Book; imageId: string; omittedPhotoCount: number }>();
    const secondResult = deferred<{ book: Book; imageId: string; omittedPhotoCount: number }>();
    generation.illustration.mockReturnValue(firstResult.promise);
    generation.colouring.mockReturnValue(secondResult.promise);
    const onComplete = vi.fn();
    const panel = (id: string) => (
      <PageEditorPanel
        book={book}
        pageRef={{ kind: 'story', id }}
        onUpdate={vi.fn()}
        onPhotosChange={vi.fn()}
        onPhotoRemove={vi.fn()}
        onCharacterIdsChange={vi.fn()}
        onImportPhotos={vi.fn()}
        onIllustrationChange={vi.fn()}
        onDeleteIllustration={vi.fn()}
        beforeGeneration={async () => undefined}
        onGenerationComplete={onComplete}
        importDisabled={false}
      />
    );
    const view = render(panel(first.id), { wrapper: ToastHost });
    const illustration = () => within(screen.getByRole('region', { name: 'Illustration' }));
    await waitFor(() =>
      expect(
        (illustration().getByRole('button', { name: 'Generate illustration' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(illustration().getByRole('button', { name: 'Generate illustration' }));
    await waitFor(() => expect(generation.illustration).toHaveBeenCalledTimes(1));
    expect(
      (illustration().getByRole('button', { name: 'Generating…' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    view.rerender(panel(second.id));
    const colouring = () => within(screen.getByRole('region', { name: 'Colouring page' }));
    expect(
      (colouring().getByRole('button', { name: 'Make colouring page' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    fireEvent.click(colouring().getByRole('button', { name: 'Make colouring page' }));
    await waitFor(() => expect(generation.colouring).toHaveBeenCalledTimes(1));
    expect(
      (illustration().getByRole('button', { name: 'Generating…' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    view.rerender(panel(first.id));
    fireEvent.click(illustration().getByRole('button', { name: 'Generating…' }));
    expect(generation.illustration).toHaveBeenCalledTimes(1);
    await act(async () => {
      secondResult.resolve({ book, imageId: 'colouring', omittedPhotoCount: 0 });
      await secondResult.promise;
    });
    expect(
      (illustration().getByRole('button', { name: 'Generating…' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    view.rerender(panel(second.id));
    await waitFor(() =>
      expect(
        (colouring().getByRole('button', { name: 'Make colouring page' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );

    await act(async () => {
      firstResult.resolve({ book, imageId: 'illustration', omittedPhotoCount: 0 });
      await firstResult.promise;
    });
    view.rerender(panel(first.id));
    await waitFor(() =>
      expect(
        (illustration().getByRole('button', { name: 'Generate illustration' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    expect(onComplete).toHaveBeenCalledTimes(2);
  });
});

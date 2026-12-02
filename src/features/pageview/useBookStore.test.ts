// bisiyata dishmaya, leharbot ahava biyisral
import { afterEach, describe, expect, it } from 'vitest';
import { createEmptyBook, createStoryPagePair } from '@/domain/factories';
import { bookRepository, setStorageForTests } from '@/storage/repositories';
import { createTestStorage } from '@/storage/testing';
import { useBookStore } from './useBookStore';

afterEach(() => setStorageForTests(null));

describe('merging generated intro artwork', () => {
  it('keeps unsaved intro edits and persists background artwork', async () => {
    setStorageForTests(createTestStorage());
    const book = createEmptyBook({ id: 'merge-intro', nowIso: '2026-01-01T00:00:00.000Z' });
    book.intro.mode = 'regular';
    await bookRepository.createBook(book);
    await useBookStore.getState().loadBook(book.id);
    useBookStore.getState().updateBook((current) => ({
      ...current,
      intro: { ...current.intro, textEn: 'Unsaved text', illustration: { ...current.intro.illustration, customPrompt: 'Prompt' } },
    }));
    const stored = (await bookRepository.getBook(book.id))!;
    stored.intro.illustration.currentImageId = 'generated';
    stored.intro.colouring.imageId = 'colouring';
    await bookRepository.save(stored, 'generation');
    await useBookStore.getState().mergeGenerated(book.id);
    await useBookStore.getState().commit('userEdit');
    expect((await bookRepository.getBook(book.id))!.intro).toMatchObject({
      textEn: 'Unsaved text',
      illustration: { currentImageId: 'generated', customPrompt: 'Prompt' },
      colouring: { imageId: 'colouring' },
    });
  });

  it('keeps unsaved edits and both page results when generations finish separately', async () => {
    setStorageForTests(createTestStorage());
    const book = createEmptyBook({ id: 'merge-pages', nowIso: '2026-01-01T00:00:00.000Z' });
    book.storyPages = createStoryPagePair();
    await bookRepository.createBook(book);
    await useBookStore.getState().loadBook(book.id);
    useBookStore.getState().updateBook((current) => ({
      ...current,
      storyPages: current.storyPages.map((page, index) =>
        index === 1 ? { ...page, textEn: 'New text' } : page,
      ),
    }));

    for (const [index, imageId] of [[0, 'first-result'], [1, 'second-result']] as const) {
      const stored = (await bookRepository.getBook(book.id))!;
      stored.storyPages[index]!.illustration.currentImageId = imageId;
      await bookRepository.save(stored, 'generation');
      await useBookStore.getState().mergeGenerated(book.id);
    }

    await useBookStore.getState().commit('userEdit');
    const saved = (await bookRepository.getBook(book.id))!;
    expect(saved.storyPages[0]!.illustration.currentImageId).toBe('first-result');
    expect(saved.storyPages[1]!.illustration.currentImageId).toBe('second-result');
    expect(saved.storyPages[1]!.textEn).toBe('New text');
  });
});

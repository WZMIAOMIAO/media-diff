import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ThumbnailItem from '../components/ThumbnailItem';

const fetchThumbnailMock = vi.hoisted(() => vi.fn());

vi.mock('../api', () => ({
  fetchThumbnailBlob: fetchThumbnailMock,
}));

describe('image thumbnail context menu', () => {
  beforeEach(() => {
    fetchThumbnailMock.mockReset();
    fetchThumbnailMock.mockImplementation(() => new Promise(() => {}));
  });

  it('suppresses the native browser context menu', () => {
    const { getAllByTitle } = render(
      <ThumbnailItem
        image={{ name: 'a.jpg', path: '/a.jpg' }}
        selected={false}
        onClick={() => {}}
      />,
    );
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      getAllByTitle('a.jpg')[0].dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
  });
});

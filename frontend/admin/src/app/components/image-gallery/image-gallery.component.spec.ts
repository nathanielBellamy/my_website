import { render, screen } from '@testing-library/angular';
import { ImageService } from '../../services/image.service';
import { ImageGalleryComponent } from './image-gallery.component';

describe('Image gallery', () => {
  it('loads thumbnails from the same path used in Markdown', async () => {
    const image = { id: '1', filename: 'panel.webp', altText: 'Front panel' };
    await render(ImageGalleryComponent, {
      providers: [{ provide: ImageService, useValue: { listImages: async () => [image] } }],
    });

    expect(await screen.findByAltText('Front panel')).toHaveAttribute('src', '/v1/api/images/panel.webp');
    expect(screen.getByTestId('copy-markdown-button')).toBeVisible();
  });

  it('reports a failed request instead of displaying an empty gallery', async () => {
    const listImages = jest.fn().mockRejectedValue(new Error('Offline'));
    await render(ImageGalleryComponent, {
      providers: [{ provide: ImageService, useValue: { listImages } }],
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load images');
    expect(screen.queryByText('No images uploaded yet.')).not.toBeInTheDocument();
  });
});

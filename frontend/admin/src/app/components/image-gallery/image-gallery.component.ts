import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ImageService } from '../../services/image.service';
import { Image } from '../../models/data-models';

@Component({
  selector: 'app-image-gallery',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './image-gallery.component.html',
  styleUrl: './image-gallery.component.css',
})
export class ImageGalleryComponent implements OnInit {
  private readonly imageService = inject(ImageService);

  images = signal<Image[]>([]);
  uploading = signal<boolean>(false);
  selectedFile: File | null = null;
  altText = '';
  imageWidth: number | null = null;
  imageHeight: number | null = null;
  readonly loading = signal(false);
  readonly deleting = signal(false);
  readonly busy = computed(() => this.uploading() || this.loading() || this.deleting());
  readonly loadFailed = signal(false);
  readonly error = signal('');

  ngOnInit() {
    this.fetchImages();
  }

  async fetchImages() {
    this.loading.set(true);
    this.loadFailed.set(false);
    try {
      const imgs = await this.imageService.listImages();
      this.images.set(imgs ?? []);
    } catch {
      this.loadFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] ?? null;
  }

  async uploadImage(file: HTMLInputElement) {
    if (!this.selectedFile || this.busy()) return;
    this.error.set('');
    this.uploading.set(true);
    try {
      await this.imageService.uploadImage(this.selectedFile, this.altText);
      this.selectedFile = null;
      this.altText = '';
      file.value = '';
      await this.fetchImages();
    } catch {
      this.error.set('Upload failed. Check the file and try again.');
    } finally {
      this.uploading.set(false);
    }
  }

  async deleteImage(image: Image) {
    if (this.busy() || !confirm('Delete “' + image.originalName + '”?')) return;
    this.error.set('');
    this.deleting.set(true);
    try {
      await this.imageService.deleteImage(image.id);
      await this.fetchImages();
    } catch {
      this.error.set('Couldn’t delete the image. Try again.');
    } finally {
      this.deleting.set(false);
    }
  }

  readonly copiedImageId = signal('');
  private copyTimer?: ReturnType<typeof setTimeout>;

  async copyMarkdown(image: Image) {
    this.error.set('');
    const width = this.imageWidth;
    const height = this.imageHeight;
    if ((width != null || height != null) && (!width || !height || width < 1 || height < 1 || !Number.isInteger(width) || !Number.isInteger(height))) {
      this.error.set('Enter a positive whole number for both width and height, or clear both.');
      return;
    }
    const alt = image.altText || image.originalName;
    const size = width && height ? '|'+width+'x'+height : '';
    try {
      await navigator.clipboard.writeText('![' + alt + size + '](/v1/api/images/' + image.filename + ')');
      this.copiedImageId.set(image.id);
      clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copiedImageId.set(''), 2000);
    } catch {
      this.error.set('Couldn’t copy Markdown. Check clipboard permissions and try again.');
    }
  }
}

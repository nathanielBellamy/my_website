import { Component, input, output, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MarkdownComponent } from 'ngx-markdown';
import { BlogPost, ContentEntry } from '../../models/data-models';
import { ImageGalleryComponent } from '../image-gallery/image-gallery.component';
import { GetTags, TagSearch } from '../tag-search';

function localTime(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function tagNames(value: string): string[] {
  return [...new Set(value.split(',').map(name => name.trim()).filter(Boolean))];
}

@Component({
  selector: 'app-content-editor',
  imports: [ReactiveFormsModule, MarkdownComponent, ImageGalleryComponent],
  templateUrl: './content-editor.component.html',
  styleUrl: './content-editor.component.css',
})
export class ContentEditorComponent implements OnInit {
  readonly heading = input.required<string>();
  readonly entry = input<ContentEntry & Partial<BlogPost>>();
  readonly getTags = input<GetTags>();
  readonly saving = input(false);
  readonly saveError = input(false);
  readonly saveEntry = output<ContentEntry>();
  readonly savePost = output<BlogPost>();
  readonly cancel = output<void>();
  readonly suggestions = new TagSearch(this.getTags);
  readonly showGallery = signal(false);
  private readonly fb = inject(FormBuilder);
  form!: FormGroup;

  ngOnInit() {
    const entry = this.entry();
    const blog = !!this.getTags();
    const start = blog && !entry ? new Date().toISOString() : entry?.activatedAt;
    this.form = this.fb.group({
      title: [entry?.title ?? '', Validators.required],
      order: [entry?.order ?? 0, Validators.required],
      content: [entry?.content ?? '', Validators.required],
      activatedAt: [localTime(start)],
      deactivatedAt: [localTime(entry?.deactivatedAt)],
      ...(blog && {
        author: [entry?.author?.name ?? '', Validators.required],
        tags: [entry?.tags?.map(tag => tag.name).join(', ') ?? ''],
      }),
    }, { validators: group => {
      const { activatedAt, deactivatedAt } = group.value;
      return activatedAt && deactivatedAt && activatedAt >= deactivatedAt ? { dateRangeInvalid: true } : null;
    }});
    this.suggestions.refresh();
  }

  addTag(name: string) {
    const tags = tagNames(this.form.value.tags);
    if (!tags.includes(name)) this.form.patchValue({ tags: [...tags, name].join(', ') });
  }

  save() {
    if (this.form.invalid || this.saving()) return;
    const entry = this.entry();
    const { title, content, order, activatedAt, deactivatedAt, author, tags } = this.form.value;
    const data = {
      id: entry?.id ?? '', title, content, order,
      activatedAt: activatedAt ? new Date(activatedAt).toISOString() : null,
      deactivatedAt: deactivatedAt ? new Date(deactivatedAt).toISOString() : null,
    };
    if (this.getTags()) {
      this.savePost.emit({
        ...data,
        author: { id: entry?.author?.id ?? '', name: author },
        tags: tagNames(tags).map(name => ({ id: '', name })),
        createdAt: entry?.createdAt ?? '',
        updatedAt: entry?.updatedAt ?? '',
      });
    } else {
      this.saveEntry.emit(data);
    }
  }
}

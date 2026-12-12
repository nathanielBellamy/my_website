import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { marked } from 'marked';
import { BlogPost } from '../../models/blog-post.model';
import { encodeId } from '../../utils/id-encoder';
import { getSnippet } from '../../utils/snippet';
import { WorkArtComponent } from './work-art.component';
import { CoverArtComponent } from './cover-art.component';

type Entry = Pick<BlogPost, 'id' | 'title' | 'content'> & Partial<Pick<BlogPost, 'tags' | 'createdAt'>>;

@Component({
  selector: 'app-entry-card',
  imports: [DatePipe, RouterLink, CoverArtComponent, WorkArtComponent],
  templateUrl: './entry-card.component.html',
  styleUrl: './entry-card.component.css',
})
export class EntryCardComponent {
  readonly section = input.required<'about' | 'blog' | 'groovejr' | 'work'>();
  readonly item = input.required<Entry>();
  readonly index = input.required<number>();
  readonly link = computed(() => ['/' + this.section(), encodeId(this.item().id)]);
  readonly number = computed(() => String(this.index() + 1).padStart(2, '0'));
  readonly failedImage = signal('');
  readonly preview = computed(() => {
    const tokens = marked.lexer(this.item().content || '');
    let image = '';
    // Respect CMS sizing syntax and reference-style images. Ignore examples in code blocks.
    marked.walkTokens(tokens, token => {
      if (!image && token.type === 'image' && /^(?:\/(?!\/)|https:\/\/)/i.test(token.href)) {
        image = token.href;
      }
    });
    const paragraphs = tokens.filter(token => token.type === 'paragraph');
    const snippet = getSnippet(paragraphs.map(token => token.raw).join(' '));
    return { image, snippet };
  });
}

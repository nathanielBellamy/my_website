import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MarkdownComponent } from 'ngx-markdown';
import { Title, Meta } from '@angular/platform-browser';
import { GrooveJrService } from '../../services/groove-jr.service';
import { GrooveJrContent } from '../../models/groove-jr.model';
import { ScrollFadeInDirective } from '../../directives/scroll-fade-in.directive';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';
import { decodeId } from '../../utils/id-encoder';

@Component({
  selector: 'app-groove-jr-content-details',
  standalone: true,
  imports: [
    CommonModule,
    MarkdownComponent,
    RouterLink,
    ScrollFadeInDirective,
    WatercolorTextComponent,
  ],
  templateUrl: './groove-jr-content-details.component.html',
})
export class GrooveJrContentDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly grooveJrService = inject(GrooveJrService);
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);

  grooveJrContent = signal<GrooveJrContent | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);

  async ngOnInit() {
    const rawId = this.route.snapshot.paramMap.get('id');
    if (!rawId) {
      this.error.set('No GrooveJr content ID provided');
      this.loading.set(false);
      return;
    }

    const id = decodeId(rawId);

    try {
      const content = await this.grooveJrService.getById(id);
      this.grooveJrContent.set(content);
      this.titleService.setTitle(`${content.title} - Nate Schieber`);
      const description = content.content.substring(0, 150).replace(/[#*`]/g, '') + '...';
      this.metaService.updateTag({ name: 'description', content: description });
    } catch (err) {
      this.error.set('Failed to load GrooveJr content');
    } finally {
      this.loading.set(false);
    }
  }
}
